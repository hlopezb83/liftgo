import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  withVerifiedEdgeJob,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { handleSyncBanxicoFx } from "./handler.ts";

Deno.serve(
  wrapEdgeFunction("sync-banxico-fx", (req) =>
    handleSyncBanxicoFx(req, {
      diagnostics: {
        identify: setVerifiedEdgeIdentity,
        capture: captureEdgeError,
        withJob: withVerifiedEdgeJob,
      },
    })),
);
