import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zodValidator } from "@/lib/server/zodValidator";
import {
  integrationCheckInputSchema, integrationListInputSchema, integrationListSchema, integrationStatusSchema, monitoringSchema,
} from "./platformHealth.types";

export const listPlatformIntegrationsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).validator(zodValidator(integrationListInputSchema, "Filtros de integraciones inválidos."))
  .handler(async ({ data, context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { requirePlatformSession } = await import("../server/platformSession.server");
    const input = integrationListInputSchema.safeParse(data);
    if (!input.success) throw new g.HttpError(400, "Filtros de integraciones inválidos.");
    const session = await requirePlatformSession(context.supabase);
    const { admin } = await g.requirePlatformOperator(context.supabase, context.userId, "integrations.read");
    const result = await g.asUntypedRpc(admin).rpc("platform_get_integrations", {
      p_actor: context.userId, p_session: session.id, p_search: input.data.search, p_offset: input.data.offset,
    });
    const parsed = integrationListSchema.safeParse(result.data);
    if (result.error || !parsed.success) throw new g.HttpError(503, "No se pudieron cargar las integraciones. Reintenta.");
    return parsed.data;
  });

export const getPlatformMonitoringFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).handler(async ({ context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { requirePlatformSession } = await import("../server/platformSession.server");
    const session = await requirePlatformSession(context.supabase);
    const { admin } = await g.requirePlatformOperator(context.supabase, context.userId, "monitoring.read");
    const result = await g.asUntypedRpc(admin).rpc("platform_get_monitoring", { p_actor: context.userId, p_session: session.id });
    const parsed = monitoringSchema.safeParse(result.data);
    if (result.error || !parsed.success) throw new g.HttpError(503, "No se pudo cargar el monitoreo. Reintenta.");
    return parsed.data;
  });

const reservationSchema = z.discriminatedUnion("started", [
  z.object({ started: z.literal(false), status: integrationStatusSchema }),
  z.object({ started: z.literal(true), mode: z.string().nullable(), apiKey: z.string().nullable(),
    preflight: z.enum(["ready", "unconfigured", "duplicate_key", "invalid_key_mode"]) }),
]);
export const checkPlatformIntegrationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).validator(zodValidator(integrationCheckInputSchema, "Empresa o solicitud inválida."))
  .handler(async ({ data, context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { requirePlatformSession } = await import("../server/platformSession.server");
    const input = integrationCheckInputSchema.safeParse(data);
    if (!input.success) throw new g.HttpError(400, "Empresa o solicitud inválida.");
    const session = await requirePlatformSession(context.supabase);
    const { admin } = await g.requirePlatformOperator(context.supabase, context.userId, "integrations.check");
    await g.enforceRateLimit(admin, "platform-integration-check", context.userId, 5, 60);
    const rpc = g.asUntypedRpc(admin);
    const claim = await rpc.rpc("platform_begin_integration_check", {
      p_actor: context.userId, p_session: session.id, p_org: input.data.organizationId, p_request: input.data.requestId,
    });
    if (claim.error?.code === "P0001") throw new g.HttpError(429, "Espera un minuto antes de comprobar esta empresa de nuevo.");
    if (claim.error?.code === "42501") throw new g.HttpError(403, "Tu acceso cambió. Actualiza la sesión.");
    if (claim.error?.code === "22023") throw new g.HttpError(400, "La empresa debe estar activa.");
    const reservation = reservationSchema.safeParse(claim.data);
    if (claim.error) throw new g.HttpError(503, "No se pudo iniciar la comprobación. Reintenta.");
    if (!reservation.success) throw new g.HttpError(503, "No se pudo iniciar la comprobación. Reintenta.");
    if (!reservation.data.started) return { status: reservation.data.status };
    const { checkReservedFacturapiConnection } = await import("../server/platformFacturapiHealth.server");
    const result = await checkReservedFacturapiConnection(reservation.data);
    const { version } = await import("../../../../public/version.json");
    const complete = await rpc.rpc("platform_complete_integration_check", {
      p_actor: context.userId, p_session: session.id, p_request: input.data.requestId,
      p_status: result.status, p_latency: result.latencyMs, p_http_status: result.httpStatus, p_version: version,
    });
    const status = integrationStatusSchema.safeParse(complete.data);
    if (complete.error || !status.success) throw new g.HttpError(503, "La comprobación terminó pero no se pudo guardar. Actualiza antes de repetir.");
    return { status: status.data };
  });

export const syncBanxicoFxFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const g = await import("@/lib/server/adminGuards.server");
    const { requirePlatformSession } = await import("../server/platformSession.server");
    await requirePlatformSession(context.supabase);
    const { admin } = await g.requirePlatformOperator(context.supabase, context.userId, "integrations.check");
    await g.enforceRateLimit(admin, "platform-banxico-sync", context.userId, 5, 60);

    const supabaseUrl = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
    const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const cronSecret = process.env["CRON_SECRET"];
    if (!supabaseUrl || (!serviceRoleKey && !cronSecret)) {
      throw new g.HttpError(503, "Configuración de sincronización Banxico incompleta.");
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (cronSecret) headers["x-cron-secret"] = cronSecret;
    if (serviceRoleKey) {
      headers["Authorization"] = `Bearer ${serviceRoleKey}`;
      headers["apikey"] = serviceRoleKey;
    }

    const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/functions/v1/sync-banxico-fx`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new g.HttpError(502, "No se pudo sincronizar el tipo de cambio Banxico. Reintenta.");
    }
    const payload = await response.json().catch(() => ({}));
    return { ok: true, result: payload };
  });
