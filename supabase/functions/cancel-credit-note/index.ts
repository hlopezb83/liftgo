import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleCancelCreditNote } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleCancelCreditNote(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("cancel-credit-note", handle));
