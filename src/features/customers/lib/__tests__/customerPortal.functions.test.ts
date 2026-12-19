import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockCreateServerFn } from "@/test/mockCreateServerFn";

const state = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireInternalOrganization: vi.fn(),
  enforceRateLimit: vi.fn(),
  generateSecurePassword: vi.fn(),
  captureServerError: vi.fn(),
}));

vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: state.captureServerError,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: mockCreateServerFn,
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/adminGuards.server", async () => {
  const { HttpError } = await import("@/lib/server/guards/httpError");
  const { isEmail, isUUID } = await import("@/lib/server/guards/validation");
  return {
    HttpError, isEmail, isUUID,
    requireRole: state.requireRole,
    requireInternalOrganization: state.requireInternalOrganization,
    enforceRateLimit: state.enforceRateLimit,
    generateSecurePassword: state.generateSecurePassword,
  };
});

import { inviteCustomerFn } from "../customerPortal.functions";

type Handler = (i: { data: { customer_id: string; email: string }; context: { userId: string; supabase: object } }) => Promise<unknown>;
const invite = inviteCustomerFn as unknown as Handler;

const ORG_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_ORG_ID = "10000000-0000-4000-8000-000000000099";
const STAFF_ID = "20000000-0000-4000-8000-000000000001";
const CUSTOMER_ID = "30000000-0000-4000-8000-000000000001";
const NEW_USER_ID = "40000000-0000-4000-8000-000000000001";
const LEGACY_USER_ID = "40000000-0000-4000-8000-000000000002";
const CONTEXT = { userId: STAFF_ID, supabase: { tag: "user-client" } };

interface AdminStubOptions {
  relation?: { data: unknown; error: unknown };
  customer?: { data: unknown; error: unknown };
  scopedAccounts?: { data: unknown; error: unknown };
  legacyAccounts?: { data: unknown; error: unknown };
  legacyMemberships?: { data: unknown; error: unknown };
  createUser?: { data: unknown; error: unknown };
  generateLink?: { data: unknown; error: unknown };
  insertPortalAccount?: { error: unknown };
  updateLegacyCustomer?: { data: unknown; error: unknown };
}

function createAdminStub(opts: AdminStubOptions = {}) {
  const calls = {
    createUser: vi.fn().mockResolvedValue(opts.createUser ?? { data: { user: { id: NEW_USER_ID } }, error: null }),
    deleteUser: vi.fn().mockResolvedValue({ error: null }),
    generateLink: vi.fn().mockResolvedValue(
      opts.generateLink ?? { data: { properties: { action_link: "https://portal.test/auth?token=1" } }, error: null },
    ),
    upsertRole: vi.fn().mockResolvedValue({ error: null }),
    updateProfile: vi.fn().mockResolvedValue({ error: null }),
    insertMembership: vi.fn().mockResolvedValue({ error: null }),
    insertPortalAccount: vi.fn().mockResolvedValue(opts.insertPortalAccount ?? { error: null }),
    updateLegacyCustomer: vi.fn().mockResolvedValue(opts.updateLegacyCustomer ?? { data: [{ id: CUSTOMER_ID }], error: null }),
    cleanupDeletes: [] as string[],
    cleanupLegacyReset: vi.fn().mockResolvedValue({ error: null }),
  };
  const del = (table: string) => () => ({
    eq: vi.fn().mockImplementation(async () => { calls.cleanupDeletes.push(table); return { error: null }; }),
  });

  const tables: Record<string, () => unknown> = {
    organization_customers: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: vi.fn().mockResolvedValue(opts.relation ?? { data: { customer_id: CUSTOMER_ID, status: "active" }, error: null }) }) }) }),
    }),
    customers: () => ({
      select: () => ({ eq: () => ({ is: () => ({ single: vi.fn().mockResolvedValue(opts.customer ?? { data: { id: CUSTOMER_ID, user_id: null, name: "Cliente Demo", deleted_at: null }, error: null }) }) }) }),
      update: (payload: Record<string, unknown>) =>
        payload["user_id"] === null
          ? { eq: () => ({ eq: calls.cleanupLegacyReset }) }
          : { eq: () => ({ is: () => ({ select: () => calls.updateLegacyCustomer(payload) }) }) },
    }),
    customer_portal_accounts: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({ in: () => ({ limit: vi.fn().mockResolvedValue(opts.scopedAccounts ?? { data: [], error: null }) }) }),
          limit: vi.fn().mockResolvedValue(opts.legacyAccounts ?? { data: [], error: null }),
        }),
      }),
      insert: calls.insertPortalAccount,
      delete: del("customer_portal_accounts"),
    }),
    organization_memberships: () => ({
      select: () => ({ eq: () => ({ limit: vi.fn().mockResolvedValue(opts.legacyMemberships ?? { data: [], error: null }) }) }),
      insert: calls.insertMembership,
      delete: del("organization_memberships"),
    }),
    user_roles: () => ({ upsert: calls.upsertRole, delete: del("user_roles") }),
    profiles: () => ({ update: () => ({ eq: calls.updateProfile }), delete: del("profiles") }),
  };

  const admin = {
    auth: { admin: { createUser: calls.createUser, deleteUser: calls.deleteUser, generateLink: calls.generateLink } },
    from: vi.fn((table: string) => tables[table]?.()),
  };
  return { admin, calls };
}

describe("inviteCustomerFn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.generateSecurePassword.mockReturnValue("TempPass#123456789012345");
    state.requireInternalOrganization.mockResolvedValue(ORG_ID);
    state.enforceRateLimit.mockResolvedValue(undefined);
  });

  it("fails closed when requireRole, requireInternalOrganization, or enforceRateLimit rejects", async () => {
    const { admin, calls } = createAdminStub();
    state.requireRole.mockRejectedValueOnce(new Error("forbidden"));
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toThrow("forbidden");
    expect(calls.createUser).not.toHaveBeenCalled();

    state.requireRole.mockResolvedValue({ admin });
    state.requireInternalOrganization.mockRejectedValueOnce(new Error("no-internal-org"));
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toThrow("no-internal-org");

    state.enforceRateLimit.mockRejectedValueOnce(new Error("rate-limited"));
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toThrow("rate-limited");
    expect(calls.createUser).not.toHaveBeenCalled();
  });

  it("validates customer_id UUID and email before querying tables or calling guards", async () => {
    const { admin } = createAdminStub();
    state.requireRole.mockResolvedValue({ admin });

    await expect(invite({ data: null as never, context: CONTEXT })).rejects.toMatchObject({ status: 400 });
    await expect(invite({ data: {} as never, context: CONTEXT })).rejects.toMatchObject({ status: 400 });
    await expect(invite({ data: { customer_id: "not-a-uuid", email: "cli@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 400, message: "customer_id must be a valid UUID",
    });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "invalid-email" }, context: CONTEXT })).rejects.toMatchObject({
      status: 400, message: "A valid email is required",
    });
    expect(state.requireRole).not.toHaveBeenCalled();
  });

  it("invites customer with app_metadata.organization_id, portal account, and portal_link", async () => {
    const { admin, calls } = createAdminStub();
    state.requireRole.mockResolvedValue({ admin });

    const res = await invite({ data: { customer_id: CUSTOMER_ID, email: "Cliente@Example.com" }, context: CONTEXT });

    expect(state.requireRole).toHaveBeenCalledWith(CONTEXT.supabase, STAFF_ID, ["admin", "administrativo"]);
    expect(state.enforceRateLimit).toHaveBeenCalledWith(admin, "invite-customer", STAFF_ID);
    expect(calls.createUser).toHaveBeenCalledWith({
      email: "Cliente@Example.com",
      password: "TempPass#123456789012345",
      email_confirm: true,
      user_metadata: { full_name: "Cliente Demo" },
      app_metadata: { organization_id: ORG_ID },
    });
    expect(calls.insertPortalAccount).toHaveBeenCalledWith({
      auth_user_id: NEW_USER_ID,
      organization_id: ORG_ID,
      customer_id: CUSTOMER_ID,
      email: "cliente@example.com",
      status: "active",
    });
    expect(res).toEqual({ success: true, user_id: NEW_USER_ID, portal_link: "https://portal.test/auth?token=1" });
  });

  it("returns 409 when customer has no active relation or already has scoped portal access", async () => {
    const inactive = createAdminStub({ relation: { data: { customer_id: CUSTOMER_ID, status: "inactive" }, error: null } });
    state.requireRole.mockResolvedValue({ admin: inactive.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 409, message: "Customer is archived or not found",
    });

    const alreadyScoped = createAdminStub({ scopedAccounts: { data: [{ id: "acc-1", status: "suspended" }], error: null } });
    state.requireRole.mockResolvedValue({ admin: alreadyScoped.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 409, message: "Customer already has portal access",
    });
  });

  it("blocks legacy customers.user_id belonging to same org, but allows shared customer from another org", async () => {
    const legacyCustomer = { id: CUSTOMER_ID, user_id: LEGACY_USER_ID, name: "Legacy", deleted_at: null };
    const sameOrg = createAdminStub({
      customer: { data: legacyCustomer, error: null },
      legacyAccounts: { data: [], error: null },
      legacyMemberships: { data: [{ organization_id: ORG_ID }], error: null },
    });
    state.requireRole.mockResolvedValue({ admin: sameOrg.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cli@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 409, message: "Customer already has portal access",
    });

    const otherOrg = createAdminStub({
      customer: { data: legacyCustomer, error: null },
      legacyAccounts: { data: [], error: null },
      legacyMemberships: { data: [{ organization_id: OTHER_ORG_ID }], error: null },
      updateLegacyCustomer: { data: [], error: null },
    });
    state.requireRole.mockResolvedValue({ admin: otherOrg.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "shared@example.com" }, context: CONTEXT })).resolves.toMatchObject({
      success: true, user_id: NEW_USER_ID,
    });
  });

  it("maps createUser errors to 409 on duplicate email and 400 on generic error", async () => {
    const dup = createAdminStub({ createUser: { data: { user: null }, error: { message: "User already registered" } } });
    state.requireRole.mockResolvedValue({ admin: dup.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "dup@example.com" }, context: CONTEXT })).rejects.toMatchObject({ status: 409 });

    const generic = createAdminStub({ createUser: { data: { user: null }, error: { message: "Invalid email domain" } } });
    state.requireRole.mockResolvedValue({ admin: generic.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "bad@example.com" }, context: CONTEXT })).rejects.toMatchObject({ status: 400 });
  });

  it("rolls back auth user and link tables on partial linkPortalAccess failure", async () => {
    const failedAccount = createAdminStub({ insertPortalAccount: { error: { message: "db failure" } } });
    state.requireRole.mockResolvedValue({ admin: failedAccount.admin });

    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "fail@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 500, message: "Internal server error",
    });
    expect(failedAccount.calls.deleteUser).toHaveBeenCalledWith(NEW_USER_ID);
    expect(failedAccount.calls.cleanupDeletes).toEqual(["user_roles", "profiles", "customer_portal_accounts", "organization_memberships"]);
    expect(failedAccount.calls.cleanupLegacyReset).not.toHaveBeenCalled();
  });

  it("returns success without portal_link and captures error when generateLink fails", async () => {
    const linkErr = { code: "rate_limit", status: 429 };
    const noLink = createAdminStub({ generateLink: { data: null, error: linkErr } });
    state.requireRole.mockResolvedValue({ admin: noLink.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "nolink@example.com" }, context: CONTEXT })).resolves.toEqual({
      success: true, user_id: NEW_USER_ID,
    });
    expect(state.captureServerError).toHaveBeenCalledWith(linkErr, { source: "invite-customer.generateLink" });
  });

  it("preserves 500 and captures createUser server errors instead of downgrading to 400", async () => {
    const authErr = { message: "Database error creating user", status: 500 };
    const serverFail = createAdminStub({ createUser: { data: { user: null }, error: authErr } });
    state.requireRole.mockResolvedValue({ admin: serverFail.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "err@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 500,
      cause: authErr,
    });
    expect(state.captureServerError).toHaveBeenCalledWith(authErr, {
      source: "invite-customer.createUser",
      status: 500,
    });
  });

  it("captures cleanup deleteUser failure during linkPortalAccess rollback", async () => {
    const delErr = { message: "delete failed" };
    const failedAccount = createAdminStub({ insertPortalAccount: { error: { message: "db failure" } } });
    failedAccount.calls.deleteUser.mockResolvedValueOnce({ error: delErr });
    state.requireRole.mockResolvedValue({ admin: failedAccount.admin });
    await expect(invite({ data: { customer_id: CUSTOMER_ID, email: "cleanup@example.com" }, context: CONTEXT })).rejects.toMatchObject({
      status: 500,
      cause: { message: "db failure" },
    });
    expect(state.captureServerError).toHaveBeenCalledWith(delErr, { source: "invite-customer.cleanup.deleteUser" });
  });
});
