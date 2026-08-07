export type ModelLocality = "local" | "cloud";
export type CapabilityEffect = "read" | "prepare" | "execute";
export type JsonSchema = Readonly<Record<string, unknown>>;

export interface ModelToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly parameters: JsonSchema;
}

export interface ModelToolCall {
  readonly id: string;
  readonly name: string;
  readonly input: unknown;
}

export type GekkoEvent =
  | {
      readonly kind: "user";
      readonly content: string;
    }
  | {
      readonly kind: "assistant";
      readonly content: string | null;
      readonly toolCalls: readonly ModelToolCall[];
    }
  | {
      readonly kind: "tool";
      readonly toolCallId: string;
      readonly name: string;
      readonly content: string;
      readonly ok: boolean;
    };

export interface ModelRequest {
  readonly system: string;
  readonly events: readonly GekkoEvent[];
  readonly tools: readonly ModelToolDefinition[];
  readonly signal?: AbortSignal;
}

export interface ModelTurn {
  readonly content: string | null;
  readonly toolCalls: readonly ModelToolCall[];
}

export interface ModelAdapter {
  readonly id: string;
  readonly locality: ModelLocality;
  complete(request: ModelRequest): Promise<ModelTurn>;
}

export interface AuthorityRequest {
  readonly capability: string;
  readonly input: unknown;
  readonly modelId: string;
  readonly toolCallId: string;
}

export type AuthorityDecision =
  | {
      readonly allowed: true;
      readonly authorizationId: string;
      readonly reason?: string;
    }
  | {
      readonly allowed: false;
      readonly reason: string;
    };

export interface AuthorityGate {
  authorize(request: AuthorityRequest): Promise<AuthorityDecision>;
}

export interface CapabilityContext {
  readonly modelId: string;
  readonly toolCallId: string;
  readonly signal?: AbortSignal;
  readonly authorization?: Extract<AuthorityDecision, { allowed: true }>;
}

export interface FinancialCapability<TInput = unknown, TOutput = unknown> {
  readonly name: string;
  readonly description: string;
  readonly effect: CapabilityEffect;
  readonly inputSchema: JsonSchema;
  parseInput(value: unknown): TInput;
  run(input: TInput, context: CapabilityContext): Promise<TOutput>;
}

