import assert from "node:assert/strict";
import test from "node:test";

import {
  AuthorizationDeniedError,
  AuthorizationRequiredError,
  AuthorizationUnavailableError,
  CapabilityRegistry,
  type AuthorityGate,
  type FinancialCapability,
  type ModelToolCall,
} from "../src/index.ts";

function fixture() {
  let runs = 0;
  let authorizationId: string | undefined;
  const capability: FinancialCapability<{ dollars: number }, { receipt: string }> = {
    name: "move_money",
    description: "Test-only money movement",
    effect: "execute",
    inputSchema: {
      type: "object",
      properties: { dollars: { type: "number" } },
      required: ["dollars"],
      additionalProperties: false,
    },
    parseInput(value) {
      if (
        typeof value !== "object" ||
        value === null ||
        typeof (value as { dollars?: unknown }).dollars !== "number"
      ) {
        throw new TypeError("dollars is required");
      }
      return { dollars: (value as { dollars: number }).dollars };
    },
    async run(_input, context) {
      runs += 1;
      authorizationId = context.authorization?.authorizationId;
      return { receipt: "test" };
    },
  };

  const registry = new CapabilityRegistry([capability]);
  const call: ModelToolCall = {
    id: "call-money",
    name: "move_money",
    input: { dollars: 25 },
  };

  return {
    registry,
    call,
    runs: () => runs,
    authorizationId: () => authorizationId,
  };
}

test("execute capabilities fail closed without an authority gate", async () => {
  const { registry, call, runs } = fixture();

  await assert.rejects(
    registry.invoke(call, { modelId: "local/model" }),
    AuthorizationRequiredError,
  );
  assert.equal(runs(), 0);
});

test("execute capabilities fail closed when authority is unavailable", async () => {
  const { registry, call, runs } = fixture();
  const authorityGate: AuthorityGate = {
    async authorize() {
      throw new Error("policy service offline");
    },
  };

  await assert.rejects(
    registry.invoke(call, { modelId: "local/model", authorityGate }),
    AuthorizationUnavailableError,
  );
  assert.equal(runs(), 0);
});

test("execute capabilities do not run after a denial", async () => {
  const { registry, call, runs } = fixture();
  const authorityGate: AuthorityGate = {
    async authorize() {
      return { allowed: false, reason: "outside mandate" };
    },
  };

  await assert.rejects(
    registry.invoke(call, { modelId: "local/model", authorityGate }),
    AuthorizationDeniedError,
  );
  assert.equal(runs(), 0);
});

test("an allowed execution receives non-model authorization proof", async () => {
  const { registry, call, runs, authorizationId } = fixture();
  const authorityGate: AuthorityGate = {
    async authorize(request) {
      assert.equal(request.capability, "move_money");
      assert.deepEqual(request.input, { dollars: 25 });
      return { allowed: true, authorizationId: "mandate:test:1" };
    },
  };

  await registry.invoke(call, { modelId: "local/model", authorityGate });

  assert.equal(runs(), 1);
  assert.equal(authorizationId(), "mandate:test:1");
});

