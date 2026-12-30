import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { incomeStatementKeys } from "@/lib/query/entityKeys";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { creditNoteKeys, invoiceKeys, paymentKeys } from "../../../lib/queryKeys";
import {
  useRefreshCancellationStatus,
  useRefreshCreditNoteCancellationStatus,
  useRefreshRepCancellationStatus,
} from "../useRefreshCancellationStatus";

const { invoke, success, warning, info } = vi.hoisted(() => ({
  invoke: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: vi.fn(), notifySuccess: success, notifyWarning: warning, notifyInfo: info,
  notifyValidation: vi.fn(), notifyAsync: vi.fn(),
}));

beforeEach(() => { vi.clearAllMocks(); });

describe.each([
  {
    hook: useRefreshCancellationStatus, idField: "invoice_id",
    accepted: "Cancelación aceptada por el SAT",
    keys: [invoiceKeys.all, invoiceKeys.detail("doc-1")],
  },
  {
    hook: useRefreshCreditNoteCancellationStatus, idField: "credit_note_id",
    accepted: "Cancelación de NC aceptada por el SAT",
    keys: [creditNoteKeys.all, invoiceKeys.all, incomeStatementKeys.all],
  },
  {
    hook: useRefreshRepCancellationStatus, idField: "payment_id",
    accepted: "Cancelación de REP aceptada por el SAT",
    keys: [paymentKeys.all, invoiceKeys.all],
  },
])("Estado de cancelación por $idField", ({ hook, idField, accepted, keys }) => {
  it.each([
    ["accepted", success, accepted],
    ["rejected", warning, { title: "Cancelación rechazada", description: "El receptor no aceptó la cancelación." }],
    ["expired", warning, "Cancelación expirada"],
    ["pending", info, "Cancelación solicitada. El documento sigue vigente mientras se resuelve."],
  ] as const)("conserva solicitud, caché y aviso para %s", async (status, notify, message) => {
    invoke.mockResolvedValueOnce({ data: { cancellation_status: status }, error: null });
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(hook, { wrapper: Wrapper });
    result.current.mutate("doc-1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invoke).toHaveBeenCalledExactlyOnceWith("refresh-cancellation-status", { body: { [idField]: "doc-1" } });
    expect(invalidate.mock.calls).toEqual(keys.map((queryKey) => [{ queryKey }]));
    expect(notify).toHaveBeenCalledExactlyOnceWith(message);
    expect(success.mock.calls.length + warning.mock.calls.length + info.mock.calls.length).toBe(1);
  });
});
