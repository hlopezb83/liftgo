import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requirePlatformOperator: vi.fn(),
  enforceRateLimit: vi.fn(),
  rpc: vi.fn(),
  parseOnboardingJob: vi.fn(),
  runPlatformOnboarding: vi.fn(),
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
    asUntypedRpc: () => ({ rpc: state.rpc }),
  };
});

vi.mock("../../server/platformOnboarding.server", () => ({
  parseOnboardingJob: state.parseOnboardingJob,
  runPlatformOnboarding: state.runPlatformOnboarding,
}));

import {
  listPendingOnboardingFn,
  resumePlatformOnboardingFn,
} from "../platformOnboarding.functions";

type Handler = (input: {
  data?: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const listPending = listPendingOnboardingFn as unknown as Handler;
const resumeOnboarding = resumePlatformOnboardingFn as unknown as Handler;

const ACTOR_ID = "91000000-0000-4000-8000-000000000001";
const REQUEST_ID = "91000000-0000-4000-8000-000000000002";
const ORG_ID = "91000000-0000-4000-8000-000000000003";
const ADMIN_USER_ID = "91000000-0000-4000-8000-000000000004";
const CONTEXT = { userId: ACTOR_ID, supabase: {} };
const ADMIN_STUB = { tag: "admin" };

const SAMPLE_JOB = {
  request_id: REQUEST_ID,
  organization_id: ORG_ID,
  admin_user_id: ADMIN_USER_ID,
  name: "Acme Renta",
  slug: "acme-renta",
  admin_email: "admin@acme.test",
  admin_full_name: "Admin Acme",
  stage: "auth_pending",
  created_at: "2026-10-01T00:00:00Z",
};

describe("platformOnboarding.functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.requirePlatformOperator.mockResolvedValue({
      admin: ADMIN_STUB,
      userId: ACTOR_ID,
    });
    state.enforceRateLimit.mockResolvedValue(undefined);
  });

  describe("listPendingOnboardingFn", () => {
    it("requires organizations.create, validates offset, and returns parsed page", async () => {
      state.rpc.mockResolvedValue({
        data: { jobs: [SAMPLE_JOB], total: 1 },
        error: null,
      });

      const res = await listPending({ data: { offset: 10 }, context: CONTEXT });

      expect(state.requirePlatformOperator).toHaveBeenCalledWith(
        CONTEXT.supabase,
        ACTOR_ID,
        "organizations.create",
      );
      expect(state.rpc).toHaveBeenCalledWith(
        "platform_list_pending_onboarding",
        { p_actor: ACTOR_ID, p_offset: 10 },
      );
      expect(res).toEqual({ jobs: [SAMPLE_JOB], total: 1 });
    });

    it("rejects invalid pagination before calling RPC", async () => {
      await expect(
        listPending({ data: { offset: -1 }, context: CONTEXT }),
      ).rejects.toMatchObject({ status: 400, message: "Paginación inválida" });
      expect(state.rpc).not.toHaveBeenCalled();
    });

    it("throws 503 when RPC payload fails schema validation", async () => {
      state.rpc.mockResolvedValue({
        data: { jobs: [{ bad: true }], total: "nope" },
        error: null,
      });

      await expect(
        listPending({ data: { offset: 0 }, context: CONTEXT }),
      ).rejects.toMatchObject({
        status: 503,
        message: "No se pudieron verificar las altas pendientes.",
      });
    });

    it("maps RPC errors via rpcError", async () => {
      state.rpc.mockResolvedValue({
        data: null,
        error: { code: "42501", message: "Forbidden" },
      });

      await expect(
        listPending({ data: { offset: 0 }, context: CONTEXT }),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe("resumePlatformOnboardingFn", () => {
    it("rejects invalid request_id before rate-limit or RPC", async () => {
      await expect(
        resumeOnboarding({ data: { request_id: "bad-id" }, context: CONTEXT }),
      ).rejects.toMatchObject({ status: 400, message: "Solicitud inválida" });

      expect(state.enforceRateLimit).not.toHaveBeenCalled();
      expect(state.rpc).not.toHaveBeenCalled();
    });

    it("enforces rate limit, loads onboarding job, and runs onboarding", async () => {
      const completion = {
        success: true,
        organization_id: ORG_ID,
        admin_user_id: ADMIN_USER_ID,
        admin_email: "admin@acme.test",
        recovery_link: "https://portal.test/recover",
        password_set_manually: false,
      };
      state.rpc.mockResolvedValue({ data: SAMPLE_JOB, error: null });
      state.parseOnboardingJob.mockReturnValue(SAMPLE_JOB);
      state.runPlatformOnboarding.mockResolvedValue(completion);

      const res = await resumeOnboarding({
        data: { request_id: REQUEST_ID },
        context: CONTEXT,
      });

      expect(state.enforceRateLimit).toHaveBeenCalledWith(
        ADMIN_STUB,
        "platform-create-organization",
        ACTOR_ID,
        5,
        300,
      );
      expect(state.rpc).toHaveBeenCalledWith("platform_get_onboarding", {
        p_actor: ACTOR_ID,
        p_request_id: REQUEST_ID,
      });
      expect(state.parseOnboardingJob).toHaveBeenCalledWith(SAMPLE_JOB);
      expect(state.runPlatformOnboarding).toHaveBeenCalledWith(
        ADMIN_STUB,
        ACTOR_ID,
        SAMPLE_JOB,
      );
      expect(res).toEqual(completion);
    });

    it("maps missing onboarding job (P0002) to 404", async () => {
      state.rpc.mockResolvedValue({
        data: null,
        error: { code: "P0002", message: "Solicitud no encontrada" },
      });

      await expect(
        resumeOnboarding({ data: { request_id: REQUEST_ID }, context: CONTEXT }),
      ).rejects.toMatchObject({ status: 404 });
      expect(state.runPlatformOnboarding).not.toHaveBeenCalled();
    });
  });
});
