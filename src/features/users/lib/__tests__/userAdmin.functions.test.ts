import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireInternalOrganization: vi.fn(),
  enforceRateLimit: vi.fn(),
  assertTargetInOrganization: vi.fn(),
  setUserStatus: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validatorFn: ((data: unknown) => unknown) | undefined;
    const builder = {
      middleware: () => builder,
      validator: (fn: (data: unknown) => unknown) => {
        validatorFn = fn;
        return builder;
      },
      handler: (fn: (ctx: { data: unknown; context: unknown }) => unknown) => {
        const validate = validatorFn;
        return async (input: { data: unknown; context: unknown }) => {
          const validated = validate ? validate(input?.data) : input?.data;
          return fn({ ...input, data: validated });
        };
      },
    };
    return builder;
  },
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));

vi.mock("@/lib/server/adminGuards.server", async () => {
  const { HttpError } = await import("@/lib/server/guards/httpError");
  const { isEmail, isNonEmptyString, isUUID, isValidRole } = await import(
    "@/lib/server/guards/validation"
  );
  return {
    HttpError,
    isEmail,
    isNonEmptyString,
    isUUID,
    isValidRole,
    requireAdmin: state.requireAdmin,
    requireInternalOrganization: state.requireInternalOrganization,
    enforceRateLimit: state.enforceRateLimit,
    assertTargetInOrganization: state.assertTargetInOrganization,
    generateSecurePassword: () => "Synthetic-Only-Password-123!",
  };
});

vi.mock("../../server/userStatus.server", () => ({
  setUserStatus: state.setUserStatus,
}));

import {
  deleteUserFn,
  inviteUserFn,
  resetUserPasswordFn,
  toggleUserStatusFn,
} from "../userAdmin.functions";

type FnCaller = (input: {
  data: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const inviteUser = inviteUserFn as unknown as FnCaller;
const deleteUser = deleteUserFn as unknown as FnCaller;
const resetPassword = resetUserPasswordFn as unknown as FnCaller;
const toggleStatus = toggleUserStatusFn as unknown as FnCaller;

const CALLER_ID = "11111111-1111-4111-8111-111111111111";
const TARGET_ID = "22222222-2222-4222-8222-222222222222";
const context = { userId: CALLER_ID, supabase: {} };

describe("userAdmin.functions runtime Zod validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.rpc.mockResolvedValue({ data: null, error: null });
    const admin = {
      rpc: state.rpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null }),
            }),
          }),
        }),
      }),
    };
    state.requireAdmin.mockResolvedValue({ admin });
    state.requireInternalOrganization.mockResolvedValue("33333333-3333-4333-8333-333333333333");
    state.enforceRateLimit.mockResolvedValue(undefined);
    state.assertTargetInOrganization.mockResolvedValue(undefined);
    state.setUserStatus.mockResolvedValue({ status: "synchronized", is_active: false });
  });

  it.each([
    null,
    undefined,
    "not-an-object",
    {},
    { email: "bad", full_name: "Ana", role: "dispatcher" },
    { email: "ana@example.com", full_name: "   ", role: "dispatcher" },
    { email: "ana@example.com", full_name: "Ana", role: "superadmin" },
    { email: "ana@example.com", full_name: "Ana", role: "dispatcher", password: "weak" },
  ])("inviteUserFn rejects malformed payload %j with 400 before auth guard", async (payload) => {
    await expect(inviteUser({ data: payload, context })).rejects.toMatchObject({ status: 400 });
    expect(state.requireAdmin).not.toHaveBeenCalled();
  });

  it.each([null, undefined, 123, {}, { user_id: "not-a-uuid" }])(
    "deleteUserFn rejects malformed payload %j with 400 before auth guard",
    async (payload) => {
      await expect(deleteUser({ data: payload, context })).rejects.toMatchObject({ status: 400 });
      expect(state.requireAdmin).not.toHaveBeenCalled();
    },
  );

  it.each([null, undefined, [], {}, { user_id: "bad" }])(
    "resetUserPasswordFn rejects malformed payload %j with 400 before auth guard",
    async (payload) => {
      await expect(resetPassword({ data: payload, context })).rejects.toMatchObject({ status: 400 });
      expect(state.requireAdmin).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    undefined,
    {},
    { user_id: "bad", is_active: true },
    { user_id: TARGET_ID, is_active: "yes" },
    { user_id: TARGET_ID, is_active: false, expected_version: 123 },
  ])("toggleUserStatusFn rejects malformed payload %j with 400 before auth guard", async (payload) => {
    await expect(toggleStatus({ data: payload, context })).rejects.toMatchObject({ status: 400 });
    expect(state.requireAdmin).not.toHaveBeenCalled();
  });

  it("toggleUserStatusFn accepts valid payload and calls setUserStatus", async () => {
    const res = await toggleStatus({
      data: { user_id: TARGET_ID, is_active: false, expected_version: "2026-10-01T00:00:00Z" },
      context,
    });

    expect(res).toEqual({ status: "synchronized", is_active: false });
    expect(state.requireAdmin).toHaveBeenCalledTimes(1);
    expect(state.rpc).toHaveBeenCalledWith("assert_not_last_active_admin", {
      _target_user_id: TARGET_ID,
      _organization_id: "33333333-3333-4333-8333-333333333333",
    });
    expect(state.setUserStatus).toHaveBeenCalledWith(
      expect.objectContaining({ rpc: expect.any(Function) }),
      TARGET_ID,
      false,
      "2026-10-01T00:00:00Z",
    );
  });
});
