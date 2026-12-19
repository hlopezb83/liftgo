import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { getAdminClient, getCallerClient } from "../_shared/supabaseClients.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { handleRefreshCancellation } from "./handler.ts";

const diagnostics = {
  identify: setVerifiedEdgeIdentity,
  capture: captureEdgeError,
};

function handle(req: Request): Promise<Response> {
  return handleRefreshCancellation(req, {
    createCallerClient: () => getCallerClient(req) as unknown as SupabaseLike,
    createServiceClient: () => getAdminClient() as unknown as SupabaseLike,
    env: (k) => Deno.env.get(k),
    diagnostics,
  });
}

Deno.serve(wrapEdgeFunction("refresh-cancellation-status", handle));
