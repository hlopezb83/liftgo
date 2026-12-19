import { authenticateWithDeps } from "../_shared/authWithDeps.ts";
import type { SupabaseLike } from "../_shared/types.ts";

export interface StampPaymentComplementDeps {
  createCallerClient: (authHeader: string) => SupabaseLike;
  createServiceClient: () => SupabaseLike;
  env: (k: string) => string | undefined;
}

/**
 * Delega en `authenticateWithDeps` (JWT + `profiles.is_active === true` fail-closed
 * + lookup de rol en `user_roles`). Sin bypass de service_role.
 */
export async function requireRoleDI(
  req: Request,
  deps: StampPaymentComplementDeps,
  roles: string[],
): Promise<
  | { ok: true; userId: string; role?: string; supabase: SupabaseLike }
  | { ok: false; status: number; message: string }
> {
  const auth = await authenticateWithDeps({
    req,
    createCallerClient: deps.createCallerClient,
    createServiceClient: deps.createServiceClient,
    allowedRoles: roles,
    allowServiceRole: false,
    logTag: "[stamp-payment-complement]",
  });
  if (!auth.ok) return auth;
  return {
    ok: true,
    userId: auth.userId,
    role: auth.role ?? undefined,
    supabase: auth.supabase,
  };
}
