import {
  captureEdgeError,
  setVerifiedEdgeIdentity,
  suppressEdgeStatusCapture,
  wrapEdgeFunction,
} from "../_shared/edgeSentry.ts";
import { resolveStoredFacturapiWebhookBinding } from "../_shared/facturapi/webhookBindings.ts";
import { getAdminClient } from "../_shared/supabaseClients.ts";
import { handleFacturapiWebhook } from "./handler.ts";
import { claimWebhookEvent, finishWebhookEvent } from "./receipt.ts";
import { synchronizeWebhook } from "./reconcile.ts";
import { verifyFacturapiSignature } from "./signature.ts";

const env = (key: string) => Deno.env.get(key);

Deno.serve(wrapEdgeFunction("facturapi-webhook", (request) => {
  let admin: ReturnType<typeof getAdminClient> | undefined;
  const db = () => admin ??= getAdminClient();
  return handleFacturapiWebhook(request, {
    resolveBinding: (facturapiOrganizationId, mode) => {
      if (env("FACTURAPI_WEBHOOK_TEST_ONLY") === "true" && mode === "live") {
        return Promise.resolve(null);
      }
      return resolveStoredFacturapiWebhookBinding(
        db(),
        facturapiOrganizationId,
        mode,
      );
    },
    verify: verifyFacturapiSignature,
    claim: (event, binding) => {
      setVerifiedEdgeIdentity({ organizationId: binding.organizationId });
      return claimWebhookEvent(db(), event, binding);
    },
    synchronize: (event, binding) =>
      synchronizeWebhook(db(), env, event, binding),
    finish: (event, binding, token, status) =>
      finishWebhookEvent(db(), event, binding, token, status),
    capture: captureEdgeError,
    suppressStatusCapture: suppressEdgeStatusCapture,
  });
}));
