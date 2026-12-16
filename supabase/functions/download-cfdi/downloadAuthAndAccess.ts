import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import { jsonError } from "../_shared/http.ts";
import {
  assertDocumentOrganization,
  resolveDocumentOrganization,
  resolvePortalAccess,
} from "../_shared/orgContext.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export interface DownloadSupabaseLike extends Omit<SupabaseLike, "storage"> {
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        body: Blob | Uint8Array,
        opts?: {
          contentType?: string;
          upsert?: boolean;
          cacheControl?: string;
        },
      ): PromiseLike<{ error: unknown }>;
      download(
        path: string,
      ): PromiseLike<{ data: Blob | null; error: unknown }>;
    };
  };
}

export interface DownloadCfdiDeps {
  createCallerClient: () => SupabaseLike;
  createServiceClient: () => DownloadSupabaseLike;
  fetchImpl: typeof fetch;
  env: (key: string) => string | undefined;
}

export interface PortalAccess {
  organizationId: string;
  customerId: string;
}

export type DlFormat = "xml" | "pdf" | "acuse_xml" | "acuse_pdf";
export type BaseFormat = "xml" | "pdf";

const ALLOWED_ROLES = [
  "admin",
  "administrativo",
  "ventas",
  "auditor",
  "customer",
];

export async function authenticateDownload(
  req: Request,
  deps: DownloadCfdiDeps,
): Promise<
  | { ok: true; userId: string; role: string; supabase: DownloadSupabaseLike }
  | { ok: false; response: Response }
> {
  const auth = await authenticateWithDeps({
    req,
    createCallerClient: () => deps.createCallerClient(),
    createServiceClient: deps.createServiceClient,
    allowedRoles: ALLOWED_ROLES,
    allowServiceRole: false,
    logTag: "[download-cfdi]",
  });
  if (!auth.ok) {
    return { ok: false, response: jsonError(req, auth.status, auth.message) };
  }
  return {
    ok: true,
    userId: auth.userId,
    role: auth.role ?? "",
    supabase: auth.supabase as DownloadSupabaseLike,
  };
}

export async function resolvePortalForRole(
  req: Request,
  supabase: DownloadSupabaseLike,
  role: string,
  userId: string,
): Promise<
  { ok: true; portal: PortalAccess | null } | { ok: false; response: Response }
> {
  if (role !== "customer") return { ok: true, portal: null };
  const access = await resolvePortalAccess(supabase, userId);
  if (!access.ok) {
    return {
      ok: false,
      response: jsonError(req, access.status, access.message),
    };
  }
  return {
    ok: true,
    portal: {
      organizationId: access.organizationId,
      customerId: access.customerId,
    },
  };
}

export function requireCustomerOwnership(
  req: Request,
  portal: PortalAccess | null,
  customerId: unknown,
): Response | null {
  if (!portal) return null;
  if (!customerId || portal.customerId !== customerId) {
    return jsonError(req, 403, "Forbidden: not the owner of this document");
  }
  return null;
}

export async function checkDocumentOrganization(
  req: Request,
  supabase: DownloadSupabaseLike,
  userId: string,
  documentOrganizationId: unknown,
  portal: PortalAccess | null,
): Promise<
  { ok: true; organizationId: string } | { ok: false; response: Response }
> {
  const docOrg = documentOrganizationId as string | null | undefined;
  const orgCheck = portal
    ? assertDocumentOrganization({
      callerOrganizationId: portal.organizationId,
      documentOrganizationId: docOrg,
    })
    : await resolveDocumentOrganization({
      admin: supabase,
      userId,
      isServiceRole: false,
      documentOrganizationId: docOrg,
    });
  if (!orgCheck.ok) {
    return {
      ok: false,
      response: jsonError(req, orgCheck.status, orgCheck.message),
    };
  }
  return { ok: true, organizationId: orgCheck.organizationId };
}
