import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useEntityMutation } from "../useEntityMutation";

vi.mock("@/lib/ui/appFeedback", () => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock("@/lib/observability/captureOperationalError", () => ({ captureOperationalError: vi.fn() }));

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
});
