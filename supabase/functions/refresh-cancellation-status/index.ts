import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleRefreshCancellation } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleRefreshCancellation(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("refresh-cancellation-status", handle));
