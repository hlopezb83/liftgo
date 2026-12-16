import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { handleStorageMigration as handle } from "./handler.ts";

Deno.serve(
  wrapEdgeFunction("migrate-storage-org-prefix", (req) =>
    handle(req, {
      diagnostics: {
        identify: setVerifiedEdgeIdentity,
        capture: captureEdgeError,
      },
    })),
);
