import type { getAdminClient } from "../_shared/supabaseClients.ts";
import {
  object,
  type WebhookBinding,
} from "../_shared/facturapi/reconciliation/bindings.ts";
import type { WebhookClaim, WebhookEvent } from "./handler.ts";

const LEASE_MS = 3 * 60_000;
const PROVIDER = "facturapi";
type Admin = ReturnType<typeof getAdminClient>;

function scope(event: WebhookEvent, binding: WebhookBinding) {
  return {
    provider: PROVIDER,
    event_id: event.id,
    event_type: event.type,
    organization_id: binding.organizationId,
  };
}

/** Only routing and lease metadata are stored. The signed fiscal body is never persisted. */
function metadata(
  event: WebhookEvent,
  binding: WebhookBinding,
  token: string,
  now: number,
) {
  return {
    facturapi_organization_id: binding.facturapiOrganizationId,
    mode: binding.mode,
    invoice_id: event.invoiceId,
    invoice_type: event.invoiceType,
    lease_token: token,
    leased_at: new Date(now).toISOString(),
  };
}

type ReceiptKey = ReturnType<typeof scope>;
type ReceiptMetadata = ReturnType<typeof metadata>;

function checkedReceiptMetadata(
  value: unknown,
  scope: ReceiptMetadata,
): Record<string, unknown> {
  const previous = object(value);
  if (
    !previous ||
    previous.facturapi_organization_id !== scope.facturapi_organization_id ||
    previous.mode !== scope.mode || previous.invoice_id !== scope.invoice_id ||
    previous.invoice_type !== scope.invoice_type
  ) throw new Error("Webhook receipt scope changed");
  return previous;
}

async function retakeReceipt(
  admin: Admin,
  key: ReceiptKey,
  payload: ReceiptMetadata,
  now: number,
): Promise<WebhookClaim> {
  const existing = await admin.from("webhook_events")
    .select("status, payload")
    .match(key)
    .maybeSingle();
  if (existing.error || !existing.data) {
    throw new Error("Webhook receipt scope changed");
  }
  const previous = checkedReceiptMetadata(existing.data.payload, payload);
  const current = existing.data.status;
  if (current === "processed") return "processed";

  const claimedAt = typeof previous.leased_at === "string"
    ? Date.parse(previous.leased_at)
    : NaN;
  if (
    (current !== "pending" && current !== "failed") ||
    typeof previous.lease_token !== "string" || !Number.isFinite(claimedAt)
  ) throw new Error("Invalid webhook receipt state");
  if (current === "pending" && now - claimedAt < LEASE_MS) return "busy";

  // A failed or abandoned attempt is claimed with an atomic comparison.
  const updated = await admin.from("webhook_events").update({
    payload,
    status: "pending",
    error_message: null,
    processed_at: null,
  }).match(key)
    .eq("status", current)
    .eq("payload->>lease_token", previous.lease_token)
    .select("id")
    .maybeSingle();
  if (updated.error) throw new Error("Webhook lease failed");
  return updated.data ? { token: payload.lease_token } : "busy";
}

export async function claimWebhookEvent(
  admin: Admin,
  event: WebhookEvent,
  binding: WebhookBinding,
  now = Date.now(),
): Promise<WebhookClaim> {
  const key = scope(event, binding);
  const token = crypto.randomUUID();
  const payload = metadata(event, binding, token, now);
  const created = await admin.from("webhook_events").insert({
    ...key,
    payload,
    status: "pending",
  });
  if (!created.error) return { token };
  if (created.error.code !== "23505") throw new Error("Webhook insert failed");
  return await retakeReceipt(admin, key, payload, now);
}

export async function finishWebhookEvent(
  admin: Admin,
  event: WebhookEvent,
  binding: WebhookBinding,
  token: string,
  status: "processed" | "failed",
): Promise<void> {
  const updated = await admin.from("webhook_events").update({
    status,
    processed_at: status === "processed" ? new Date().toISOString() : null,
    error_message: status === "failed" ? "RETRY_EVENT" : null,
  }).match(scope(event, binding))
    .eq("status", "pending")
    .eq("payload->>lease_token", token)
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) {
    throw new Error("Webhook receipt was not finalized by this lease");
  }
}
