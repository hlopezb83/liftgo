import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleStampCfdi } from "./handler.ts";
import { createInvoiceGateway } from "./invoiceGateway.ts";

function handle(req: Request): Promise<Response> {
  return handleStampCfdi(req, {
    ...createEdgeClientDeps(req),
    createInvoiceGateway,
  });
}

Deno.serve(wrapEdgeFunction("stamp-cfdi", handle));
