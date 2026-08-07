import {
  ModelProtocolError,
  type GekkoEvent,
  type ModelAdapter,
  type ModelRequest,
  type ModelTurn,
} from "@gekko/core";

import GekkoFoundationModels, {
  type FoundationModelAvailability,
  type GekkoFoundationModelsNativeModule,
} from "../../modules/gekko-foundation-models/index.ts";

export class AppleFoundationModelAdapter implements ModelAdapter {
  readonly id = "apple/system-on-device";
  readonly locality = "local" as const;
  readonly #native: GekkoFoundationModelsNativeModule | null;
  #callSequence = 0;

  constructor(nativeModule = GekkoFoundationModels) {
    this.#native = nativeModule;
  }

  availability(): FoundationModelAvailability {
    if (!this.#native) {
      return { available: false, reason: "native_module_unavailable" };
    }
    return this.#native.availability();
  }

  async complete(request: ModelRequest): Promise<ModelTurn> {
    if (!this.#native) {
      throw new Error("Apple Foundation Models native module is unavailable");
    }
    throwIfAborted(request.signal);

    const result = await this.#native.complete(
      buildInstructions(request),
      renderTranscript(request.events),
    );
    throwIfAborted(request.signal);

    if (!result.ok) {
      throw new Error(result.error);
    }

    if (!result.callsTool) {
      return { content: result.message, toolCalls: [] };
    }
    if (!result.toolName) {
      throw new ModelProtocolError("On-device model requested a capability without a name");
    }

    let input: unknown;
    try {
      input = result.toolArgumentsJSON.trim()
        ? JSON.parse(result.toolArgumentsJSON)
        : {};
    } catch (error) {
      throw new ModelProtocolError("On-device capability arguments were invalid JSON", {
        cause: error,
      });
    }

    this.#callSequence += 1;
    return {
      content: result.message || null,
      toolCalls: [
        {
          id: `${this.id}:call:${this.#callSequence}`,
          name: result.toolName,
          input,
        },
      ],
    };
  }
}

function buildInstructions(request: ModelRequest): string {
  const catalog = request.tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));

  return `${request.system}

You are running on the user's device. Capability execution remains outside the model.
For every turn, either answer the user or request exactly one capability.
If a personal financial claim depends on current user data, request the appropriate capability rather than guessing.
Never invent a capability name. Never claim a capability ran until its result appears in the conversation transcript.

Available capability catalog:
${JSON.stringify(catalog)}`;
}

function renderTranscript(events: readonly GekkoEvent[]): string {
  return `Continue this conversation and produce the next turn:\n${JSON.stringify(events)}`;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw signal.reason instanceof Error ? signal.reason : new Error("Request aborted");
  }
}

