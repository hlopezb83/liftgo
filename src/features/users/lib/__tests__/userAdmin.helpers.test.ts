const mockCaptureServerError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: mockCaptureServerError,
}));

import { describe, expect, it, vi } from "vitest";
import {
  assertNotLastActiveAdmin,
  assertResettableTarget,
  finalizeInvitedUser,
  validateInviteInput,
} from "../userAdmin.helpers";

class TestHttpError extends Error {
  readonly cause?: unknown;
  constructor(readonly status: number, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.cause = options?.cause;
  }
}

type Guards = typeof import("@/lib/server/adminGuards.server");
type AdminClient = Awaited<ReturnType<Guards["requireAdmin"]>>["admin"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_ROLES = new Set(["admin", "administrativo", "dispatcher", "mechanic"]);

function makeGuards(assertTarget = vi.fn().mockResolvedValue(undefined)): Guards {
  return {
    HttpError: TestHttpError,
    isEmail: (v: unknown): v is string => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    isNonEmptyString: (v: unknown, max = 500): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max,
    isValidRole: (v: unknown): boolean => typeof v === "string" && VALID_ROLES.has(v),
    isUUID: (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v),
    assertTargetInOrganization: assertTarget,
  } as unknown as Guards;
}

const ORG_ID = "10000000-0000-4000-8000-000000000001";
const CALLER_ID = "20000000-0000-4000-8000-000000000001";
const TARGET_ID = "30000000-0000-4000-8000-000000000001";

async function expectHttpAsync(fn: () => Promise<unknown>, status: number, text: string | RegExp) {
  try {
    await fn();
    expect.unreachable("Expected HttpError");
  } catch (err) {
    expect(err).toBeInstanceOf(TestHttpError);
    expect((err as TestHttpError).status).toBe(status);
    expect((err as TestHttpError).message).toMatch(text);
  }
}

describe("userAdmin.helpers", () => {
  it("validates invite email, full_name, role, and strong password rules", () => {
    const g = makeGuards();
    expect(() => validateInviteInput(g, { email: "bad", full_name: "Ana", role: "admin" })).toThrow(/valid email/);
    expect(() => validateInviteInput(g, { email: "ana@example.invalid", full_name: " ", role: "admin" })).toThrow(/full_name/);
    expect(() => validateInviteInput(g, { email: "ana@example.invalid", full_name: "Ana", role: "owner" as "admin" })).toThrow(/Invalid role/);
    expect(() => validateInviteInput(g, {
      email: "ana@example.invalid",
      full_name: "Ana",
      role: "dispatcher",
      password: "weak",
    })).toThrow(/12-72 caracteres/);
    expect(() => validateInviteInput(g, {
      email: "ana@example.invalid",
      full_name: "Ana",
      role: "dispatcher",
      password: "StrongPassword1!",
    })).not.toThrow();
  });

  it("finalizes invited user or compensates public rows + auth user on RPC failure", async () => {
    const g = makeGuards();
    const rpcOk = vi.fn().mockResolvedValue({ error: null });
    const deleteUser = vi.fn().mockResolvedValue({ error: null });
    await finalizeInvitedUser(
      g,
      { rpc: rpcOk, auth: { admin: { deleteUser } } } as unknown as AdminClient,
      TARGET_ID,
      { email: "ana@example.invalid", full_name: "Ana", role: "dispatcher" },
      ORG_ID,
      CALLER_ID,
    );
    expect(rpcOk).toHaveBeenCalledWith("provision_invited_internal_user", expect.objectContaining({ p_user_id: TARGET_ID }));
    expect(deleteUser).not.toHaveBeenCalled();

    const rpcFail = vi.fn()
      .mockResolvedValueOnce({ error: { message: "db fail" } })
      .mockResolvedValueOnce({ error: null });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectHttpAsync(
      () => finalizeInvitedUser(
        g,
        { rpc: rpcFail, auth: { admin: { deleteUser } } } as unknown as AdminClient,
        TARGET_ID,
        { email: "ana@example.invalid", full_name: "Ana", role: "dispatcher" },
        ORG_ID,
        CALLER_ID,
      ),
      500,
      /No se pudo completar/,
    );
    expect(rpcFail).toHaveBeenNthCalledWith(2, "discard_invited_internal_user", { p_user_id: TARGET_ID, p_organization_id: ORG_ID });
    expect(deleteUser).toHaveBeenCalledWith(TARGET_ID);
    errSpy.mockRestore();
  });

  it("captures cleanup discard and deleteUser errors while preserving provisionErr cause", async () => {
    mockCaptureServerError.mockClear();
    const g = makeGuards();
    const provisionErr = { message: "provision fail" };
    const discardErr = { message: "discard fail" };
    const delErr = { message: "deleteUser fail" };
    const rpcFail = vi.fn()
      .mockResolvedValueOnce({ error: provisionErr })
      .mockResolvedValueOnce({ error: discardErr });
    const deleteUser = vi.fn().mockResolvedValue({ error: delErr });
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(
        finalizeInvitedUser(
          g,
          { rpc: rpcFail, auth: { admin: { deleteUser } } } as unknown as AdminClient,
          TARGET_ID,
          { email: "ana@example.invalid", full_name: "Ana", role: "dispatcher" },
          ORG_ID,
          CALLER_ID,
        ),
      ).rejects.toMatchObject({ status: 500, cause: provisionErr });
      expect(mockCaptureServerError).toHaveBeenCalledWith(discardErr, { source: "invite-user.cleanup.discard" });
      expect(mockCaptureServerError).toHaveBeenCalledWith(delErr, { source: "invite-user.cleanup.deleteUser" });
    } finally {
      errSpy.mockRestore();
    }
  });

  it("enforces resettable target rules and prevents resetting an admin", async () => {
    const order: string[] = [];
    const assertTarget = vi.fn().mockImplementation(async () => { order.push("assertTarget"); });
    const g = makeGuards(assertTarget);
    const maybeSingle = vi.fn()
      .mockImplementationOnce(async () => { order.push("readRole"); return { data: { user_id: TARGET_ID } }; })
      .mockImplementationOnce(async () => ({ data: null }));
    const admin = {
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle }) }) }) }),
    } as unknown as AdminClient;

    await expectHttpAsync(() => assertResettableTarget(g, admin, "bad", CALLER_ID, ORG_ID), 400, /valid UUID/);
    await expectHttpAsync(() => assertResettableTarget(g, admin, CALLER_ID, CALLER_ID, ORG_ID), 400, /Olvidé mi contraseña/);
    await expectHttpAsync(() => assertResettableTarget(g, admin, TARGET_ID, CALLER_ID, ORG_ID), 403, /administrador/);
    expect(order).toEqual(["assertTarget", "readRole"]);
    await expect(assertResettableTarget(g, admin, TARGET_ID, CALLER_ID, ORG_ID)).resolves.toBeUndefined();
  });

  it("delegates last-active-admin invariant to locked DB RPC and preserves error contracts", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const g = makeGuards();
    const rpc = vi.fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({
        error: {
          message: "LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo.",
        },
      })
      .mockResolvedValueOnce({ error: { message: "TARGET_NOT_IN_ORGANIZATION" } })
      .mockResolvedValueOnce({ error: { message: "connection lost" } });

    const admin = { rpc } as unknown as AdminClient;

    await expect(assertNotLastActiveAdmin(g, admin, TARGET_ID, ORG_ID)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("assert_not_last_active_admin", {
      _target_user_id: TARGET_ID,
      _organization_id: ORG_ID,
    });

    await expectHttpAsync(
      () => assertNotLastActiveAdmin(g, admin, TARGET_ID, ORG_ID),
      400,
      /LAST_ADMIN_CANNOT_BE_DEACTIVATED: no puedes desactivar al último administrador activo\./,
    );
    await expectHttpAsync(
      () => assertNotLastActiveAdmin(g, admin, TARGET_ID, ORG_ID),
      404,
      /Usuario no encontrado en tu empresa/,
    );
    await expectHttpAsync(
      () => assertNotLastActiveAdmin(g, admin, TARGET_ID, ORG_ID),
      500,
      /No se pudo verificar/,
    );
    errSpy.mockRestore();
  });
});
