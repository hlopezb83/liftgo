import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppRole } from "@/lib/domain/roles";

const state = vi.hoisted(() => ({
  user: { id: "user-1" } as { id: string } | null,
  rolesByUser: { "user-1": ["admin"], "user-2": ["dispatcher"] } as Record<string, AppRole[]>,
  eqMock: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: state.user }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_col: string, userId: string) => state.eqMock(userId),
      }),
    }),
  },
}));

import { useUserRole } from "../useUserRole";

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  const hook = renderHook(() => useUserRole(), { wrapper: Wrapper });
  return { ...hook, queryClient };
}

beforeEach(() => {
  state.user = { id: "user-1" };
  state.rolesByUser = { "user-1": ["admin"], "user-2": ["dispatcher"] };
  state.eqMock.mockReset().mockImplementation(async (userId: string) => ({
    data: (state.rolesByUser[userId] ?? []).map((role) => ({ role })),
    error: null,
  }));
});

afterEach(cleanup);

describe("V08: useUserRole cache behavior on hot role change and identity change", () => {
  it("refreshes the cached role immediately when ['user_role'] is invalidated", async () => {
    const { result, queryClient } = setup();
    await waitFor(() => expect(result.current.data).toBe("admin"));

    state.rolesByUser["user-1"] = ["mechanic"];
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["user_role"] });
    });

    await waitFor(() => expect(result.current.data).toBe("mechanic"));
    expect(state.eqMock).toHaveBeenCalledTimes(2);
  });

  it("fails closed when user becomes null (sign-out) without querying", async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.data).toBe("admin"));

    state.user = null;
    rerender();

    expect(result.current.data).toBeUndefined();
    expect(state.eqMock).toHaveBeenCalledTimes(1);
  });

  it("does not leak user-1's cached role when switching to user-2", async () => {
    let resolveUser2!: (res: { data: { role: AppRole }[]; error: null }) => void;
    const pendingUser2 = new Promise<{ data: { role: AppRole }[]; error: null }>((resolve) => {
      resolveUser2 = resolve;
    });

    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.data).toBe("admin"));

    state.eqMock.mockReturnValueOnce(pendingUser2);
    state.user = { id: "user-2" };
    rerender();

    expect(result.current.data).toBeUndefined();

    await act(async () => {
      resolveUser2({ data: [{ role: "dispatcher" }], error: null });
      await pendingUser2;
    });

    await waitFor(() => expect(result.current.data).toBe("dispatcher"));
  });
});
