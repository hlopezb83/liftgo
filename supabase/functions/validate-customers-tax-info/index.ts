import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleValidateCustomers } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleValidateCustomers(req, {
    ...createEdgeClientDeps(req),
    fetchImpl: fetch,
  });
}

Deno.serve(wrapEdgeFunction("validate-customers-tax-info", handle));
