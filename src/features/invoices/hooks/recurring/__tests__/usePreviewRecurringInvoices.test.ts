import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppQueryClient } from "@/lib/query/appQueryClient";
import { usePreviewRecurringInvoices } from "../usePreviewRecurringInvoices";

const { captureException, invoke, notifyError } = vi.hoisted(() => ({
  captureException: vi.fn(),
  invoke: vi.fn(),
  notifyError: vi.fn(),
}));
vi.mock("@/lib/supabase/invokeEdgeFunction", () => ({ invokeEdgeFunction: invoke }));
vi.mock("@/lib/ui/appFeedback", () => ({ notifyError, notifySuccess: vi.fn() }));
vi.mock("@/lib/observability/sentry", () => ({
  Sentry: {
    getClient: () => ({}),
    withScope: (work: (scope: { setTag: () => void; setContext: () => void }) => void) => {
      work({ setTag: () => undefined, setContext: () => undefined });
    },
    captureException,
  },
}));

function createPreviewWrapper() {
  const client = createAppQueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  }
  return { client, Wrapper };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const EDGE_FETCH_FAILED = "Failed to send a request to the Edge Function";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});
afterEach(() => vi.restoreAllMocks());

describe("recurring preview request ownership", () => {
  it("ignores a late old horizon and keeps only the latest result", async () => {
    const old = deferred();
    const latest = deferred();
    invoke.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
    const { Wrapper } = createPreviewWrapper();
    const { result } = renderHook(() => usePreviewRecurringInvoices(), { wrapper: Wrapper });
    act(() => result.current.mutate());
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    act(() => result.current.mutate({ includeFuturePeriods: true, futureThroughMonth: "2026-12" }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    expect(invoke.mock.calls[0][1].signal.aborted).toBe(true);
    expect(result.current.data).toBeUndefined();
    await act(async () => latest.resolve({ period: "2026-12", lines: [] }));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.data?.scope).toEqual({ includeFuturePeriods: true, futureThroughMonth: "2026-12" });
    await act(async () => old.resolve({ period: "2026-11", lines: [{ bookingId: "old" }] }));
    expect(result.current.data?.lines).toEqual([]);
    expect(result.current.data?.period).toBe("2026-12");
    expect(invoke).toHaveBeenLastCalledWith("generate-recurring-invoices", {
      body: { preview: true, includeFuturePeriods: true, futureThroughMonth: "2026-12" },
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    [EDGE_FETCH_FAILED, "Error al calcular vista previa"],
    ["Failed to fetch", "Sin conexión"],
  ])("reports an active preview failure (%s) and clears previous data", async (message, title) => {
    invoke.mockResolvedValueOnce({ period: "2026-12", lines: [] });
    const { Wrapper } = createPreviewWrapper();
    const { result } = renderHook(() => usePreviewRecurringInvoices(), { wrapper: Wrapper });
    act(() => result.current.mutate({ includeFuturePeriods: true, futureThroughMonth: "2026-12" }));
    await waitFor(() => expect(result.current.data).toBeDefined());
    const opening = deferred();
    invoke.mockReturnValueOnce(opening.promise);
    act(() => result.current.mutate());
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    const error = new Error(message);
    await act(async () => opening.reject(error));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(false);
    expect(captureException).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message }));
    expect(notifyError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title, error }));
  });

  it("deduplicates identical pending scopes and keeps a canceled preview out of Sentry", async () => {
    const pending = deferred();
    invoke.mockReturnValueOnce(pending.promise);
    const { client, Wrapper } = createPreviewWrapper();
    const { result } = renderHook(() => usePreviewRecurringInvoices(), { wrapper: Wrapper });
    act(() => { result.current.mutate(); result.current.mutate(); });
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
    act(() => result.current.cancel());
    expect(invoke.mock.calls[0][1].signal.aborted).toBe(true);
    const error = new Error(EDGE_FETCH_FAILED);
    await act(async () => pending.reject(error));
    await waitFor(() => expect(client.getMutationCache().getAll()[0]?.state.error).toBe(error));
    expect(result.current.data).toBeUndefined();
    expect(result.current).toMatchObject({ isError: false, isPending: false });
    expect(captureException).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
  });
});
