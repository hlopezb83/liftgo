import { handleParseCsf } from "./handler.ts";
import { enforceRateLimit, requireRole } from "../_shared/auth.ts";
import { resolveCallerOrganization } from "../_shared/orgContext.ts";
import { aiChatCompletion } from "../_shared/ai.ts";
import { reportEdgeRuntime } from "../_shared/runtimeAttestation.ts";
import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";

reportEdgeRuntime("parse-csf");
Deno.serve(wrapEdgeFunction("parse-csf", (req) =>
  handleParseCsf(req, {
    requireRole,
    resolveCallerOrganization,
    enforceRateLimit,
    aiChatCompletion,
    setIdentity: setVerifiedEdgeIdentity,
    capture: captureEdgeError,
  })));
