import { describe, expect, it, vi } from "vitest";
import { triggerBanxicoSync } from "../banxicoSync.server";

const env = {
  SUPABASE_URL: "https://backend.test/",
  CRON_SECRET: "cron-secret-value",
  SUPABASE_SERVICE_ROLE_KEY: "service-key-value",
};

describe("triggerBanxicoSync", () => {
  it("reenvía la orden a sync-banxico-fx con el secreto de cron y resume la respuesta", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({
        ok: true,
        series_id: "SF60653",
        synced: 3,
        latest: { rate_date: "2026-12-01", rate: 18.5, internal: "x" },
      }),
    );

    const result = await triggerBanxicoSync(env, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://backend.test/functions/v1/sync-banxico-fx");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "content-type": "application/json",
      "x-cron-secret": "cron-secret-value",
    });
    expect(result).toEqual({
      status: 200,
      body: { ok: true, series_id: "SF60653", synced: 3, latest_rate_date: "2026-12-01" },
    });
  });

  it("no llama al backend si falta la configuración", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const result = await triggerBanxicoSync({ SUPABASE_URL: "https://backend.test" }, fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.status).toBe(500);
  });

  it("oculta el detalle del error de la sincronización y nunca devuelve secretos", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({ error: "token cron-secret-value rechazado" }, { status: 502 }),
    );
    const result = await triggerBanxicoSync(env, fetchImpl);
    expect(result).toEqual({ status: 502, body: { ok: false, error: "Banxico sync failed" } });
    expect(JSON.stringify(result)).not.toContain("cron-secret-value");
  });
});
