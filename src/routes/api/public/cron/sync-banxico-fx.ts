import { createFileRoute } from "@tanstack/react-router";

// Destino del cron administrado (lunes a viernes, 12:30 y 18:00 de Monterrey).
// Sólo acepta la credencial administrada del programador; no lee el cuerpo.
export const Route = createFileRoute("/api/public/cron/sync-banxico-fx")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) {
          if (denied.status >= 500) {
            const { captureServerError } = await import("@/lib/observability/serverSentry.server");
            captureServerError(
              new Error("Cron auth misconfigured"),
              { source: "cron.sync-banxico-fx", status: denied.status },
            );
          }
          return denied;
        }

        const { triggerBanxicoSync } = await import("@/lib/fx/banxicoSync.server");
        const result = await triggerBanxicoSync({
          SUPABASE_URL: process.env["SUPABASE_URL"],
          CRON_SECRET: process.env["CRON_SECRET"],
          SUPABASE_SERVICE_ROLE_KEY: process.env["SUPABASE_SERVICE_ROLE_KEY"],
        });
        if (result.status >= 500) {
          const { captureServerError } = await import("@/lib/observability/serverSentry.server");
          captureServerError(
            new Error(result.body.error ?? "Banxico sync failed"),
            { source: "cron.sync-banxico-fx", status: result.status },
          );
        }
        return Response.json(result.body, {
          status: result.status,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
