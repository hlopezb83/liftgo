// Helper de autenticación reutilizable para handlers con dependency-injection
// (stamp-cfdi, stamp-credit-note, cancel-cfdi, cancel-payment-complement,
// refresh-cancellation-status, validate-receptor-tax-info, y _shared/auth.ts).
// Centraliza JWT (getClaims), guard fail-closed de profiles.is_active y lookup
// de roles en user_roles, con bypass opcional para service_role JWT.
import type { SupabaseLike } from "./types.ts";
import type { VerifiedEdgeIdentity } from "./edgeDiagnostics.ts";

interface CallerClaims {
  claims?: Record<string, unknown> | null;
}

interface CallerAuth {
  getClaims(
    token?: string,
  ): PromiseLike<{ data: CallerClaims | null; error: unknown }>;
}

export type CallerLike = {
  auth: CallerAuth;
};

interface AuthWithDepsOk {
  ok: true;
  userId: string;
  email: string | null;
  role: string | null;
  isServiceRole: boolean;
  supabase: SupabaseLike;
}

interface AuthWithDepsFail {
  ok: false;
  status: number;
  message: string;
}

export type AuthWithDepsResult = AuthWithDepsOk | AuthWithDepsFail;

export interface AuthWithDepsInput {
  req: Request;
  createCallerClient: (authHeader: string) => CallerLike;
  createServiceClient: () => SupabaseLike;
  /** Roles permitidos; `null` omite el lookup de rol (equivalente a requireAuth). */
  allowedRoles: readonly string[] | null;
  /** Si es `false`, service_role también debe tener perfil activo y rol. Default `true`. */
  allowServiceRole?: boolean;
  /** Prefijo para logs (ej. "[stamp-cfdi]"). */
  logTag?: string;
  /** Sólo después de comprobar claims/perfil/rol; no cambia la autorización. */
  onAuthenticated?: (identity: VerifiedEdgeIdentity) => void;
}

async function verifyActiveProfile(
  supabase: SupabaseLike,
  userId: string,
  logTag?: string,
): Promise<AuthWithDepsFail | null> {
  // M-1: un JWT emitido sigue siendo válido ~1h aunque el usuario haya sido
  // desactivado (getClaims no consulta la DB). Verificar is_active en cada
  // llamada cierra la ventana de acceso de usuarios dados de baja (fail-closed).
  const profileRes = await supabase.from("profiles").select("is_active").eq(
    "user_id",
    userId,
  ).maybeSingle();
  if ((profileRes as { error: unknown }).error) {
    if (logTag) console.error(`${logTag} profile lookup failed`, { userId });
    return {
      ok: false,
      status: 503,
      message:
        "Servicio de verificación de cuenta no disponible. Reintenta en unos segundos.",
    };
  }
  const profile = (profileRes as { data: unknown }).data as
    | { is_active: boolean | null }
    | null;
  if (!profile || profile.is_active !== true) {
    if (logTag) console.error(`${logTag} inactive account`, { userId });
    return { ok: false, status: 403, message: "Cuenta desactivada" };
  }
  return null;
}

async function verifyAllowedRole(
  supabase: SupabaseLike,
  userId: string,
  allowedRoles: readonly string[],
  logTag?: string,
): Promise<{ ok: true; role: string } | AuthWithDepsFail> {
  const rolesRes = await supabase.from("user_roles").select("role").eq(
    "user_id",
    userId,
  );
  if ((rolesRes as { error: unknown }).error) {
    if (logTag) console.error(`${logTag} roles lookup failed`, { userId });
    return { ok: false, status: 500, message: "Authorization check failed" };
  }
  const rawRoles = (rolesRes as { data: unknown }).data;
  const roles = Array.isArray(rawRoles)
    ? (rawRoles as Array<{ role: string }>)
    : rawRoles && typeof rawRoles === "object"
    ? [rawRoles as { role: string }]
    : [];
  const allowed = roles.find((r) => allowedRoles.includes(r.role));
  if (!allowed) {
    if (logTag) console.error(`${logTag} forbidden`, { userId });
    return { ok: false, status: 403, message: "Forbidden" };
  }
  return { ok: true, role: allowed.role };
}

async function readCallerClaims(
  req: Request,
  createCallerClient: (authHeader: string) => CallerLike,
  allowServiceRole: boolean,
  logTag?: string,
): Promise<
  | { ok: true; userId: string; email: string | null; isServiceRole: boolean }
  | AuthWithDepsFail
> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, status: 401, message: "Unauthorized" };
  }
  const token = authHeader.replace("Bearer ", "");
  const callerClient = createCallerClient(authHeader);
  const { data: claimsData, error: claimsErr } = await callerClient.auth
    .getClaims(token);
  if (claimsErr || !claimsData?.claims) {
    if (logTag) console.error(`${logTag} getClaims failed`);
    return { ok: false, status: 401, message: "Unauthorized" };
  }
  const claims = claimsData.claims as Record<string, unknown>;
  const isServiceRole = allowServiceRole && claims.role === "service_role";
  const userId = (claims.sub as string | undefined) ?? "";
  if (!isServiceRole && !userId) {
    return { ok: false, status: 401, message: "Unauthorized" };
  }
  return {
    ok: true,
    userId,
    email: (claims.email as string | undefined) ?? null,
    isServiceRole,
  };
}

/**
 * Valida el JWT del caller (getClaims), su perfil activo y su rol en `user_roles`.
 * Devuelve `supabase` service-role client, `userId`, `email`, `role` y `isServiceRole`.
 */
export async function authenticateWithDeps(
  input: AuthWithDepsInput,
): Promise<AuthWithDepsResult> {
  const {
    req,
    createCallerClient,
    createServiceClient,
    allowedRoles,
    allowServiceRole = true,
    logTag,
  } = input;

  const claimsOutcome = await readCallerClaims(
    req,
    createCallerClient,
    allowServiceRole,
    logTag,
  );
  if (!claimsOutcome.ok) return claimsOutcome;
  const { userId, email, isServiceRole } = claimsOutcome;

  const supabase = createServiceClient();
  let verifiedRole: string | null = isServiceRole ? "service_role" : null;

  if (!isServiceRole) {
    const profileFailure = await verifyActiveProfile(supabase, userId, logTag);
    if (profileFailure) return profileFailure;

    if (allowedRoles !== null) {
      const roleOutcome = await verifyAllowedRole(
        supabase,
        userId,
        allowedRoles,
        logTag,
      );
      if (!roleOutcome.ok) return roleOutcome;
      verifiedRole = roleOutcome.role;
    }
  }

  try {
    input.onAuthenticated?.({
      userId: isServiceRole ? undefined : userId,
      role: verifiedRole ?? undefined,
    });
  } catch { /* El observador nunca concede ni deniega acceso. */ }
  return {
    ok: true,
    userId,
    email,
    role: verifiedRole,
    isServiceRole,
    supabase,
  };
}
