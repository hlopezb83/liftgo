import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { isTrackedDatabaseRead, observeDatabaseRead } from "@/lib/observability/databaseReadContext";

type RpcName = keyof Database["public"]["Functions"];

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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args?: Record<string, any>,
  options?: { signal?: AbortSignal },
): Promise<TResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const request = (supabase.rpc.bind(supabase) as any)(fn, args ?? {});
  const read = options?.signal ? request.abortSignal(options.signal) : request;
  const { data, error } = await (isTrackedDatabaseRead(fn) ? observeDatabaseRead(fn, read) : read);
  if (error) throw error;
  return data as TResult;
}
