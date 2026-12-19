const mockCaptureServerError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: mockCaptureServerError,
}));

import { describe, expect, it, vi } from "vitest";
import { HttpError, type AdminClient } from "@/lib/server/guards/httpError";
import { setUserStatus } from "../userStatus.server";

const initialVersion = "2026-01-01T00:00:00.000Z";
const userId = "fixture-user";
const secondAdminId = "fixture-admin-2";
const orgId = "10000000-0000-4000-8000-000000000001";

describe("last active admin lock and RPC error mapping", () => {
  it("maps LAST_ADMIN_CANNOT_BE_DEACTIVATED and other atomic RPC errors without touching Auth", async () => {
    const makeRpcAdmin = (message: string) => ({
      from: () => { throw new Error("unexpected table read"); },
      rpc: vi.fn(async () => ({ data: null, error: { message } })),
      auth: { admin: { updateUserById: vi.fn() } },
    });

    const lastAdmin = makeRpcAdmin(
      "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
    );
    await expect(setUserStatus(lastAdmin as unknown as AdminClient, userId, false, undefined, orgId))
      .rejects.toMatchObject({
        status: 400,
        message: "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
      });
    expect(lastAdmin.auth.admin.updateUserById).not.toHaveBeenCalled();

    const outsideOrg = makeRpcAdmin("TARGET_NOT_IN_ORGANIZATION");
    await expect(setUserStatus(outsideOrg as unknown as AdminClient, userId, false, undefined, orgId))
      .rejects.toBeInstanceOf(HttpError);
    await expect(setUserStatus(outsideOrg as unknown as AdminClient, userId, false, undefined, orgId))
      .rejects.toMatchObject({ status: 404 });

    const missingProfile = makeRpcAdmin("PROFILE_NOT_FOUND");
    await expect(setUserStatus(missingProfile as unknown as AdminClient, userId, false, undefined, orgId))
      .rejects.toMatchObject({ status: 503 });

    const generic = makeRpcAdmin("deadlock detected");
    mockCaptureServerError.mockClear();
    await expect(setUserStatus(generic as unknown as AdminClient, userId, false, undefined, orgId))
      .rejects.toMatchObject({ status: 409, cause: { message: "deadlock detected" } });
    expect(mockCaptureServerError).toHaveBeenCalledWith(
      { message: "deadlock detected" },
      { source: "toggle-user-status.rpc", status: 409 },
    );
  });

  it("serializes two concurrent last-admin deactivations so at most one succeeds", async () => {
    const admins = new Map<string, { is_active: boolean; updated_at: string }>([
      [userId, { is_active: true, updated_at: initialVersion }],
      [secondAdminId, { is_active: true, updated_at: initialVersion }],
    ]);
    let lockChain = Promise.resolve();
    const withTenantLock = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = lockChain.then(fn, fn);
      lockChain = next.then(() => undefined, () => undefined);
      return next;
    };

    const concurrentAdmin = {
      from: () => {
        let targetId = userId;
        const query = {
          select: () => query,
          eq: (key: string, value: unknown) => { if (key === "user_id") targetId = String(value); return query; },
          maybeSingle: async () => {
            const row = admins.get(targetId);
            return { data: row ? { ...row } : null, error: null };
          },
        };
        return query;
      },
      rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
        if (fn === "revoke_user_sessions") return { error: null };
        if (fn !== "assert_and_toggle_user_status") return { data: null, error: null };
        return withTenantLock(async () => {
          const targetId = String(args._target_user_id);
          const nextActive = Boolean(args._is_active);
          const row = admins.get(targetId)!;
          const activeOthers = [...admins.entries()].filter(([id, state]) => id !== targetId && state.is_active).length;
          if (!nextActive && activeOthers === 0) {
            return {
              data: null,
              error: {
                message: "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
              },
            };
          }
          const prevActive = row.is_active;
          row.is_active = nextActive;
          row.updated_at = new Date(Date.parse(row.updated_at) + 1).toISOString();
          return {
            data: {
              status: "updated",
              previous_is_active: prevActive,
              is_active: nextActive,
              updated_at: row.updated_at,
            },
            error: null,
          };
        });
      }),
      auth: { admin: { updateUserById: vi.fn(async () => ({ error: null })) } },
    } as unknown as AdminClient;

    const results = await Promise.allSettled([
      setUserStatus(concurrentAdmin, userId, false, undefined, orgId),
      setUserStatus(concurrentAdmin, secondAdminId, false, undefined, orgId),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
      status: 400,
      message: "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
    });
    const remainingActiveAdmins = [...admins.values()].filter((s) => s.is_active).length;
    expect(remainingActiveAdmins).toBe(1);
  });
});
