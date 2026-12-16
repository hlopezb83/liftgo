import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleValidateReceptor } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleValidateReceptor(req, {
    ...createEdgeClientDeps(req),
    fetchImpl: fetch,
  });
}

Deno.serve(wrapEdgeFunction("validate-receptor-tax-info", handle));
