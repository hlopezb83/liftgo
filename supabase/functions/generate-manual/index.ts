import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { handleGenerateManual } from "./handler.ts";

Deno.serve(
  wrapEdgeFunction("generate-manual", (req) =>
    handleGenerateManual(req, {
      diagnostics: {
        identify: setVerifiedEdgeIdentity,
        capture: captureEdgeError,
      },
    })),
);
