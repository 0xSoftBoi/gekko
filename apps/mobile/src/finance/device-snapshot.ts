import type { FinancialSnapshotSource } from "@gekko/core";

/**
 * Honest placeholder for the account-linking layer. The model receives an explicit
 * not-connected result instead of being allowed to infer or invent personal balances.
 */
export const deviceFinancialSnapshotSource: FinancialSnapshotSource = {
  async read() {
    return {
      status: "not_connected",
      asOf: new Date().toISOString(),
      accountsConnected: 0,
    };
  },
};

