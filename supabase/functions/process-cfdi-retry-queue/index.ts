import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  withVerifiedEdgeJob,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import {
  CANCELLATION_IN_PROGRESS_CODE,
  handleRequest,
  type HandleRequestDeps,
  is409Deferrable,
  MAX_DEFERRALS,
  OPERATION_TO_FUNCTION,
} from "./handler.ts";

export {
  CANCELLATION_IN_PROGRESS_CODE,
  handleRequest,
  type HandleRequestDeps,
  is409Deferrable,
  MAX_DEFERRALS,
  OPERATION_TO_FUNCTION,
};

if (import.meta.main) {
  const diagnostics = {
    identify: setVerifiedEdgeIdentity,
    capture: captureEdgeError,
    withJob: withVerifiedEdgeJob,
  };
  Deno.serve(
    wrapEdgeFunction(
      "process-cfdi-retry-queue",
      (req) => handleRequest(req, { diagnostics }),
    ),
  );
}
