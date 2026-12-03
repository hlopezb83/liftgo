import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const mockFrom = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

import { userQueries } from "../userListQueries";

function makeTableChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    order: () => chain,
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

describe("userQueries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("joins profiles and user_roles with null fallback for missing role and true fallback for is_active", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return makeTableChain({
          data: [
            {
              user_id: "u-1",
              full_name: "Ana Admin",
              email: "ana@test.com",
              is_active: true,
              created_at: "2026-01-01T00:00:00Z",
            },
            {
              user_id: "u-2",
              full_name: "Luis Sin Rol",
              email: undefined,
              is_active: null,
              created_at: "2026-01-02T00:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "user_roles") {
        return makeTableChain({
          data: [{ user_id: "u-1", role: "admin" }],
          error: null,
        });
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const qc = new QueryClient();
    const rows = await qc.fetchQuery(userQueries.list());

    expect(rows).toEqual([
      {
        user_id: "u-1",
        full_name: "Ana Admin",
        email: "ana@test.com",
        created_at: "2026-01-01T00:00:00Z",
        role: "admin",
        is_active: true,
      },
      {
        user_id: "u-2",
        full_name: "Luis Sin Rol",
        email: null,
        created_at: "2026-01-02T00:00:00Z",
        role: null,
        is_active: true,
      },
    ]);
  });

  it("applies role and isActive filters", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return makeTableChain({
          data: [
            { user_id: "u-1", full_name: "A", email: "a@t.com", is_active: true, created_at: "1" },
            { user_id: "u-2", full_name: "B", email: "b@t.com", is_active: false, created_at: "2" },
            { user_id: "u-3", full_name: "C", email: "c@t.com", is_active: true, created_at: "3" },
          ],
          error: null,
        });
      }
      if (table === "user_roles") {
        return makeTableChain({
          data: [
            { user_id: "u-1", role: "admin" },
            { user_id: "u-2", role: "admin" },
            { user_id: "u-3", role: "dispatcher" },
          ],
          error: null,
        });
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const qc = new QueryClient();
    const filtered = await qc.fetchQuery(userQueries.list({ role: "admin", isActive: false }));
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.user_id).toBe("u-2");
  });

  it("throws when profiles or user_roles returns an error", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return makeTableChain({ data: null, error: new Error("profiles failed") });
      }
      return makeTableChain({ data: [], error: null });
    });

    const qc = new QueryClient();
    await expect(qc.fetchQuery(userQueries.list())).rejects.toThrow("profiles failed");
  });
});
