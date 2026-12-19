import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  resolveOrganizationContext: vi.fn(),
  captureServerError: vi.fn(),
  setVerifiedServerIdentity: vi.fn(),
  serverSentryLoaded: false,
  resolveOrgLoaded: false,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      handler: (h: unknown) => h,
    };
    return builder;
  },
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));

vi.mock("@/lib/observability/serverSentry.server", () => {
  state.serverSentryLoaded = true;
  return {
    captureServerError: state.captureServerError,
    setVerifiedServerIdentity: state.setVerifiedServerIdentity,
  };
});

vi.mock("@/lib/organization/resolveOrganizationContext", () => {
  state.resolveOrgLoaded = true;
  class OrganizationContextError extends Error {
    readonly code: string;
    constructor(code: string, message: string) {
      super(message);
      this.name = "OrganizationContextError";
      this.code = code;
    }
  }
  return {
    OrganizationContextError,
    resolveOrganizationContext: state.resolveOrganizationContext,
  };
});

import { getOrganizationContext } from "../organizationContext.functions";

type Handler = (input: {
  context: { userId: string; supabase: object };
}) => Promise<{ context: unknown; errorCode: string | null }>;

const handler = getOrganizationContext as unknown as Handler;
const CONTEXT = { userId: "user-1", supabase: { tag: "supabase-client" } };

describe("organizationContext.functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("contains no top-level value imports of .server modules or resolveOrganizationContext", () => {
    const filePath = path.resolve(
      process.cwd(),
      "src/lib/organization/organizationContext.functions.ts",
    );
    const source = fs.readFileSync(filePath, "utf8");
    const ast = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true);

    const staticValueSpecifiers: string[] = [];
    for (const stmt of ast.statements) {
      if (ts.isImportDeclaration(stmt) && !stmt.importClause?.isTypeOnly) {
        if (ts.isStringLiteral(stmt.moduleSpecifier)) {
          staticValueSpecifiers.push(stmt.moduleSpecifier.text);
        }
      }
    }

    expect(
      staticValueSpecifiers.filter(
        (spec) =>
          spec.includes(".server") ||
          spec.includes("resolveOrganizationContext"),
      ),
    ).toEqual([]);
  });

  it("does not eagerly load server modules at module import time", () => {
    expect(state.serverSentryLoaded).toBe(false);
    expect(state.resolveOrgLoaded).toBe(false);
  });

  it("resolves organization context dynamically inside handler", async () => {
    const resolved = {
      status: "ready",
      organizationId: "org-1",
      memberType: "internal",
      customerId: null,
    };
    state.resolveOrganizationContext.mockResolvedValueOnce(resolved);

    const payload = await handler({ context: CONTEXT });

    expect(state.resolveOrganizationContext).toHaveBeenCalledWith(
      CONTEXT.supabase,
      CONTEXT.userId,
    );
    expect(payload).toEqual({ context: resolved, errorCode: null });
    expect(state.setVerifiedServerIdentity).toHaveBeenCalledWith({
      userId: CONTEXT.userId,
      organizationId: "org-1",
      workspace: "organization",
    });
  });

  it("captures errors and returns OrganizationContextError code", async () => {
    const err = Object.assign(new Error("membership failed"), {
      name: "OrganizationContextError",
      code: "membership_read_error",
    });
    state.resolveOrganizationContext.mockRejectedValueOnce(err);

    const payload = await handler({ context: CONTEXT });

    expect(state.captureServerError).toHaveBeenCalledWith(err);
    expect(payload).toEqual({ context: null, errorCode: "membership_read_error" });
  });

  it("returns unexpected_error for unknown errors", async () => {
    const err = new Error("boom");
    state.resolveOrganizationContext.mockRejectedValueOnce(err);

    const payload = await handler({ context: CONTEXT });

    expect(state.captureServerError).toHaveBeenCalledWith(err);
    expect(payload).toEqual({ context: null, errorCode: "unexpected_error" });
  });
});
