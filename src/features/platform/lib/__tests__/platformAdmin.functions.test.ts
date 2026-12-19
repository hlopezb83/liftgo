import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requirePlatformOperator: vi.fn(),
  enforceRateLimit: vi.fn(),
  userRpc: vi.fn(),
  adminRpc: vi.fn(),
  parseOnboardingJob: vi.fn(),
  runPlatformOnboarding: vi.fn(),
  setVerifiedServerIdentity: vi.fn(),
}));

vi.mock("@/lib/observability/serverSentry.server", () => ({
  setVerifiedServerIdentity: state.setVerifiedServerIdentity,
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

vi.mock("@/lib/server/adminGuards.server", async () => {
  const { HttpError } = await import("@/lib/server/guards/httpError");
  return {
    HttpError,
    requirePlatformOperator: state.requirePlatformOperator,
    enforceRateLimit: state.enforceRateLimit,
    asUntypedRpc: (client: { kind?: string }) => ({
      rpc: client.kind === "user" ? state.userRpc : state.adminRpc,
    }),
  };
});

vi.mock("../../server/platformOnboarding.server", () => ({
  parseOnboardingJob: state.parseOnboardingJob,
  runPlatformOnboarding: state.runPlatformOnboarding,
}));

import {
  createOrganizationFn,
  getPlatformOperatorStatusFn,
  listOrganizationsFn,
  setOrganizationActiveFn,
} from "../platformAdmin.functions";

type Handler = (input: {
  data?: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const getStatus = getPlatformOperatorStatusFn as unknown as Handler;
const listOrgs = listOrganizationsFn as unknown as Handler;
const createOrg = createOrganizationFn as unknown as Handler;
const setOrgActive = setOrganizationActiveFn as unknown as Handler;

const ACTOR_ID = "92000000-0000-4000-8000-000000000001";
const REQUEST_ID = "92000000-0000-4000-8000-000000000002";
const ORG_ID = "92000000-0000-4000-8000-000000000003";
const CONTEXT = { userId: ACTOR_ID, supabase: { kind: "user" } };

function makeAdmin(settingsData: unknown[] = []) {
  const inFn = vi.fn().mockResolvedValue({ data: settingsData });
  const selectFn = vi.fn().mockReturnValue({ in: inFn });
  const fromFn = vi.fn().mockReturnValue({ select: selectFn });
  return { admin: { kind: "admin", from: fromFn }, fromFn, inFn };
}

describe("platformAdmin.functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.enforceRateLimit.mockResolvedValue(undefined);
  });

  describe("getPlatformOperatorStatusFn", () => {
    it("returns isOperator true/false from is_platform_operator RPC", async () => {
      state.userRpc.mockResolvedValueOnce({ data: true, error: null });
      expect(await getStatus({ context: CONTEXT })).toEqual({
        isOperator: true,
      });
      expect(state.setVerifiedServerIdentity).toHaveBeenCalledWith({
        userId: ACTOR_ID,
        workspace: "platform",
      });

      state.userRpc.mockResolvedValueOnce({ data: false, error: null });
      expect(await getStatus({ context: CONTEXT })).toEqual({
        isOperator: false,
      });
    });

    it("throws 503 when is_platform_operator RPC fails", async () => {
      state.userRpc.mockResolvedValue({
        data: null,
        error: { message: "db down" },
      });
      await expect(getStatus({ context: CONTEXT })).rejects.toMatchObject({
        status: 503,
      });
    });
  });

  describe("listOrganizationsFn", () => {
    it("lists organizations and merges trimmed razon_social from company_settings", async () => {
      const { admin, fromFn, inFn } = makeAdmin([
        { organization_id: ORG_ID, razon_social: "  LiftGo S.A.  " },
        { organization_id: "org-2", razon_social: "   " },
      ]);
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });
      state.adminRpc.mockResolvedValue({
        data: [
          {
            id: ORG_ID,
            name: "LiftGo",
            slug: "liftgo",
            is_active: true,
            created_at: "2026-10-01",
            internal_members: 3,
            portal_accounts: 2,
            customers: 10,
          },
          {
            id: "org-2",
            name: "Sin Razon",
            slug: "sin-razon",
            is_active: false,
            created_at: "2026-10-02",
          },
        ],
        error: null,
      });

      const rows = await listOrgs({ context: CONTEXT });

      expect(state.requirePlatformOperator).toHaveBeenCalledWith(
        CONTEXT.supabase,
        ACTOR_ID,
        "organizations.read",
      );
      expect(fromFn).toHaveBeenCalledWith("company_settings");
      expect(inFn).toHaveBeenCalledWith("organization_id", [ORG_ID, "org-2"]);
      expect(rows).toEqual([
        {
          id: ORG_ID,
          name: "LiftGo",
          slug: "liftgo",
          is_active: true,
          created_at: "2026-10-01",
          internal_members: 3,
          portal_accounts: 2,
          customers: 10,
          razon_social: "LiftGo S.A.",
        },
        {
          id: "org-2",
          name: "Sin Razon",
          slug: "sin-razon",
          is_active: false,
          created_at: "2026-10-02",
          internal_members: 0,
          portal_accounts: 0,
          customers: 0,
          razon_social: null,
        },
      ]);
    });

    it("skips company_settings query when organization list is empty", async () => {
      const { admin, fromFn } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });
      state.adminRpc.mockResolvedValue({ data: [], error: null });

      expect(await listOrgs({ context: CONTEXT })).toEqual([]);
      expect(fromFn).not.toHaveBeenCalled();
    });
  });

  describe("createOrganizationFn", () => {
    const validInput = {
      request_id: REQUEST_ID,
      name: "Nueva Empresa",
      slug: "nueva-empresa",
      admin_email: "Admin@Empresa.com",
      admin_full_name: "Ana Admin",
    };

    it("validates input, enforces rate limit, begins onboarding, and runs job", async () => {
      const { admin } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });
      const parsedJob = { request_id: REQUEST_ID, stage: "auth_pending" };
      const finalResult = {
        success: true,
        organization_id: ORG_ID,
        admin_user_id: "user-1",
        admin_email: "admin@empresa.com",
        recovery_link: null,
        password_set_manually: false,
      };
      state.adminRpc.mockResolvedValue({ data: parsedJob, error: null });
      state.parseOnboardingJob.mockReturnValue(parsedJob);
      state.runPlatformOnboarding.mockResolvedValue(finalResult);

      const res = await createOrg({ data: validInput, context: CONTEXT });

      expect(state.enforceRateLimit).toHaveBeenCalledWith(
        admin,
        "platform-create-organization",
        ACTOR_ID,
        5,
        300,
      );
      expect(state.adminRpc).toHaveBeenCalledWith("platform_begin_onboarding", {
        p_actor: ACTOR_ID,
        p_request_id: REQUEST_ID,
        p_name: "Nueva Empresa",
        p_slug: "nueva-empresa",
        p_admin_email: "admin@empresa.com",
        p_admin_full_name: "Ana Admin",
      });
      expect(res).toEqual(finalResult);
    });

    it("rejects invalid payload with 400 before rate-limit or RPC", async () => {
      const { admin } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });

      await expect(
        createOrg({ data: { ...validInput, slug: "BAD SLUG!" }, context: CONTEXT }),
      ).rejects.toMatchObject({
        status: 400,
        message: "Datos de incorporación inválidos",
      });
      expect(state.enforceRateLimit).not.toHaveBeenCalled();
      expect(state.adminRpc).not.toHaveBeenCalled();
    });

    it("maps unique violation (23505) from platform_begin_onboarding to 409", async () => {
      const { admin } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });
      state.adminRpc.mockResolvedValue({
        data: null,
        error: { code: "23505", message: "Ya existe una empresa con ese slug" },
      });

      await expect(
        createOrg({ data: validInput, context: CONTEXT }),
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  describe("setOrganizationActiveFn", () => {
    it("uses organizations.suspend for active=false and organizations.resume for active=true", async () => {
      const { admin } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });
      state.adminRpc.mockResolvedValue({ data: null, error: null });

      await expect(
        setOrgActive({
          data: {
            organization_id: ORG_ID,
            active: false,
            reason: "Suspensión por falta de pago",
          },
          context: CONTEXT,
        }),
      ).resolves.toEqual({ success: true });

      expect(state.requirePlatformOperator).toHaveBeenCalledWith(
        CONTEXT.supabase,
        ACTOR_ID,
        "organizations.suspend",
      );
      expect(state.adminRpc).toHaveBeenCalledWith(
        "platform_set_organization_active_with_reason",
        {
          p_actor: ACTOR_ID,
          p_organization_id: ORG_ID,
          p_active: false,
          p_reason: "Suspensión por falta de pago",
        },
      );

      await setOrgActive({
        data: {
          organization_id: ORG_ID,
          active: true,
          reason: "Reactivación confirmada",
        },
        context: CONTEXT,
      });
      expect(state.requirePlatformOperator).toHaveBeenLastCalledWith(
        CONTEXT.supabase,
        ACTOR_ID,
        "organizations.resume",
      );
    });

    it("rejects credential-like reasons or short reasons with 400", async () => {
      const { admin } = makeAdmin();
      state.requirePlatformOperator.mockResolvedValue({ admin, userId: ACTOR_ID });

      await expect(
        setOrgActive({
          data: {
            organization_id: ORG_ID,
            active: false,
            reason: `Token ${["sk", "live", "example12345"].join("_")}`,
          },
          context: CONTEXT,
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(state.adminRpc).not.toHaveBeenCalled();
    });
  });
});
