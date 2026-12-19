import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  resolveOrganizationContext: vi.fn(),
  resolveIssuerBranding: vi.fn(),
  captureServerError: vi.fn(),
  setVerifiedServerIdentity: vi.fn(),
  serverSentryLoaded: false,
  resolveBrandingLoaded: false,
  resolveOrgLoaded: false,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      validator: () => builder,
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

vi.mock("@/lib/branding/resolveIssuerBranding", () => {
  state.resolveBrandingLoaded = true;
  class IssuerBrandingError extends Error {
    readonly code: string;
    constructor(code: string, message: string) {
      super(message);
      this.name = "IssuerBrandingError";
      this.code = code;
    }
  }
  return {
    IssuerBrandingError,
    resolveIssuerBranding: state.resolveIssuerBranding,
  };
});

import { getIssuerBranding } from "../issuerBranding.functions";

type Handler = (input: {
  data?: { documentType?: string; documentId?: string };
  context: { userId: string; supabase: object };
}) => Promise<{ result: unknown; errorCode: string | null }>;

const handler = getIssuerBranding as unknown as Handler;
const CONTEXT = { userId: "user-1", supabase: { tag: "supabase-client" } };
const DOC_ID = "11111111-1111-4111-8111-111111111111";

describe("issuerBranding.functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("contains no top-level value imports of .server modules or server resolvers", () => {
    const filePath = path.resolve(
      process.cwd(),
      "src/lib/branding/issuerBranding.functions.ts",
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
          spec.includes("resolveIssuerBranding") ||
          spec.includes("resolveOrganizationContext"),
      ),
    ).toEqual([]);
  });

  it("does not eagerly load server modules at module import time", () => {
    expect(state.serverSentryLoaded).toBe(false);
    expect(state.resolveOrgLoaded).toBe(false);
    expect(state.resolveBrandingLoaded).toBe(false);
  });

  it("resolves organization context and issuer branding dynamically inside handler", async () => {
    const orgContext = {
      status: "ready",
      organizationId: "org-1",
      memberType: "internal",
      customerId: null,
    };
    const brandingResult = {
      status: "ready",
      branding: {
        organizationId: "org-1",
        razon_social: "LiftGo",
        rfc: "LGO010101AAA",
        regimen_fiscal: "601",
        lugar_expedicion: "64000",
        facturapi_mode: "live",
      },
    };
    state.resolveOrganizationContext.mockResolvedValueOnce(orgContext);
    state.resolveIssuerBranding.mockResolvedValueOnce(brandingResult);

    const payload = await handler({
      data: { documentType: "invoice", documentId: DOC_ID },
      context: CONTEXT,
    });

    expect(state.resolveOrganizationContext).toHaveBeenCalledWith(
      CONTEXT.supabase,
      CONTEXT.userId,
    );
    expect(state.resolveIssuerBranding).toHaveBeenCalledWith(
      CONTEXT.supabase,
      orgContext,
      { type: "invoice", id: DOC_ID },
    );
    expect(payload).toEqual({ result: brandingResult, errorCode: null });
    expect(state.setVerifiedServerIdentity).toHaveBeenCalledWith({
      userId: CONTEXT.userId,
      organizationId: "org-1",
      workspace: "organization",
    });
  });

  it("captures errors and returns IssuerBrandingError and OrganizationContextError codes", async () => {
    const brandingErr = Object.assign(new Error("read failed"), {
      name: "IssuerBrandingError",
      code: "settings_read_error",
    });
    state.resolveOrganizationContext.mockResolvedValueOnce({ status: "ready" });
    state.resolveIssuerBranding.mockRejectedValueOnce(brandingErr);

    const res1 = await handler({ context: CONTEXT });
    expect(state.captureServerError).toHaveBeenCalledWith(brandingErr);
    expect(res1).toEqual({ result: null, errorCode: "settings_read_error" });

    const orgErr = Object.assign(new Error("membership failed"), {
      name: "OrganizationContextError",
      code: "membership_read_error",
    });
    state.resolveOrganizationContext.mockRejectedValueOnce(orgErr);

    const res2 = await handler({ context: CONTEXT });
    expect(state.captureServerError).toHaveBeenCalledWith(orgErr);
    expect(res2).toEqual({ result: null, errorCode: "membership_read_error" });
  });

  it("returns unexpected_error for unknown errors", async () => {
    const err = new Error("boom");
    state.resolveOrganizationContext.mockRejectedValueOnce(err);

    const res = await handler({ context: CONTEXT });
    expect(state.captureServerError).toHaveBeenCalledWith(err);
    expect(res).toEqual({ result: null, errorCode: "unexpected_error" });
  });
});
