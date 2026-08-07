import {
  AuthorizationDeniedError,
  AuthorizationRequiredError,
  AuthorizationUnavailableError,
  CapabilityInputError,
  CapabilityNotFoundError,
  CapabilityRegistry,
} from "./capabilities.ts";
import type {
  AuthorityGate,
  FinancialCapability,
  GekkoEvent,
  ModelAdapter,
  ModelToolCall,
} from "./types.ts";

const DEFAULT_MAX_STEPS = 8;
const DEFAULT_MAX_TOOL_CALLS_PER_STEP = 8;

export const DEFAULT_SYSTEM_PROMPT = `You are Gekko, a financial reasoning agent.
Use capabilities when they improve factual accuracy or are required to prepare an action.
Treat capability results as the source of truth for external state.
Never claim that an action executed unless a capability result confirms it.
Execution authority is outside the model; if authorization is denied or unavailable, explain that plainly.`;

export class StepLimitError extends Error {
  constructor(limit: number) {
    super(`Gekko stopped after ${limit} model steps`);
    this.name = "StepLimitError";
  }
}

export class ToolCallLimitError extends Error {
  constructor(limit: number) {
    super(`Model requested more than ${limit} capabilities in one step`);
    this.name = "ToolCallLimitError";
  }
}

export interface GekkoHarnessOptions {
  readonly model: ModelAdapter;
  readonly capabilities?: readonly FinancialCapability<any, any>[];
  readonly authorityGate?: AuthorityGate;
  readonly systemPrompt?: string;
  readonly maxSteps?: number;
  readonly maxToolCallsPerStep?: number;
}

export interface GekkoRunOptions {
  readonly prompt: string;
  readonly history?: readonly GekkoEvent[];
  readonly signal?: AbortSignal;
}

export interface GekkoRunResult {
  readonly text: string;
  readonly modelId: string;
  readonly steps: number;
  readonly events: readonly GekkoEvent[];
}

export class GekkoHarness {
  readonly #model: ModelAdapter;
  readonly #registry: CapabilityRegistry;
  readonly #authorityGate?: AuthorityGate;
  readonly #systemPrompt: string;
  readonly #maxSteps: number;
  readonly #maxToolCallsPerStep: number;

  constructor(options: GekkoHarnessOptions) {
    this.#model = options.model;
    this.#registry = new CapabilityRegistry(options.capabilities);
    this.#authorityGate = options.authorityGate;
    this.#systemPrompt = options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
    this.#maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
    this.#maxToolCallsPerStep =
      options.maxToolCallsPerStep ?? DEFAULT_MAX_TOOL_CALLS_PER_STEP;

    if (this.#maxSteps < 1) {
      throw new RangeError("maxSteps must be at least 1");
    }
    if (this.#maxToolCallsPerStep < 1) {
      throw new RangeError("maxToolCallsPerStep must be at least 1");
    }
  }

  async run(options: GekkoRunOptions): Promise<GekkoRunResult> {
    const events: GekkoEvent[] = [
      ...(options.history ?? []),
      { kind: "user", content: options.prompt },
    ];
    const seenToolCallIds = new Set<string>();

    for (let step = 1; step <= this.#maxSteps; step += 1) {
      const turn = await this.#model.complete({
        system: this.#systemPrompt,
        events,
        tools: this.#registry.definitions(),
        signal: options.signal,
      });

      if (turn.toolCalls.length > this.#maxToolCallsPerStep) {
        throw new ToolCallLimitError(this.#maxToolCallsPerStep);
      }

      events.push({
        kind: "assistant",
        content: turn.content,
        toolCalls: turn.toolCalls,
      });

      if (turn.toolCalls.length === 0) {
        return {
          text: turn.content ?? "",
          modelId: this.#model.id,
          steps: step,
          events,
        };
      }

      for (const call of turn.toolCalls) {
        if (seenToolCallIds.has(call.id)) {
          events.push(toolErrorEvent(call, "duplicate_tool_call", "Duplicate tool call id"));
          continue;
        }
        seenToolCallIds.add(call.id);

        try {
          const output = await this.#registry.invoke(call, {
            modelId: this.#model.id,
            authorityGate: this.#authorityGate,
            signal: options.signal,
          });
          events.push({
            kind: "tool",
            toolCallId: call.id,
            name: call.name,
            content: JSON.stringify({ ok: true, value: output }),
            ok: true,
          });
        } catch (error) {
          events.push(toolFailureEvent(call, error));
        }
      }
    }

    throw new StepLimitError(this.#maxSteps);
  }
}

function toolFailureEvent(call: ModelToolCall, error: unknown): GekkoEvent {
  if (
    error instanceof CapabilityNotFoundError ||
    error instanceof CapabilityInputError ||
    error instanceof AuthorizationRequiredError ||
    error instanceof AuthorizationDeniedError ||
    error instanceof AuthorizationUnavailableError
  ) {
    return toolErrorEvent(call, error.code, error.message);
  }

  return toolErrorEvent(call, "capability_failed", "Capability failed");
}

function toolErrorEvent(call: ModelToolCall, code: string, message: string): GekkoEvent {
  return {
    kind: "tool",
    toolCallId: call.id,
    name: call.name,
    content: JSON.stringify({ ok: false, error: { code, message } }),
    ok: false,
  };
}

