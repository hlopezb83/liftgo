import { describe, expect, it, vi, beforeEach } from "vitest";
import { createSupabaseChainMock } from "@/test/helpers/supabaseChain";

const selectSpy = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: createSupabaseChainMock({
    tableResolvers: {
      audit_logs: (calls) => {
        const selectCall = calls.find((c) => c.method === "select");
        selectSpy(selectCall?.args[0]);
        return {
          data: [
            {
              id: "log-1",
              table_name: "invoices",
              record_id: "inv-1",
              action: "UPDATE",
              changed_fields: ["status"],
              user_id: null,
              created_at: "2026-12-01T10:00:00Z",
              source: "user",
              is_e2e: false,
              old_data: { status: "draft" },
              new_data: { status: "sent" },
              new_name: null,
              new_booking: null,
              new_contract: null,
              new_invoice: "FAC-001",
              new_quote: null,
              new_delivery: null,
              new_desc: null,
              old_name: null,
              old_booking: null,
              old_contract: null,
              old_invoice: "FAC-001",
              old_quote: null,
              old_delivery: null,
              old_desc: null,
              new_full: null,
              old_full: null,
              new_email: null,
              old_email: null,
              new_role: null,
              old_role: null,
            },
          ],
          error: null,
        };
      },
    },
  }),
}));

import { auditLogsQueries } from "../auditLogQueries";

describe("auditLogsQueries.list", () => {
  beforeEach(() => {
    selectSpy.mockClear();
  });

  it("solicita y mapea old_data/new_data cuando filters.record_id está definido", async () => {
    const opts = auditLogsQueries.list({ table_name: "invoices", record_id: "inv-1" });
    const rows = await opts.queryFn!({} as never);

    expect(selectSpy).toHaveBeenCalledTimes(1);
    const selectArg = String(selectSpy.mock.calls[0]?.[0] ?? "");
    expect(selectArg).toContain("old_data");
    expect(selectArg).toContain("new_data");
    expect(rows[0]?.old_data).toEqual({ status: "draft" });
    expect(rows[0]?.new_data).toEqual({ status: "sent" });
  });

  it("mantiene la proyección ligera cuando filters.record_id no se envía", async () => {
    const opts = auditLogsQueries.list({ table_name: "invoices" });
    const rows = await opts.queryFn!({} as never);

    expect(selectSpy).toHaveBeenCalledTimes(1);
    const selectArg = String(selectSpy.mock.calls[0]?.[0] ?? "");
    expect(selectArg).not.toContain("old_data, new_data");
    expect(rows[0]?.old_data).toBeUndefined();
    expect(rows[0]?.new_data).toBeUndefined();
  });
});
