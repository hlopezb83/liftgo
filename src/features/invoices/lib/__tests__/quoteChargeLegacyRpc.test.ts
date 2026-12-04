import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpcMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: rpcMock },
}));

import { callLegacyReviewRpc } from "../quoteChargeLegacyRpc";

describe("callLegacyReviewRpc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forwards review, reconcile, and reverse RPC calls preserving response and `this` binding", async () => {
    const response = { data: [{ ok: true }], error: null };
    rpcMock.mockResolvedValue(response);

    const reviewArgs = { p_quote_id: "q-1" };
    await expect(callLegacyReviewRpc("get_quote_charge_legacy_review", reviewArgs)).resolves.toEqual(response);
    expect(rpcMock).toHaveBeenLastCalledWith("get_quote_charge_legacy_review", reviewArgs);

    const reconcileArgs = {
      p_quote_id: "q-1",
      p_invoice_id: "inv-1",
      p_line_index: 0,
      p_expected_hash: "hash-abc",
      p_classification: "matched",
      p_quote_line_id: "ql-1",
      p_quantity: 2,
      p_reason: "Validado",
      p_evidence: "Folio 123",
      p_request_key: "req-1",
    };
    await callLegacyReviewRpc("reconcile_quote_charge_history", reconcileArgs);
    expect(rpcMock).toHaveBeenLastCalledWith("reconcile_quote_charge_history", reconcileArgs);

    const reverseArgs = {
      p_review_id: "rev-1",
      p_reason: "Corrección",
      p_evidence: "Nota",
      p_request_key: "req-2",
    };
    await callLegacyReviewRpc("reverse_quote_charge_history", reverseArgs);
    expect(rpcMock).toHaveBeenLastCalledWith("reverse_quote_charge_history", reverseArgs);
    expect(rpcMock.mock.contexts[0]).toHaveProperty("rpc", rpcMock);
  });
});
