import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  withVerifiedEdgeJob,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { handleRecurringMaintenance } from "./handler.ts";

Deno.serve(
  wrapEdgeFunction(
    "generate-recurring-maintenance",
    (req) =>
      handleRecurringMaintenance(req, {
        diagnostics: {
          identify: setVerifiedEdgeIdentity,
          capture: captureEdgeError,
          withJob: withVerifiedEdgeJob,
        },
      }),
  ),
);
