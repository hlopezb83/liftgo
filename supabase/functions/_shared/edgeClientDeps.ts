import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  suppressEdgeStatusCapture,
  withVerifiedEdgeJob,
} from "./edgeSentry.ts";
import { getAdminClient, getCallerClient } from "./supabaseClients.ts";
import type { SupabaseLike } from "./types.ts";

const EDGE_DIAGNOSTICS = {
  identify: setVerifiedEdgeIdentity,
  capture: captureEdgeError,
  withJob: withVerifiedEdgeJob,
  suppressStatusCapture: suppressEdgeStatusCapture,
};

export function createEdgeClientDeps(req: Request) {
  return {
    createCallerClient: () => getCallerClient(req) as unknown as SupabaseLike,
    createServiceClient: () => getAdminClient() as unknown as SupabaseLike,
    env: (k: string) => Deno.env.get(k),
    diagnostics: EDGE_DIAGNOSTICS,
  };
}
