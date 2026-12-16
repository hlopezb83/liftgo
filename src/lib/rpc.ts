import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { isTrackedDatabaseRead, observeDatabaseRead } from "@/lib/observability/databaseReadContext";

type RpcName = keyof Database["public"]["Functions"];
type PublicFunctions = Database["public"]["Functions"];

export type NullableRpcArgs<T> = { [K in keyof T]: T[K] | null | undefined };

export function typedRpc<Fn extends RpcName>(
  client: Pick<typeof supabase, "rpc">,
  fn: Fn,
  args: NullableRpcArgs<PublicFunctions[Fn]["Args"]>,
) {
  return client.rpc(fn, args as PublicFunctions[Fn]["Args"]);
}

/**
 * Typed wrapper around supabase.rpc that lets callers declare the expected
 * shape without sprinkling `as unknown as T` casts in every domain hook.
 *
 * The Supabase generated types model RPC return types loosely (often as
 * `Json`), so we deliberately accept a generic and perform a single,
 * documented narrowing inside this helper.
 */
export async function callRpc<TResult>(
  fn: RpcName,
  args?: Record<string, unknown>,
  options?: { signal?: AbortSignal },
): Promise<TResult> {
  const rpc = supabase.rpc.bind(supabase) as (
    name: RpcName,
    params: Record<string, unknown>,
  ) => ReturnType<typeof supabase.rpc>;
  const request = rpc(fn, args ?? {});
  const read = options?.signal ? request.abortSignal(options.signal) : request;
  const { data, error } = await (isTrackedDatabaseRead(fn) ? observeDatabaseRead(fn, read) : read);
  if (error) throw error;
  return data as TResult;
}
