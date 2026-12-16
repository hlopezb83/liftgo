import { fromOrgTable, type OrgQueryClient } from "../orgContext.ts";
import type { FacturapiMode } from "./client.ts";

export interface WebhookScope {
  organizationId: string;
  facturapiOrganizationId: string;
  mode: FacturapiMode;
}

export interface WebhookBinding extends WebhookScope {
  signingSecret: string;
}

interface ScopeRow {
  organization_id: string;
  facturapi_organization_id: string;
  mode: FacturapiMode;
}

function toScope(row: ScopeRow): WebhookScope {
  return {
    organizationId: row.organization_id,
    facturapiOrganizationId: row.facturapi_organization_id,
    mode: row.mode,
  };
}

export async function resolveStoredFacturapiWebhookBinding(
  admin: OrgQueryClient,
  facturapiOrganizationId: string,
  mode: FacturapiMode,
): Promise<WebhookBinding | null> {
  const { data, error } = await fromOrgTable<
    ScopeRow & { signing_secret: string }
  >(admin, "facturapi_webhook_settings")
    .select(
      "organization_id,facturapi_organization_id,mode,signing_secret,organizations!inner(is_active)",
    )
    .eq("facturapi_organization_id", facturapiOrganizationId)
    .eq("mode", mode)
    .eq("organizations.is_active", true)
    .maybeSingle();
  if (error) throw new Error("Webhook bindings unavailable");
  if (!data) return null;
  return { ...toScope(data), signingSecret: data.signing_secret };
}

export async function listStoredFacturapiWebhookScopes(
  admin: OrgQueryClient,
  organizationId?: string | null,
): Promise<WebhookScope[]> {
  let query = fromOrgTable<ScopeRow[]>(admin, "facturapi_webhook_settings")
    .select(
      "organization_id,facturapi_organization_id,mode,organizations!inner(is_active)",
    )
    .eq("organizations.is_active", true);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data, error } = await query;
  if (error) throw new Error("Webhook scopes unavailable");
  return (data as ScopeRow[] | null)?.map(toScope) ?? [];
}
