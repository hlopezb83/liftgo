import { renderHook, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import {
  createSupabaseChainMock,
  type FunctionsInvokeResponse,
} from "@/test/helpers/supabaseChain";

let cancelResp: FunctionsInvokeResponse = { data: null, error: null };
let lastBody: unknown = null;
const steps: string[] = [];
const rebillCalls: { p_invoice_id: string; p_authorize: boolean; p_reason: string | null }[] = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: createSupabaseChainMock({
    functionsResolvers: {
      "cancel-cfdi": (body) => {
        steps.push("cancel");
        lastBody = body;
        return cancelResp;
      },
    },
    rpcResolvers: {
      set_extension_rebill_authorization: (args) => {
        const call = args as (typeof rebillCalls)[number];
        steps.push(call.p_authorize ? "authorize" : "discard");
        rebillCalls.push(call);
        return { data: null, error: null };
      },
    },
  }),
}));
const notifyWarningMock = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: vi.fn(),
  notifyWarning: (...args: unknown[]) => notifyWarningMock(...args),
  notifySuccess: vi.fn(),
  notifyInfo: vi.fn(),
  notifyValidation: vi.fn(),
  notifyAsync: vi.fn(),
}));

import { useCancelCfdi } from "../useCancelCfdi";

describe("useCancelCfdi", () => {
  beforeEach(() => {
    cancelResp = { data: null, error: null };
    lastBody = null;
    steps.length = 0;
    rebillCalls.length = 0;
    notifyWarningMock.mockClear();
  });

  it("envía motivo y substitution_uuid; éxito con accepted=true", async () => {
    cancelResp = { data: { accepted: true, cancellation_status: "accepted" }, error: null };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
    result.current.mutate({ invoiceId: "inv-1", motive: "01", substitutionUuid: "sub-uuid" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(lastBody).toMatchObject({
      invoice_id: "inv-1",
      motive: "01",
      substitution_uuid: "sub-uuid",
    });
  });

  it("dispara notifyWarning cuando el SAT marca pending", async () => {
    cancelResp = {
      data: { accepted: false, cancellation_status: "pending", warning: "esperando 72h" },
      error: null,
    };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
    result.current.mutate({ invoiceId: "inv-1", motive: "02" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(notifyWarningMock).toHaveBeenCalled();
  });

  it("propaga data.error", async () => {
    cancelResp = { data: { error: "Only stamped invoices can be cancelled" }, error: null };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
    result.current.mutate({ invoiceId: "inv-1", motive: "02" });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
  it("PAC_UNCERTAIN se muestra como aviso de verificación, no como error", async () => {
    const { notifyError } = await import("@/lib/ui/appFeedback");
    cancelResp = {
      data: null,
      error: Object.assign(new Error("Edge Function returned a non-2xx status code"), {
        context: new Response(JSON.stringify({ error: "El PAC no confirmó", code: "PAC_UNCERTAIN" }), { status: 502 }),
      }),
    } as FunctionsInvokeResponse;
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
    result.current.mutate({ invoiceId: "inv-1", motive: "02" });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(notifyWarningMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Cancelación en verificación" }),
      expect.anything(),
    );
    expect(notifyError).not.toHaveBeenCalled();
  });

  describe("refacturación de la extensión ligada", () => {
    const rebill = { authorize: true, reason: "Factura con RFC equivocado" };

    it("registra la autorización antes de cancelar", async () => {
      cancelResp = { data: { accepted: false, cancellation_status: "pending" }, error: null };
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
      result.current.mutate({ invoiceId: "inv-1", motive: "02", rebill });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(steps).toEqual(["authorize", "cancel"]);
      expect(rebillCalls[0]).toEqual({ p_invoice_id: "inv-1", p_authorize: true, p_reason: "Factura con RFC equivocado" });
    });

    it("si la cancelación falla de forma definitiva, retira la autorización", async () => {
      cancelResp = { data: { error: "Only stamped invoices can be cancelled" }, error: null };
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
      result.current.mutate({ invoiceId: "inv-1", motive: "02", rebill });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(steps).toEqual(["authorize", "cancel", "discard"]);
    });

    it("con el PAC sin confirmar, la autorización se conserva", async () => {
      cancelResp = {
        data: null,
        error: Object.assign(new Error("Edge Function returned a non-2xx status code"), {
          context: new Response(JSON.stringify({ error: "El PAC no confirmó", code: "PAC_UNCERTAIN" }), { status: 502 }),
        }),
      } as FunctionsInvokeResponse;
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
      result.current.mutate({ invoiceId: "inv-1", motive: "02", rebill });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(steps).toEqual(["authorize", "cancel"]);
    });

    it("sin marcar la casilla, retira autorizaciones anteriores y cancela", async () => {
      cancelResp = { data: { accepted: true, cancellation_status: "accepted" }, error: null };
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
      result.current.mutate({ invoiceId: "inv-1", motive: "03", rebill: { authorize: false, reason: "" } });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(steps).toEqual(["discard", "cancel"]);
    });

    it("factura sin extensión ligada no registra nada", async () => {
      cancelResp = { data: { accepted: true, cancellation_status: "accepted" }, error: null };
      const { Wrapper } = createQueryWrapper();
      const { result } = renderHook(() => useCancelCfdi(), { wrapper: Wrapper });
      result.current.mutate({ invoiceId: "inv-1", motive: "02" });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(steps).toEqual(["cancel"]);
    });
  });
});
