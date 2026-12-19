/**
 * Server function que expone el emisor (razón social, RFC, domicilio, logo)
 * de la organización verificada o del documento autorizado.
 *
 * La identidad y la organización salen del token verificado; el navegador
 * sólo puede proponer el documento, cuya pertenencia se comprueba aquí.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zodValidator } from "@/lib/server/zodValidator";
import {
  ISSUER_DOCUMENT_TABLES,
  type IssuerBrandingClient,
  type IssuerBrandingResult,
  type IssuerDocumentType,
} from "./issuerBranding.types";

export interface IssuerBrandingPayload {
  result: IssuerBrandingResult | null;
  /** Código de error de lectura; el cliente lo trata como estado de error. */
  errorCode: string | null;
}

const DOCUMENT_TYPES = Object.keys(ISSUER_DOCUMENT_TABLES) as [
  IssuerDocumentType,
  ...IssuerDocumentType[],
];

const inputSchema = z
  .object({
    documentType: z.enum(DOCUMENT_TYPES).optional(),
    documentId: z.uuid().optional(),
  })
  .optional();

function readIssuerBrandingErrorCode(error: unknown): string {
  if (error && typeof error === "object") {
    const candidate = error as { name?: unknown; code?: unknown };
    if (
      (candidate.name === "IssuerBrandingError" ||
        candidate.name === "OrganizationContextError") &&
      typeof candidate.code === "string" &&
      candidate.code
    ) {
      return candidate.code;
    }
  }
  return "unexpected_error";
}

export const getIssuerBranding = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(zodValidator(inputSchema))
  .handler(async ({ context, data }): Promise<IssuerBrandingPayload> => {
    const document = data?.documentType && data?.documentId
      ? { type: data.documentType, id: data.documentId }
      : null;

    try {
      const [
        { resolveOrganizationContext },
        { resolveIssuerBranding },
        { setVerifiedServerIdentity },
      ] = await Promise.all([
        import("@/lib/organization/resolveOrganizationContext"),
        import("@/lib/branding/resolveIssuerBranding"),
        import("@/lib/observability/serverSentry.server"),
      ]);
      setVerifiedServerIdentity({
        userId: context.userId,
        workspace: "organization",
      });
      const orgContext = await resolveOrganizationContext(
        context.supabase as unknown as Parameters<typeof resolveOrganizationContext>[0],
        context.userId,
      );
      if (orgContext.status === "ready") {
        setVerifiedServerIdentity({
          userId: context.userId,
          organizationId: orgContext.organizationId,
          workspace: "organization",
        });
      }
      const result = await resolveIssuerBranding(
        context.supabase as unknown as IssuerBrandingClient,
        orgContext,
        document,
      );
      return { result, errorCode: null };
    } catch (error) {
      const { captureServerError } = await import(
        "@/lib/observability/serverSentry.server"
      );
      captureServerError(error);
      const code = readIssuerBrandingErrorCode(error);
      console.error("[issuer-branding]", code);
      return { result: null, errorCode: code };
    }
  });
