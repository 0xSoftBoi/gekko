import type {
  GekkoEvent,
  ModelAdapter,
  ModelLocality,
  ModelRequest,
  ModelToolCall,
  ModelTurn,
} from "../types.ts";

export class ModelProtocolError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ModelProtocolError";
  }
}

export class ModelRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Model request failed with HTTP ${status}`);
    this.name = "ModelRequestError";
    this.status = status;
  }
}

export interface OpenAICompatibleAdapterOptions {
  readonly id: string;
  readonly locality: ModelLocality;
  readonly baseUrl: string;
  readonly model: string;
  readonly apiKey?: string;
  readonly fetch?: typeof globalThis.fetch;
}

interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export class OpenAICompatibleAdapter implements ModelAdapter {
  readonly id: string;
  readonly locality: ModelLocality;
  readonly #model: string;
  readonly #endpoint: string;
  readonly #apiKey?: string;
  readonly #fetch: typeof globalThis.fetch;
  #generatedCallId = 0;

  constructor(options: OpenAICompatibleAdapterOptions) {
    this.id = options.id;
    this.locality = options.locality;
    this.#model = options.model;
    this.#endpoint = `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`;
    this.#apiKey = options.apiKey;
    this.#fetch = options.fetch ?? globalThis.fetch;

    if (!this.#fetch) {
      throw new Error("A fetch implementation is required");
    }
  }

  async complete(request: ModelRequest): Promise<ModelTurn> {
    const headers = new Headers({ "content-type": "application/json" });
    if (this.#apiKey) {
      headers.set("authorization", `Bearer ${this.#apiKey}`);
    }

    const response = await this.#fetch(this.#endpoint, {
      method: "POST",
      headers,
      signal: request.signal,
      body: JSON.stringify({
        model: this.#model,
        messages: [
          { role: "system", content: request.system },
          ...request.events.map(toOpenAIMessage),
        ],
        tools: request.tools.map((tool) => ({
          type: "function",
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        })),
      }),
    });

    if (!response.ok) {
      throw new ModelRequestError(response.status);
    }

    const payload: unknown = await response.json();
    return this.#parseTurn(payload);
  }

  #parseTurn(payload: unknown): ModelTurn {
    if (!isRecord(payload) || !Array.isArray(payload.choices) || payload.choices.length === 0) {
      throw new ModelProtocolError("Model response did not contain choices");
    }

    const choice = payload.choices[0];
    if (!isRecord(choice) || !isRecord(choice.message)) {
      throw new ModelProtocolError("Model response did not contain a message");
    }

    const message = choice.message;
    const content = message.content;
    if (content !== null && content !== undefined && typeof content !== "string") {
      throw new ModelProtocolError("Model message content was not text");
    }

    const rawCalls = message.tool_calls;
    if (rawCalls !== undefined && !Array.isArray(rawCalls)) {
      throw new ModelProtocolError("Model tool_calls was not an array");
    }

    const toolCalls: ModelToolCall[] = (rawCalls ?? []).map((rawCall: unknown) => {
      if (!isRecord(rawCall) || !isRecord(rawCall.function)) {
        throw new ModelProtocolError("Malformed model tool call");
      }
      if (typeof rawCall.function.name !== "string") {
        throw new ModelProtocolError("Model tool call did not contain a function name");
      }
      if (typeof rawCall.function.arguments !== "string") {
        throw new ModelProtocolError("Model tool call arguments were not JSON text");
      }

      let input: unknown;
      try {
        input = rawCall.function.arguments.trim()
          ? JSON.parse(rawCall.function.arguments)
          : {};
      } catch (error) {
        throw new ModelProtocolError("Model tool call arguments were invalid JSON", {
          cause: error,
        });
      }

      const id =
        typeof rawCall.id === "string" && rawCall.id.length > 0
          ? rawCall.id
          : `${this.id}:call:${++this.#generatedCallId}`;

      return { id, name: rawCall.function.name, input };
    });

    return { content: content ?? null, toolCalls };
  }
}

function toOpenAIMessage(event: GekkoEvent): OpenAIMessage {
  switch (event.kind) {
    case "user":
      return { role: "user", content: event.content };
    case "assistant":
      return {
        role: "assistant",
        content: event.content,
        ...(event.toolCalls.length > 0
          ? {
              tool_calls: event.toolCalls.map((call) => ({
                id: call.id,
                type: "function" as const,
                function: { name: call.name, arguments: JSON.stringify(call.input) },
              })),
            }
          : {}),
      };
    case "tool":
      return {
        role: "tool",
        content: event.content,
        tool_call_id: event.toolCallId,
      };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
