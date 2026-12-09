import { z } from "zod";
import type { AdminClient } from "@/lib/server/guards/httpError";

/**
 * Contrato tipado local para los RPCs de bloqueo y cambio atómico de estado
 * de usuario (migración 0163). Conserva intacto `src/integrations/supabase/types.ts`.
 */
export interface AssertNotLastActiveAdminRpcArgs {
  _target_user_id: string;
  _organization_id: string | null;
}

export interface AssertAndToggleUserStatusRpcArgs {
  _target_user_id: string;
  _organization_id: string | null;
  _is_active: boolean;
  _expected_updated_at?: string | null;
}

const toggleUserStatusRpcResultSchema = z.object({
  status: z.enum(["updated", "superseded"]),
  previous_is_active: z.boolean(),
  is_active: z.boolean(),
  updated_at: z.string(),
});

export type ToggleUserStatusRpcResult = z.infer<typeof toggleUserStatusRpcResultSchema>;

type RpcError = { message: string; code?: string } | null;
type RpcResult = { data?: unknown; error: RpcError };
type UntypedAdminRpc = (
  fn: string,
  args: Record<string, unknown>,
) => PromiseLike<RpcResult>;

function invokeAdminRpc(
  admin: Pick<AdminClient, "rpc">,
  fn: string,
  args: Record<string, unknown>,
): PromiseLike<RpcResult> {
  const rpc = admin.rpc.bind(admin) as unknown as UntypedAdminRpc;
  return rpc(fn, args);
}

export async function callAssertNotLastActiveAdminRpc(
  admin: Pick<AdminClient, "rpc">,
  args: AssertNotLastActiveAdminRpcArgs,
): Promise<{ error: RpcError }> {
  const { error } = await invokeAdminRpc(admin, "assert_not_last_active_admin", {
    _target_user_id: args._target_user_id,
    _organization_id: args._organization_id,
  });
  return { error };
}

export async function callAssertAndToggleUserStatusRpc(
  admin: Pick<AdminClient, "rpc">,
  args: AssertAndToggleUserStatusRpcArgs,
): Promise<{ data: ToggleUserStatusRpcResult | null; error: RpcError }> {
  const { data, error } = await invokeAdminRpc(admin, "assert_and_toggle_user_status", {
    _target_user_id: args._target_user_id,
    _organization_id: args._organization_id,
    _is_active: args._is_active,
    _expected_updated_at: args._expected_updated_at ?? null,
  });
  if (error || data == null) {
    return { data: null, error };
  }
  const parsed = toggleUserStatusRpcResultSchema.safeParse(data);
  if (!parsed.success) {
    return {
      data: null,
      error: { message: "Respuesta inválida al actualizar el estado del usuario." },
    };
  }
  return { data: parsed.data, error: null };
}
