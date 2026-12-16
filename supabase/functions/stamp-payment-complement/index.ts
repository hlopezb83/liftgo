import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleStampPaymentComplement } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleStampPaymentComplement(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("stamp-payment-complement", handle));
