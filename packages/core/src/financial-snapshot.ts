import type { FinancialCapability } from "./types.ts";

export interface MoneyAmount {
  /** ISO 4217 currency code, for example USD. */
  readonly currency: string;
  /** Decimal amount represented as text; never a binary floating-point money value. */
  readonly amount: string;
}

export type FinancialSnapshotStatus = "ready" | "not_connected" | "unavailable";

export interface FinancialSnapshot {
  readonly status: FinancialSnapshotStatus;
  readonly asOf: string;
  readonly accountsConnected: number;
  readonly netWorth?: MoneyAmount;
  readonly liquidCash?: MoneyAmount;
  readonly investedAssets?: MoneyAmount;
  readonly debt?: MoneyAmount;
  readonly monthlyIncome?: MoneyAmount;
  readonly monthlySpend?: MoneyAmount;
}

export interface FinancialSnapshotSource {
  read(signal?: AbortSignal): Promise<FinancialSnapshot>;
}

export function createFinancialSnapshotCapability(
  source: FinancialSnapshotSource,
): FinancialCapability<Record<string, never>, FinancialSnapshot> {
  return {
    name: "financial_snapshot",
    description:
      "Read the user's current aggregate financial snapshot. Use this before making claims about their balances, net worth, cash flow, investments, or debt.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    parseInput(value) {
      if (
        typeof value !== "object" ||
        value === null ||
        Array.isArray(value) ||
        Object.keys(value).length > 0
      ) {
        throw new TypeError("financial_snapshot takes no arguments");
      }
      return {};
    },
    run(_input, context) {
      return source.read(context.signal);
    },
  };
}

