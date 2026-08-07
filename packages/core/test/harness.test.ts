import assert from "node:assert/strict";
import test from "node:test";

import {
  GekkoHarness,
  type FinancialCapability,
  type ModelAdapter,
  type ModelRequest,
  type ModelTurn,
} from "../src/index.ts";

class ScriptedModel implements ModelAdapter {
  readonly id = "test/local-model";
  readonly locality = "local" as const;
  readonly requests: ModelRequest[] = [];
  #turn = 0;

  async complete(request: ModelRequest): Promise<ModelTurn> {
    this.requests.push(request);
    this.#turn += 1;

    if (this.#turn === 1) {
      return {
        content: null,
        toolCalls: [{ id: "call-1", name: "net_worth", input: {} }],
      };
    }

    return { content: "Your net worth is $4,200.", toolCalls: [] };
  }
}

const netWorth: FinancialCapability<Record<string, never>, { usd: number }> = {
  name: "net_worth",
  description: "Read the user's current net worth",
  effect: "read",
  inputSchema: { type: "object", additionalProperties: false },
  parseInput(value) {
    assert.deepEqual(value, {});
    return {};
  },
  async run() {
    return { usd: 4200 };
  },
};

test("runs a provider-neutral capability loop", async () => {
  const model = new ScriptedModel();
  const harness = new GekkoHarness({ model, capabilities: [netWorth] });

  const result = await harness.run({ prompt: "How am I doing?" });

  assert.equal(result.text, "Your net worth is $4,200.");
  assert.equal(result.steps, 2);
  assert.equal(model.requests.length, 2);
  assert.equal(model.requests[0]?.tools[0]?.name, "net_worth");

  const toolEvent = result.events.find((event) => event.kind === "tool");
  assert.ok(toolEvent && toolEvent.kind === "tool");
  assert.equal(toolEvent.ok, true);
  assert.deepEqual(JSON.parse(toolEvent.content), { ok: true, value: { usd: 4200 } });
});

test("does not execute a duplicate tool-call id twice", async () => {
  let runs = 0;
  const capability: FinancialCapability<Record<string, never>, { count: number }> = {
    ...netWorth,
    name: "counter",
    async run() {
      runs += 1;
      return { count: runs };
    },
  };

  let turn = 0;
  const model: ModelAdapter = {
    id: "duplicate-test",
    locality: "local",
    async complete() {
      turn += 1;
      if (turn === 1) {
        return {
          content: null,
          toolCalls: [
            { id: "same-id", name: "counter", input: {} },
            { id: "same-id", name: "counter", input: {} },
          ],
        };
      }
      return { content: "done", toolCalls: [] };
    },
  };

  const result = await new GekkoHarness({ model, capabilities: [capability] }).run({
    prompt: "run",
  });

  assert.equal(runs, 1);
  const toolEvents = result.events.filter((event) => event.kind === "tool");
  assert.equal(toolEvents.length, 2);
  assert.equal(toolEvents[1]?.ok, false);
});

