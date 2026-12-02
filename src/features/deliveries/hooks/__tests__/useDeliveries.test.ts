import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { createSupabaseChainMock } from "@/test/helpers/supabaseChain";
import { operationSummaryKeys } from "@/lib/query/operationSummaryKeys";

/**
 * useDeliveries — mutaciones de entregas (ENT-/DEV-).
 * Riesgo: errores silenciosos en logística rompen trazabilidad de equipos.
 */

const { notifyErrorMock } = vi.hoisted(() => ({ notifyErrorMock: vi.fn() }));
vi.mock("@/lib/ui/appFeedback", () => ({ notifyError: notifyErrorMock,
  notifySuccess: vi.fn(),
  notifyInfo: vi.fn(),
  notifyWarning: vi.fn(),
  notifyValidation: vi.fn(),
  notifyAsync: vi.fn(),
}));

const inserts: unknown[] = [];
const updates: Array<{ patch: unknown; eqArgs: unknown[] }> = [];
const deletes: unknown[][] = [];
const completeCalls: unknown[] = [];

let insertResp: { data: unknown; error: { message: string } | null } = {
  data: { id: "d-1", delivery_number: "ENT-0001" }, error: null,
};
let updateResp: { data: unknown; error: { message: string } | null } = {
  data: { id: "d-1" }, error: null,
};
let deleteResp: { data: unknown; error: { message: string } | null } = {
  data: null, error: null,
};
let completeResp: { data: unknown; error: { message: string } | null } = {
  data: { id: "d-1", status: "completed" }, error: null,
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: createSupabaseChainMock({
    rpcResolvers: {
      complete_delivery: (args) => {
        completeCalls.push(args);
        return completeResp;
      },
    },
    tableResolvers: {
      deliveries: (calls) => {
        const ins = calls.find((c) => c.method === "insert");
        if (ins) { inserts.push(ins.args[0]); return insertResp; }
        const upd = calls.find((c) => c.method === "update");
        if (upd) {
          const eq = calls.find((c) => c.method === "eq");
          updates.push({ patch: upd.args[0], eqArgs: eq?.args ?? [] });
          return updateResp;
        }
        const del = calls.find((c) => c.method === "delete");
        if (del) {
          const eq = calls.find((c) => c.method === "eq");
          deletes.push(eq?.args ?? []);
          return deleteResp;
        }
        return { data: null, error: null };
      },
    },
  }),
}));

import { deliveryKeys, useCompleteDelivery, useCreateDelivery, useUpdateDelivery, useDeleteDelivery } from "../useDeliveries";

beforeEach(() => {
  inserts.length = 0; updates.length = 0; deletes.length = 0; completeCalls.length = 0;
  notifyErrorMock.mockReset();
  insertResp = { data: { id: "d-1", delivery_number: "ENT-0001" }, error: null };
  updateResp = { data: { id: "d-1" }, error: null };
  deleteResp = { data: null, error: null };
  completeResp = { data: { id: "d-1", status: "completed" }, error: null };
});

describe("useCreateDelivery", () => {
  it("inserta entrega y devuelve fila con delivery_number generado por DB", async () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCreateDelivery(), { wrapper: Wrapper });

    let created: unknown;
    await act(async () => {
      created = await result.current.mutateAsync({
        booking_id: "b-1", forklift_id: "f-1", type: "delivery",
        scheduled_date: "2026-06-13",
      } as never);
    });

    expect(inserts[0]).toMatchObject({ booking_id: "b-1", forklift_id: "f-1", type: "delivery" });
    expect(created).toMatchObject({ id: "d-1", delivery_number: "ENT-0001" });
  });

  it("propaga error de insert con título localizado", async () => {
    insertResp = { data: null, error: { message: "fk forklift_id" } };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCreateDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ booking_id: "b-1", forklift_id: "x", type: "delivery", scheduled_date: "2026-06-13" } as never).catch(() => {});
    });

    await waitFor(() => expect(notifyErrorMock).toHaveBeenCalled());
    expect(notifyErrorMock.mock.calls[0][0]).toMatchObject({ title: "Error al crear entrega" });
  });

  it("invalida flota, bitácora y ubicaciones sólo cuando se crea con status completed", async () => {
    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const fleetKeys = [
      ["forklifts"] as const,
      ["status_logs"] as const,
      operationSummaryKeys.fleetLocations.all,
      operationSummaryKeys.forkliftLocation.all,
    ];
    const { result } = renderHook(() => useCreateDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        booking_id: "b-1", forklift_id: "f-1", type: "delivery",
        scheduled_date: "2026-06-13", status: "scheduled",
      } as never);
    });
    for (const key of fleetKeys) {
      expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: key });
    }

    invalidateSpy.mockClear();
    await act(async () => {
      await result.current.mutateAsync({
        booking_id: "b-1", forklift_id: "f-1", type: "delivery",
        scheduled_date: "2026-06-13", status: "completed",
      } as never);
    });
    for (const key of fleetKeys) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
    }
  });
});

describe("useUpdateDelivery", () => {
  it("reprogramar refresca la página de atrasados y el contador del panel", async () => {
    const { Wrapper, queryClient } = createQueryWrapper();
    const queueKey = deliveryKeys.byFilter({ purpose: "overdue-page", p_page: 20 });
    const summaryKey = [...operationSummaryKeys.dashboardStats.all, { organizationId: "org-a" }];
    for (const key of [queueKey, summaryKey]) {
      queryClient.setQueryDefaults(key, { gcTime: Infinity });
      queryClient.setQueryData(key, {});
    }
    const { result } = renderHook(() => useUpdateDelivery(), { wrapper: Wrapper });
    await act(async () => { await result.current.mutateAsync({ id: "d-1", scheduled_date: "2026-11-20" }); });
    for (const key of [queueKey, summaryKey]) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });
  it("patch excluye id del update y filtra por eq('id', ...)", async () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useUpdateDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "d-1", notes: "Llegó tarde" } as never);
    });

    expect(updates[0].patch).toEqual({ notes: "Llegó tarde" });
    expect((updates[0].patch as Record<string, unknown>).id).toBeUndefined();
    expect(updates[0].eqArgs).toEqual(["id", "d-1"]);
  });

  it("propaga error con título localizado", async () => {
    updateResp = { data: null, error: { message: "rls" } };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useUpdateDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "d-1", notes: "x" } as never).catch(() => {});
    });

    await waitFor(() => expect(notifyErrorMock).toHaveBeenCalled());
    expect(notifyErrorMock.mock.calls[0][0]).toMatchObject({ title: "Error al actualizar entrega" });
  });
});

describe("useCompleteDelivery", () => {
  it("invalida reservas elegibles tras completar una entrega", async () => {
    const { Wrapper, queryClient } = createQueryWrapper();
    const key = ["bookings", "list", { purpose: "return-inspection" }];
    queryClient.setQueryData(key, []);
    const queueKey = deliveryKeys.byFilter({ purpose: "overdue-page", p_page: 20 });
    const summaryKey = [...operationSummaryKeys.dashboardStats.all, { organizationId: "org-a" }];
    queryClient.setQueryData(queueKey, {});
    queryClient.setQueryData(summaryKey, {});
    const { result } = renderHook(() => useCompleteDelivery(), { wrapper: Wrapper });
    await act(async () => { await result.current.mutateAsync({ id: "d-1" }); });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(queueKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(summaryKey)?.isInvalidated).toBe(true);
  });


  it("usa la RPC atómica y no hace UPDATE directo de status", async () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCompleteDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: "d-1",
        signature_base64: "data:image/png;base64,abc",
        hours_reading: 123.4,
        completed_no_evidence_reason: "Autorizó recepción",
      });
    });

    expect(completeCalls).toEqual([{
      p_delivery_id: "d-1",
      p_signature_base64: "data:image/png;base64,abc",
      p_hours_reading: 123.4,
      p_completed_no_evidence_reason: "Autorizó recepción",
    }]);
    expect(updates).toHaveLength(0);
  });

  it("propaga el rechazo transaccional con título localizado", async () => {
    completeResp = { data: null, error: { message: "La entrega ya fue cancelada" } };
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCompleteDelivery(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ id: "d-1" }).catch(() => {});
    });

    await waitFor(() => expect(notifyErrorMock).toHaveBeenCalled());
    expect(notifyErrorMock.mock.calls[0][0]).toMatchObject({ title: "Error al completar entrega" });
  });
});

describe("useDeleteDelivery", () => {
  it("elimina filtrando por id", async () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useDeleteDelivery(), { wrapper: Wrapper });

    await act(async () => { await result.current.mutateAsync("d-1"); });

    expect(deletes[0]).toEqual(["id", "d-1"]);
  });
});
