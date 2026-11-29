export type { WebhookBinding, WebhookScope } from "../webhookBindings.ts";
export function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function providerId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9_-]{1,128}$/i.test(value);
}

export interface WebhookEvent {
  id: string;
  type: "invoice.status_updated" | "invoice.cancellation_status_updated";
  facturapiOrganizationId: string;
  livemode: boolean;
  invoiceId: string;
  invoiceType: "I" | "E" | "P" | null;
}
