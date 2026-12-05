import { describe, expect, it, vi } from "vitest";
import { assertValidInput, loadInvitableCustomer } from "../customerPortal.helpers";

class TestHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type Guards = typeof import("@/lib/server/adminGuards.server");
type Admin = Awaited<ReturnType<Guards["requireRole"]>>["admin"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const g = {
  HttpError: TestHttpError,
  isUUID: (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v),
  isEmail: (v: unknown): v is string => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
} as unknown as Guards;

const ORG_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_ORG = "10000000-0000-4000-8000-000000000002";
const CUSTOMER_ID = "20000000-0000-4000-8000-000000000001";
const LEGACY_USER_ID = "30000000-0000-4000-8000-000000000001";

async function expectHttp(fn: () => Promise<unknown>, status: number, text: string | RegExp) {
  try {
    await fn();
    expect.unreachable("Expected HttpError");
  } catch (err) {
    expect(err).toBeInstanceOf(TestHttpError);
    expect((err as TestHttpError).status).toBe(status);
    expect((err as TestHttpError).message).toMatch(text);
  }
}

interface MockOpts {
  relation?: { data: { customer_id: string; status: string } | null; error: { message: string } | null };
  customer?: { data: { id: string; user_id: string | null; name: string; deleted_at: null } | null; error: { message: string } | null };
  scopedAccounts?: Array<{ id: string; status: string }>;
  legacyAccounts?: Array<{ id: string }>;
  legacyMemberships?: Array<{ organization_id: string }>;
}

function makeAdmin(opts: MockOpts): Admin {
  return {
    from: (table: string) => {
      if (table === "organization_customers") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => opts.relation ?? { data: { customer_id: CUSTOMER_ID, status: "active" }, error: null },
              }),
            }),
          }),
        };
      }
      if (table === "customers") {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                single: async () => opts.customer ?? { data: { id: CUSTOMER_ID, user_id: null, name: "Cliente QA", deleted_at: null }, error: null },
              }),
            }),
          }),
        };
      }
      if (table === "customer_portal_accounts") {
        return {
          select: () => ({
            eq: (col: string) => {
              if (col === "auth_user_id") {
                return { limit: async () => ({ data: opts.legacyAccounts ?? [], error: null }) };
              }
              return {
                eq: () => ({
                  in: () => ({ limit: async () => ({ data: opts.scopedAccounts ?? [], error: null }) }),
                }),
              };
            },
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            limit: async () => ({ data: opts.legacyMemberships ?? [], error: null }),
          }),
        }),
      };
    },
  } as unknown as Admin;
}

describe("customerPortal.helpers", () => {
  it("validates customer_id and email", () => {
    expect(() => assertValidInput(g, "bad", "a@example.invalid")).toThrow(/valid UUID/);
    expect(() => assertValidInput(g, CUSTOMER_ID, "not-an-email")).toThrow(/valid email/);
    expect(() => assertValidInput(g, CUSTOMER_ID, "a@example.invalid")).not.toThrow();
  });

  it("handles relation errors, missing/inactive relations, and archived customers", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expectHttp(
      () => loadInvitableCustomer(g, makeAdmin({ relation: { data: null, error: { message: "db down" } } }), CUSTOMER_ID, ORG_ID),
      503,
      /No se pudo verificar/,
    );
    await expectHttp(
      () => loadInvitableCustomer(g, makeAdmin({ relation: { data: { customer_id: CUSTOMER_ID, status: "inactive" }, error: null } }), CUSTOMER_ID, ORG_ID),
      409,
      /archived or not found/,
    );
    await expectHttp(
      () => loadInvitableCustomer(g, makeAdmin({ customer: { data: null, error: { message: "not found" } } }), CUSTOMER_ID, ORG_ID),
      409,
      /archived or not found/,
    );
    errSpy.mockRestore();
  });

  it("rejects existing scoped or unmigrated legacy access and allows clean or cross-org legacy customers", async () => {
    await expectHttp(
      () => loadInvitableCustomer(g, makeAdmin({ scopedAccounts: [{ id: "acc-1", status: "active" }] }), CUSTOMER_ID, ORG_ID),
      409,
      /already has portal access/,
    );
    await expectHttp(
      () => loadInvitableCustomer(g, makeAdmin({
        customer: { data: { id: CUSTOMER_ID, user_id: LEGACY_USER_ID, name: "Legacy", deleted_at: null }, error: null },
        legacyMemberships: [{ organization_id: ORG_ID }],
      }), CUSTOMER_ID, ORG_ID),
      409,
      /already has portal access/,
    );

    const migrated = await loadInvitableCustomer(g, makeAdmin({
      customer: { data: { id: CUSTOMER_ID, user_id: LEGACY_USER_ID, name: "Migrado", deleted_at: null }, error: null },
      legacyAccounts: [{ id: "migrated-acc" }],
      legacyMemberships: [{ organization_id: ORG_ID }],
    }), CUSTOMER_ID, ORG_ID);
    expect(migrated.name).toBe("Migrado");

    const otherOrg = await loadInvitableCustomer(g, makeAdmin({
      customer: { data: { id: CUSTOMER_ID, user_id: LEGACY_USER_ID, name: "Otra Org", deleted_at: null }, error: null },
      legacyMemberships: [{ organization_id: OTHER_ORG }],
    }), CUSTOMER_ID, ORG_ID);
    expect(otherOrg.name).toBe("Otra Org");
  });
});
