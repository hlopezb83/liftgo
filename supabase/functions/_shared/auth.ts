// Helpers compartidos de autenticación / autorización para Edge Functions admin.
// Delegan la validación de JWT, perfil activo y rol a `authenticateWithDeps`
// (`authWithDeps.ts`) para mantener una sola implementación fail-closed.
import { type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";
import { authenticateWithDeps } from "./authWithDeps.ts";
import { getCorsHeaders } from "./cors.ts";
import { jsonError } from "./http.ts";
import { getAdminClient, getCallerClient } from "./supabaseClients.ts";
import type { SupabaseLike } from "./types.ts";

type AuthSuccess = {
  ok: true;
  userId: string;
  email: string | null;
  role: string | null;
  adminClient: SupabaseClient;
};

type AuthFailure = {
  ok: false;
  response: Response;
};

export type AuthResult = AuthSuccess | AuthFailure;

async function authenticateRequest(
  req: Request,
  options: {
    allowedRoles: readonly string[] | null;
    allowServiceRole: boolean;
  },
): Promise<AuthResult> {
  let adminClient: SupabaseClient | null = null;
  const result = await authenticateWithDeps({
    req,
    createCallerClient: () => getCallerClient(req),
    createServiceClient: () => {
      adminClient ??= getAdminClient();
      return adminClient as unknown as SupabaseLike;
    },
    allowedRoles: options.allowedRoles,
    allowServiceRole: options.allowServiceRole,
    logTag: "[auth]",
  });

  if (!result.ok) {
    const message = result.status === 403 && result.message === "Forbidden"
      ? "Forbidden: insufficient role"
      : result.message;
    return { ok: false, response: jsonError(req, result.status, message) };
  }

  return {
    ok: true,
    userId: result.userId,
    email: result.email,
    role: result.role,
    adminClient: adminClient ?? getAdminClient(),
  };
}

/** Valida el JWT y exige que el caller tenga uno de los roles indicados. */
export function requireRole(
  req: Request,
  roles: string[],
): Promise<AuthResult> {
  return authenticateRequest(req, {
    allowedRoles: roles,
    allowServiceRole: false,
  });
}

/** Atajo: exige rol admin. */
export function requireAdmin(req: Request): Promise<AuthResult> {
  return requireRole(req, ["admin"]);
}

/**
 * EC-A1: igual que requireRole pero con bypass para el consumidor interno de
 * la cola de reintentos CFDI (mismo patrón que stamp-cfdi/handler.ts): un
 * service_role JWT del backend no necesita rol en user_roles. Cualquier otro
 * token sigue el flujo normal (JWT válido + rol requerido).
 */
export function requireServiceOrRole(
  req: Request,
  roles: string[],
): Promise<AuthResult> {
  return authenticateRequest(req, {
    allowedRoles: roles,
    allowServiceRole: true,
  });
}

/**
 * Aplica rate limiting (token bucket simple en DB) para una Edge Function admin.
 * Devuelve null si el caller está dentro del límite, o un Response 429 si lo excedió.
 */
export async function enforceRateLimit(
  req: Request,
  adminClient: Pick<SupabaseLike, "rpc">,
  bucket: string,
  identifier: string,
  maxRequests = 10,
  windowSeconds = 60,
): Promise<Response | null> {
  const res = await adminClient.rpc?.("check_and_record_rate_limit", {
    _bucket: bucket,
    _identifier: identifier,
    _max_requests: maxRequests,
    _window_seconds: windowSeconds,
  });
  const data = res?.data;
  const error = res?.error as { message?: string } | null | undefined;

  // SEC-M4: fail-closed. Si el RPC del rate limiter falla, rechazamos con 503
  // en vez de continuar sin límite.
  if (!res || error) {
    console.error(
      `[rateLimit:${bucket}] RPC error, fail-closed:`,
      error?.message ?? "rpc_unavailable",
    );
    return new Response(
      JSON.stringify({
        error:
          "Servicio de control de acceso no disponible. Reintenta en unos segundos.",
      }),
      {
        status: 503,
        headers: {
          ...getCorsHeaders(req),
          "Content-Type": "application/json",
          "Retry-After": "30",
        },
      },
    );
  }

  if (data === false) {
    return new Response(
      JSON.stringify({
        error:
          `Demasiadas peticiones. Espera unos segundos antes de reintentar (límite ${maxRequests}/${windowSeconds}s).`,
      }),
      {
        status: 429,
        headers: {
          ...getCorsHeaders(req),
          "Content-Type": "application/json",
          "Retry-After": String(windowSeconds),
        },
      },
    );
  }

  return null;
}
