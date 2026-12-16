import { createEdgeClientDeps } from "../_shared/edgeClientDeps.ts";
import { wrapEdgeFunction } from "../_shared/edgeSentry.ts";
import { handleStampCreditNote } from "./handler.ts";

function handle(req: Request): Promise<Response> {
  return handleStampCreditNote(req, createEdgeClientDeps(req));
}

Deno.serve(wrapEdgeFunction("stamp-credit-note", handle));
