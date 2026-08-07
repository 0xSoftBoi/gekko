import assert from "node:assert/strict";
import test from "node:test";

import {
  CapabilityRegistry,
  createFinancialSnapshotCapability,
  type FinancialSnapshotSource,
} from "../src/index.ts";

test("financial_snapshot is read-only and returns source-of-truth data", async () => {
  let reads = 0;
  const source: FinancialSnapshotSource = {
    async read() {
      reads += 1;
      return {
        status: "ready",
        asOf: "2026-08-07T00:00:00.000Z",
        accountsConnected: 3,
        netWorth: { currency: "USD", amount: "125000.42" },
      };
    },
  };
  const capability = createFinancialSnapshotCapability(source);
  const registry = new CapabilityRegistry([capability]);

  const output = await registry.invoke(
    { id: "snapshot-1", name: "financial_snapshot", input: {} },
    { modelId: "local/model" },
  );

  assert.equal(capability.effect, "read");
  assert.equal(reads, 1);
  assert.deepEqual(output, {
    status: "ready",
    asOf: "2026-08-07T00:00:00.000Z",
    accountsConnected: 3,
    netWorth: { currency: "USD", amount: "125000.42" },
  });
});

test("financial_snapshot rejects model-invented arguments", () => {
  const capability = createFinancialSnapshotCapability({
    async read() {
      throw new Error("must not run");
    },
  });

  assert.throws(() => capability.parseInput({ account: "secret" }), TypeError);
});

