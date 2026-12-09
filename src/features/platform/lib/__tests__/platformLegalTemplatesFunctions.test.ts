import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  requirePlatformOperator: vi.fn(),
  enforceRateLimit: vi.fn(),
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
  const { isUUID } = await import("@/lib/server/guards/validation");
  return {
    HttpError,
    isUUID,
    requirePlatformOperator: state.requirePlatformOperator,
    enforceRateLimit: state.enforceRateLimit,
    asUntypedRpc: () => ({ rpc: state.rpc }),
  };
});

import {
  assignPlatformLegalTemplateVersionFn,
  getPlatformLegalTemplateFn,
  listPlatformLegalTemplateAssignmentsFn,
  listPlatformLegalTemplateVersionsFn,
  publishPlatformLegalTemplateVersionFn,
} from "../platformLegalTemplates.functions";

type FnCaller = (input: {
  data: unknown;
  context: { userId: string; supabase: object };
}) => Promise<unknown>;

const getTemplate = getPlatformLegalTemplateFn as unknown as FnCaller;
const listVersions = listPlatformLegalTemplateVersionsFn as unknown as FnCaller;
const listAssignments = listPlatformLegalTemplateAssignmentsFn as unknown as FnCaller;
const publishVersion = publishPlatformLegalTemplateVersionFn as unknown as FnCaller;
const assignVersion = assignPlatformLegalTemplateVersionFn as unknown as FnCaller;

const VALID_ID = "10100000-0000-4000-8000-000000000011";
const context = { userId: "verified-user", supabase: {} };

describe("platformLegalTemplates.functions runtime Zod validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([getTemplate, listVersions, listAssignments])(
    "rejects null/malformed ID payload cleanly before guard",
    async (fn) => {
      for (const payload of [null, undefined, "bad", {}, { id: "bad", definition_id: "bad" }]) {
        await expect(fn({ data: payload, context })).rejects.toMatchObject({ status: 400 });
      }
      expect(state.requirePlatformOperator).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    undefined,
    {},
    {
      definition_id: "bad-id",
      content: {},
      change_summary: "Cambio",
      assign_all_active: false,
    },
    {
      definition_id: VALID_ID,
      content: null,
      change_summary: "Cambio",
      assign_all_active: false,
    },
    {
      definition_id: VALID_ID,
      content: [],
      change_summary: "Cambio",
      assign_all_active: false,
    },
    {
      definition_id: VALID_ID,
      content: {},
      change_summary: "   ",
      assign_all_active: false,
    },
    {
      definition_id: VALID_ID,
      content: {},
      change_summary: "Cambio",
      assign_all_active: "false",
    },
  ])("publishPlatformLegalTemplateVersionFn rejects %j with 400 before guard", async (payload) => {
    await expect(publishVersion({ data: payload, context })).rejects.toMatchObject({
      status: 400,
    });
    expect(state.requirePlatformOperator).not.toHaveBeenCalled();
  });

  it.each([
    null,
    undefined,
    {},
    { organization_id: "bad", definition_id: VALID_ID, version_id: VALID_ID },
    { organization_id: VALID_ID, definition_id: "bad", version_id: VALID_ID },
    { organization_id: VALID_ID, definition_id: VALID_ID, version_id: "bad" },
  ])("assignPlatformLegalTemplateVersionFn rejects %j with 400 before guard", async (payload) => {
    await expect(assignVersion({ data: payload, context })).rejects.toMatchObject({
      status: 400,
    });
    expect(state.requirePlatformOperator).not.toHaveBeenCalled();
  });
});
