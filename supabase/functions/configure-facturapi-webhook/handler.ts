import {
  authenticateWithDeps,
  type CallerLike,
} from "../_shared/authWithDeps.ts";
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonResponse } from "../_shared/http.ts";
import {
  fromOrgTable,
  type OrgQueryClient,
  resolveCallerOrganization,
} from "../_shared/orgContext.ts";
import type { SupabaseLike } from "../_shared/types.ts";
import {
  FacturapiConfigError,
  type FacturapiMode,
  getFacturapiConfigForOrganization,
} from "../_shared/facturapi/client.ts";

const REQUIRED_EVENTS = [
  "invoice.status_updated",
  "invoice.cancellation_status_updated",
];
const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;
const bindingErrors = {
  FACTURAPI_WEBHOOK_RESPONSE_INVALID:
    "Facturapi devolvió datos incompletos para este webhook. Verifica el ID y contacta a soporte si el problema continúa.",
  FACTURAPI_WEBHOOK_MODE_MISMATCH:
    "Selecciona el mismo ambiente en el que creaste el webhook en Facturapi.",
  FACTURAPI_WEBHOOK_URL_MISMATCH:
    "Copia la URL receptora de LiftGo y úsala como destino del webhook en Facturapi.",
  FACTURAPI_WEBHOOK_DISABLED:
    "Activa el webhook en Facturapi y vuelve a vincularlo.",
  FACTURAPI_WEBHOOK_EVENTS_MISSING:
    "Habilita invoice.status_updated e invoice.cancellation_status_updated en el webhook de Facturapi.",
  FACTURAPI_WEBHOOK_SECRET_UNAVAILABLE:
    "Copia la firma del webhook en Facturapi para completar la vinculación.",
  FACTURAPI_WEBHOOK_SECRET_INVALID:
    "Copia el valor de Firma desde los detalles del mismo webhook en Facturapi. La llave de API se configura por separado.",
} as const;
type BindingError = keyof typeof bindingErrors;

interface ProviderWebhook {
  id: string;
  organization: string;
  livemode: boolean;
  url: string;
  status: "enabled" | "disabled";
  enabled_events: unknown[];
  secret?: unknown;
}

export interface ConfigureWebhookDeps {
  createCallerClient(authHeader: string): CallerLike;
  createServiceClient(): SupabaseLike;
  env(key: string): string | undefined;
  retrieveWebhook(apiKey: string, id: string): Promise<unknown>;
  diagnostics?: EdgeDiagnostics;
}

function receiverUrl(env: ConfigureWebhookDeps["env"]): string {
  const customUrl = env("FACTURAPI_WEBHOOK_PUBLIC_URL");
  const base = env("SUPABASE_URL");
  if (!customUrl && !base) throw new Error("Missing webhook receiver");
  const url = customUrl
    ? new URL(customUrl)
    : new URL("/functions/v1/facturapi-webhook", base);
  if (
    url.protocol !== "https:" || url.username || url.password || url.search ||
    url.hash
  ) {
    throw new Error("Invalid webhook receiver");
  }
  return url.href;
}

function isProviderWebhook(value: unknown): value is ProviderWebhook {
  if (typeof value !== "object" || !value) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.livemode === "boolean" &&
    typeof row.url === "string" &&
    (row.status === "enabled" || row.status === "disabled") &&
    typeof row.organization === "string" &&
    IDENTIFIER.test(row.organization) &&
    Array.isArray(row.enabled_events);
}

function isSigningSecret(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 &&
    value.length <= 1024 && !value.includes("\0") &&
    !/\s/.test(value) && !/^[*•]+$/.test(value) &&
    !/^sk_(?:test|live|user)_/i.test(value);
}

function readBinding(
  row: unknown,
  options: { id: string; mode: FacturapiMode; url: string },
  submittedSecret: unknown,
):
  | { facturapi_organization_id: string; signing_secret: string }
  | BindingError {
  if (!isProviderWebhook(row) || row.id !== options.id) {
    return "FACTURAPI_WEBHOOK_RESPONSE_INVALID";
  }
  if (row.livemode !== (options.mode === "live")) {
    return "FACTURAPI_WEBHOOK_MODE_MISMATCH";
  }
  if (row.url !== options.url) return "FACTURAPI_WEBHOOK_URL_MISMATCH";
  if (row.status === "disabled") return "FACTURAPI_WEBHOOK_DISABLED";

  const events = row.enabled_events;
  // Facturapi conserva "*" en suscripciones existentes a todos los eventos.
  if (
    !events.includes("*") &&
    REQUIRED_EVENTS.some((event) => !events.includes(event))
  ) return "FACTURAPI_WEBHOOK_EVENTS_MISSING";
  // A secret returned by Facturapi takes precedence over the dashboard fallback.
  const signingSecret = isSigningSecret(row.secret)
    ? row.secret
    : submittedSecret;
  if (!isSigningSecret(signingSecret)) {
    return submittedSecret === undefined
      ? "FACTURAPI_WEBHOOK_SECRET_UNAVAILABLE"
      : "FACTURAPI_WEBHOOK_SECRET_INVALID";
  }

  return {
    facturapi_organization_id: row.organization,
    signing_secret: signingSecret,
  };
}

async function listConfiguration(
  admin: OrgQueryClient,
  organizationId: string,
  url: string,
  testOnly: boolean,
) {
  const { data, error } = await fromOrgTable<
    Array<{ mode: FacturapiMode; webhook_id: string }>
  >(admin, "facturapi_webhook_settings")
    .select("mode,webhook_id").eq("organization_id", organizationId);
  if (error) throw new Error("Webhook settings unavailable");
  const rows = (data ?? []) as Array<
    { mode: FacturapiMode; webhook_id: string }
  >;
  return {
    receiver_url: url,
    test_only: testOnly,
    webhook_ids: Object.fromEntries(
      rows.map((row) => [row.mode, row.webhook_id]),
    ),
  };
}

type JsonResponder = (body: unknown, status?: number) => Response;

function parseConnection(
  body: Record<string, unknown> | null,
): { id: string; mode: FacturapiMode } | null {
  const id = typeof body?.webhook_id === "string" ? body.webhook_id.trim() : "";
  const mode = body?.mode;
  if (
    body?.action !== "connect" || (mode !== "test" && mode !== "live") ||
    !IDENTIFIER.test(id)
  ) {
    return null;
  }
  return { id, mode };
}

async function connectWebhook(
  deps: ConfigureWebhookDeps,
  admin: OrgQueryClient,
  organizationId: string,
  url: string,
  testOnly: boolean,
  body: Record<string, unknown> | null,
  json: JsonResponder,
  diag: ReturnType<typeof createRequestDiagnostics>,
): Promise<Response> {
  const connection = parseConnection(body);
  if (!connection) {
    return json(
      { error: "Indica el ambiente y un ID de webhook válido." },
      400,
    );
  }
  const { id, mode } = connection;
  if (testOnly && mode !== "test") {
    return json(
      { error: "Este entorno solo admite webhooks de Pruebas." },
      403,
    );
  }

  const config = await getFacturapiConfigForOrganization({
    admin,
    env: deps.env,
    organizationId,
    modeOverride: mode,
  });
  if (!config.apiKey) {
    return json({
      error: "Configura primero la API key del ambiente seleccionado.",
    }, 409);
  }
  let providerWebhook: unknown;
  try {
    providerWebhook = await deps.retrieveWebhook(config.apiKey, id);
  } catch (err) {
    diag.capture(err, 502, "configure_webhook_retrieve");
    return json({
      error: "Facturapi no devolvió el webhook. Revisa el ID y el ambiente.",
    }, 502);
  }
  const binding = readBinding(
    providerWebhook,
    { id, mode, url },
    body?.signing_secret,
  );
  if (typeof binding === "string") {
    return json({ code: binding, error: bindingErrors[binding] }, 422);
  }
  const { error } = await fromOrgTable(admin, "facturapi_webhook_settings")
    .upsert({
      ...binding,
      organization_id: organizationId,
      mode,
      webhook_id: id,
    }, { onConflict: "organization_id,mode" });
  if (error?.code === "23505") {
    return json({ error: "El webhook ya está vinculado a otra empresa." }, 409);
  }
  if (error) throw new Error("Webhook settings write failed");
  return json({ ok: true });
}

export async function handleConfigureFacturapiWebhook(
  req: Request,
  deps: ConfigureWebhookDeps,
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  const json: JsonResponder = (body, status = 200) =>
    jsonResponse(req, body, { status });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const diag = createRequestDiagnostics(deps.diagnostics);

  try {
    const auth = await authenticateWithDeps({
      req,
      createCallerClient: deps.createCallerClient,
      createServiceClient: deps.createServiceClient,
      allowedRoles: ["admin"],
      onAuthenticated: diag.authenticated,
    });
    if (!auth.ok) {
      if (auth.status >= 500) {
        diag.capture(
          new Error("Webhook auth failed"),
          auth.status,
          "configure_webhook_auth",
        );
      }
      return json({ error: auth.message }, auth.status);
    }
    if (auth.isServiceRole) {
      return json({ error: "Se requiere una sesión de administrador." }, 403);
    }

    const active = await resolveCallerOrganization(auth.supabase, auth.userId);
    if (!active.ok) {
      if (active.status >= 500) {
        diag.capture(
          new Error("Webhook organization lookup failed"),
          active.status,
          "configure_webhook_org",
        );
      }
      return json({ error: active.message }, active.status);
    }
    const organizationId = active.organizationId;
    diag.organization(organizationId);
    const admin = auth.supabase;
    const testOnly = deps.env("FACTURAPI_WEBHOOK_TEST_ONLY") === "true";
    const url = receiverUrl(deps.env);
    const body = await req.json().catch(() => null) as
      | Record<string, unknown>
      | null;
    if (body?.action === "status") {
      return json(
        await listConfiguration(admin, organizationId, url, testOnly),
      );
    }

    return await connectWebhook(
      deps,
      admin,
      organizationId,
      url,
      testOnly,
      body,
      json,
      diag,
    );
  } catch (err) {
    if (err instanceof FacturapiConfigError) {
      return json({ error: err.message }, 409);
    }
    diag.capture(err, 503, "configure_webhook_unhandled");
    return json({
      error: "No se pudo consultar o guardar la configuración de webhooks.",
    }, 503);
  }
}
