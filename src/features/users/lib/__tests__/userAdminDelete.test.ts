import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  guard: vi.fn(),
  organization: vi.fn(),
  rateLimit: vi.fn(),
  assertTargetInOrg: vi.fn(),
  rpc: vi.fn(),
  captureServerError: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      validator: () => builder,
      handler: (handler: unknown) => handler,
    };
    return builder;
  },
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));

vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: state.captureServerError,
}));

vi.mock("@/lib/server/adminGuards.server", async () => {
  const { HttpError } = await import("@/lib/server/guards/httpError");
  return {
    HttpError,
    requireAdmin: state.guard,
    requireInternalOrganization: state.organization,
    enforceRateLimit: state.rateLimit,
    isUUID: (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
    assertTargetInOrganization: state.assertTargetInOrg,
  };
});

vi.mock("../userAdmin.helpers", () => ({
  validateInviteInput: vi.fn(),
  finalizeInvitedUser: vi.fn(),
  assertResettableTarget: vi.fn(),
  assertNotLastActiveAdmin: vi.fn(),
}));

import { deleteUserFn } from "../userAdmin.functions";

type Handler = (input: {
  data: { user_id: string };
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const deleteUser = deleteUserFn as unknown as Handler;
const CALLER_ID = "11111111-1111-4111-8111-111111111111";
const TARGET_ID = "22222222-2222-4222-8222-222222222222";
const ORG_ID = "33333333-3333-4333-8333-333333333333";
const context = { userId: CALLER_ID, supabase: {} };
const admin = { rpc: state.rpc };

describe("deleteUserFn", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    state.guard.mockResolvedValue({ admin });
    state.organization.mockResolvedValue(ORG_ID);
    state.rateLimit.mockResolvedValue(undefined);
    state.assertTargetInOrg.mockResolvedValue(undefined);
    state.rpc.mockResolvedValue({ error: null });
  });

  it("calls discard_internal_user with caller, target, and organization and returns success", async () => {
    const result = await deleteUser({ data: { user_id: TARGET_ID }, context });

    expect(result).toEqual({ success: true });
    expect(state.rpc).toHaveBeenNthCalledWith(1, "assert_not_last_admin", {
      _target_user_id: TARGET_ID,
    });
    expect(state.rpc).toHaveBeenNthCalledWith(2, "discard_internal_user", {
      p_caller_id: CALLER_ID,
      p_user_id: TARGET_ID,
      p_organization_id: ORG_ID,
    });
  });

  it.each([
    [
      "No se puede eliminar a un operador de plataforma",
      "No se puede eliminar a un operador de plataforma desde esta empresa.",
    ],
    [
      "El usuario pertenece también a otra empresa",
      "Este usuario pertenece también a otra empresa. Desactívalo en lugar de eliminarlo.",
    ],
    [
      "Usuario fuera de la empresa",
      "Solo se pueden eliminar usuarios internos de esta empresa. Actualiza la lista.",
    ],
  ])("maps discard_internal_user domain error (%s) to actionable Spanish message", async (pgMessage, expectedMessage) => {
    state.rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { message: pgMessage } });

    await expect(deleteUser({ data: { user_id: TARGET_ID }, context })).rejects.toThrow(
      expectedMessage,
    );
  });

  it("falls back to generic message and captures unknown database errors as 500 without leaking SQL details", async () => {
    const dbErr = {
      message: 'update or delete on table "users" violates foreign key constraint "prospects_created_by_fkey"',
    };
    state.rpc
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: dbErr });

    await expect(deleteUser({ data: { user_id: TARGET_ID }, context })).rejects.toMatchObject({
      status: 500,
      message: "No se pudo eliminar el usuario. Actualiza la lista para comprobar su estado.",
      cause: dbErr,
    });
    expect(state.captureServerError).toHaveBeenCalledWith(dbErr, {
      source: "delete-user.discard_internal_user",
      status: 500,
    });
  });
});
