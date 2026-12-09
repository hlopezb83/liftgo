import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireInternalOrganization: vi.fn(),
  enforceRateLimit: vi.fn(),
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
  return {
    HttpError,
    requireRole: state.requireRole,
    requireInternalOrganization: state.requireInternalOrganization,
    enforceRateLimit: state.enforceRateLimit,
  };
});

import { classifyFeedbackReportFn } from "../feedbackAi.functions";

type FnCaller = (input: {
  data: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const classify = classifyFeedbackReportFn as unknown as FnCaller;
const context = { userId: "11111111-1111-4111-8111-111111111111", supabase: {} };

describe("feedbackAi.functions runtime Zod validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    null,
    undefined,
    "str",
    {},
    { report_id: "not-a-uuid" },
    { report_id: "22222222-2222-4222-8222-222222222222", force: "yes" },
  ])("rejects malformed input (%j) with 400 before auth guard", async (payload) => {
    await expect(classify({ data: payload, context })).rejects.toMatchObject({
      status: 400,
      message: "Invalid body",
    });
    expect(state.requireRole).not.toHaveBeenCalled();
  });
});
