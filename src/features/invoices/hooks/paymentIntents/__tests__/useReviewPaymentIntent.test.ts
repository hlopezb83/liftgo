import { describe, expect, it, vi } from "vitest";
import { cashFlowProjectionKeys, reportKeys } from "@/lib/query/entityKeys";
import { adminPaymentIntentsKeys } from "../../../lib/paymentIntentsQueryKeys";
import { invoiceKeys, paymentKeys } from "../../../lib/queryKeys";

const captured = vi.hoisted(() => ({
  invalidateKeys: undefined as unknown[] | undefined,
}));

vi.mock("@/hooks/useEntityMutation", () => ({
  useEntityMutation: (opts: { invalidateKeys?: unknown[] }) => {
    captured.invalidateKeys = opts.invalidateKeys;
    return opts;
  },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: vi.fn() },
}));

import { useReviewPaymentIntent } from "../useReviewPaymentIntent";

describe("useReviewPaymentIntent", () => {
  it("invalidates cash flow, reports, and dashboard financial KPIs", () => {
    useReviewPaymentIntent();
    expect(captured.invalidateKeys).toEqual(
      expect.arrayContaining([
        adminPaymentIntentsKeys.all,
        paymentKeys.all,
        invoiceKeys.all,
        cashFlowProjectionKeys.all,
        reportKeys.all,
        ["dashboard-financial-kpis"],
      ]),
    );
  });
});
