/**
 * Server function que expone el contexto de organización del usuario firmado.
 * La identidad sale del token verificado (`requireSupabaseAuth`); el navegador
 * no puede proponer una organización.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrganizationContextResult } from "@/lib/organization/resolveOrganizationContext";

export interface OrganizationContextPayload {
  context: OrganizationContextResult | null;
  /** Código de error de verificación; el cliente lo trata como estado de error. */
  errorCode: string | null;
}

function readOrganizationContextErrorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const candidate = error as { name?: unknown; code?: unknown };
    if (
      candidate.name === "OrganizationContextError" &&
      typeof candidate.code === "string" &&
      candidate.code
    ) {
      return candidate.code;
    }
  }
  return "unexpected_error";
}

export const getOrganizationContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OrganizationContextPayload> => {
    try {
      const [{ resolveOrganizationContext }, { setVerifiedServerIdentity }] =
        await Promise.all([
          import("@/lib/organization/resolveOrganizationContext"),
          import("@/lib/observability/serverSentry.server"),
        ]);
      setVerifiedServerIdentity({
        userId: context.userId,
        workspace: "organization",
      });
      const result = await resolveOrganizationContext(
        context.supabase as unknown as Parameters<typeof resolveOrganizationContext>[0],
        context.userId,
      );
      if (result.status === "ready") {
        setVerifiedServerIdentity({
          userId: context.userId,
          organizationId: result.organizationId,
          workspace: "organization",
        });
      }
      return { context: result, errorCode: null };
    } catch (error) {
      const { captureServerError } = await import(
        "@/lib/observability/serverSentry.server"
      );
      captureServerError(error);
      const code = readOrganizationContextErrorCode(error);
      console.error("[organization-context]", code);
      return { context: null, errorCode: code };
    }
  });
