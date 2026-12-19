import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useEntityMutation } from "../useEntityMutation";
import { markOperationalErrorSuppressed } from "@/lib/observability/captureOperationalError";

vi.mock("@/lib/ui/appFeedback", () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock("@/lib/observability/captureOperationalError", () => ({
  captureOperationalError: vi.fn(),
  markOperationalErrorSuppressed: vi.fn(),
}));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

afterEach(() => vi.clearAllMocks());

describe("useEntityMutation stability and re-entry guard", () => {
  it("returns the same mutate reference within a render and across re-renders when state does not change", () => {
    const { client, wrapper } = createWrapper();
    const mutationFn = vi.fn().mockResolvedValue({ id: "1" });

    const { result, rerender, unmount } = renderHook(
      ({ tick }: { tick: number }) => {
        void tick;
        return useEntityMutation({
          mutationFn,
          errorTitle: "Save failed",
        });
      },
      { wrapper, initialProps: { tick: 0 } },
    );

    const firstMutation = result.current;
    const firstMutate = firstMutation.mutate;
    expect(firstMutation.mutate).toBe(firstMutation.mutate);

    rerender({ tick: 1 });

    expect(result.current.mutate).toBe(firstMutate);

    unmount();
    client.clear();
  });

  it("blocks synchronous double-click re-entry via mutate, forwards onSettled, and unlocks after settling", async () => {
    const { client, wrapper } = createWrapper();
    let resolveFirst: ((value: { id: string }) => void) | undefined;
    const mutationFn = vi
      .fn()
      .mockImplementationOnce(() => new Promise<{ id: string }>((resolve) => { resolveFirst = resolve; }))
      .mockResolvedValueOnce({ id: "2" });

    const { result, unmount } = renderHook(
      () => useEntityMutation({ mutationFn, errorTitle: "Save failed" }),
      { wrapper },
    );

    const firstSettled = vi.fn();
    const secondSettled = vi.fn();

    act(() => {
      result.current.mutate("first", { onSettled: firstSettled });
      result.current.mutate("duplicate", { onSettled: secondSettled });
    });

    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(1));
    expect(mutationFn.mock.calls[0][0]).toBe("first");
    expect(secondSettled).not.toHaveBeenCalled();

    await act(async () => {
      resolveFirst?.({ id: "1" });
    });

    await waitFor(() => expect(firstSettled).toHaveBeenCalledTimes(1));

    await act(async () => {
      result.current.mutate("after-settle");
    });

    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(2));
    expect(mutationFn.mock.calls[1][0]).toBe("after-settle");

    unmount();
    client.clear();
  });

  it("keeps mutateAsync untouched and returning the resolved mutation value", async () => {
    const { client, wrapper } = createWrapper();
    const mutationFn = vi.fn(async (id: string) => ({ id }));

    const { result, unmount } = renderHook(
      () => useEntityMutation({ mutationFn, errorTitle: "Save failed" }),
      { wrapper },
    );

    const [a, b] = await Promise.all([
      result.current.mutateAsync("a"),
      result.current.mutateAsync("b"),
    ]);

    expect(a).toEqual({ id: "a" });
    expect(b).toEqual({ id: "b" });
    expect(mutationFn).toHaveBeenCalledTimes(2);

    unmount();
    client.clear();
  });

  it("ignores session-expired errors without calling custom onError or notifyError", async () => {
    const { notifyError } = await import("@/lib/ui/appFeedback");
    const { client, wrapper } = createWrapper();
    const expiredErr = Object.assign(new Error("JWT expired"), { code: "PGRST301" });
    const onError = vi.fn();

    const { result, unmount } = renderHook(
      () => useEntityMutation({ mutationFn: async () => { throw expiredErr; }, errorTitle: "Save failed", onError }),
      { wrapper },
    );

    act(() => { result.current.mutate(undefined); });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(onError).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();

    unmount();
    client.clear();
  });

  it("marks error suppressed when custom onError returns true or onBusinessBlock handles it", async () => {
    const { notifyError } = await import("@/lib/ui/appFeedback");
    const { client, wrapper } = createWrapper();
    const benignErr = new Error("already in progress");

    const { result: customResult, unmount: unmountCustom } = renderHook(
      () => useEntityMutation({
        mutationFn: async () => { throw benignErr; },
        errorTitle: "Save failed",
        onError: () => true,
      }),
      { wrapper },
    );

    act(() => { customResult.current.mutate(undefined); });
    await waitFor(() => expect(customResult.current.isError).toBe(true));
    expect(markOperationalErrorSuppressed).toHaveBeenCalledWith(benignErr);
    expect(notifyError).not.toHaveBeenCalled();
    unmountCustom();

    vi.clearAllMocks();
    const blockErr = new Error("El monto excede el saldo pendiente de la factura");
    const onBusinessBlock = vi.fn();
    const { result: blockResult, unmount: unmountBlock } = renderHook(
      () => useEntityMutation({
        mutationFn: async () => { throw blockErr; },
        errorTitle: "Save failed",
        onBusinessBlock,
      }),
      { wrapper },
    );

    act(() => { blockResult.current.mutate(undefined); });
    await waitFor(() => expect(blockResult.current.isError).toBe(true));
    expect(onBusinessBlock).toHaveBeenCalledTimes(1);
    expect(markOperationalErrorSuppressed).toHaveBeenCalledWith(blockErr);
    expect(notifyError).not.toHaveBeenCalled();
    unmountBlock();
    client.clear();
  });
});
