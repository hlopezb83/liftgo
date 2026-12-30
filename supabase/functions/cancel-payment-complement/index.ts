import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleCancelPaymentComplement } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleCancelPaymentComplement(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("cancel-payment-complement", handle));
