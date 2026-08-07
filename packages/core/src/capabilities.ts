import type {
  AuthorityDecision,
  AuthorityGate,
  FinancialCapability,
  ModelToolCall,
  ModelToolDefinition,
} from "./types.ts";

type AnyCapability = FinancialCapability<any, any>;

export class CapabilityNotFoundError extends Error {
  readonly code = "capability_not_found";

  constructor(name: string) {
    super(`Unknown capability: ${name}`);
    this.name = "CapabilityNotFoundError";
  }
}

export class CapabilityInputError extends Error {
  readonly code = "invalid_capability_input";

  constructor(name: string, options?: ErrorOptions) {
    super(`Invalid input for capability: ${name}`, options);
    this.name = "CapabilityInputError";
  }
}

export class AuthorizationRequiredError extends Error {
  readonly code = "authorization_required";

  constructor(name: string) {
    super(`Capability requires authorization: ${name}`);
    this.name = "AuthorizationRequiredError";
  }
}

export class AuthorizationDeniedError extends Error {
  readonly code = "authorization_denied";

  constructor(name: string) {
    super(`Authorization denied for capability: ${name}`);
    this.name = "AuthorizationDeniedError";
  }
}

export class AuthorizationUnavailableError extends Error {
  readonly code = "authorization_unavailable";

  constructor(name: string, options?: ErrorOptions) {
    super(`Authorization could not be verified for capability: ${name}`, options);
    this.name = "AuthorizationUnavailableError";
  }
}

export interface CapabilityInvocationOptions {
  readonly modelId: string;
  readonly authorityGate?: AuthorityGate;
  readonly signal?: AbortSignal;
}

export class CapabilityRegistry {
  readonly #capabilities = new Map<string, AnyCapability>();

  constructor(capabilities: readonly AnyCapability[] = []) {
    for (const capability of capabilities) {
      this.register(capability);
    }
  }

  register(capability: AnyCapability): void {
    if (this.#capabilities.has(capability.name)) {
      throw new Error(`Duplicate capability: ${capability.name}`);
    }

    this.#capabilities.set(capability.name, capability);
  }

  definitions(): ModelToolDefinition[] {
    return [...this.#capabilities.values()].map((capability) => ({
      name: capability.name,
      description: capability.description,
      parameters: capability.inputSchema,
    }));
  }

  async invoke(call: ModelToolCall, options: CapabilityInvocationOptions): Promise<unknown> {
    const capability = this.#capabilities.get(call.name);
    if (!capability) {
      throw new CapabilityNotFoundError(call.name);
    }

    let input: unknown;
    try {
      input = capability.parseInput(call.input);
    } catch (error) {
      throw new CapabilityInputError(call.name, { cause: error });
    }

    let authorization: Extract<AuthorityDecision, { allowed: true }> | undefined;
    if (capability.effect === "execute") {
      if (!options.authorityGate) {
        throw new AuthorizationRequiredError(call.name);
      }

      let decision: AuthorityDecision;
      try {
        decision = await options.authorityGate.authorize({
          capability: capability.name,
          input,
          modelId: options.modelId,
          toolCallId: call.id,
        });
      } catch (error) {
        throw new AuthorizationUnavailableError(call.name, { cause: error });
      }

      if (!decision.allowed) {
        throw new AuthorizationDeniedError(call.name);
      }

      authorization = decision;
    }

    return capability.run(input, {
      modelId: options.modelId,
      toolCallId: call.id,
      signal: options.signal,
      authorization,
    });
  }
}

