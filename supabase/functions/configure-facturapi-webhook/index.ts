import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { createFacturapiClient } from "../_shared/facturapi/client.ts";
import { sdkCallWithTimeout } from "../_shared/facturapi/withTimeout.ts";
import { getAdminClient, getCallerClient } from "../_shared/supabaseClients.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import { handleConfigureFacturapiWebhook } from "./handler.ts";

const diagnostics = {
  identify: setVerifiedEdgeIdentity,
  capture: captureEdgeError,
};

function handle(req: Request): Promise<Response> {
  return handleConfigureFacturapiWebhook(req, {
    createServiceClient: () => getAdminClient() as unknown as SupabaseLike,
    createCallerClient: () => getCallerClient(req),
    env: (key) => Deno.env.get(key),
    retrieveWebhook: (apiKey, id) =>
      sdkCallWithTimeout((signal) =>
        createFacturapiClient(apiKey).webhooks.retrieve(id, { signal })
      ),
    diagnostics,
  });
}

Deno.serve(wrapEdgeFunction("configure-facturapi-webhook", handle));
