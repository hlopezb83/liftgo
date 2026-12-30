import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleCancelCfdi } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleCancelCfdi(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("cancel-cfdi", handle));
