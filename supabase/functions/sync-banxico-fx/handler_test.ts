import { assertEquals } from "@std/assert";
import {
  type ExchangeRatesStore,
  handleSyncBanxicoFx,
  type SyncBanxicoFxDeps,
} from "./handler.ts";
import { BANXICO_DOF_SERIES_ID, type BanxicoRateRow } from "./banxicoClient.ts";

function makeReq(method = "POST"): Request {
  return new Request("https://example.invalid/sync-banxico-fx", {
    method,
    headers: { Origin: "http://localhost:8080" },
  });
}

function makeDeps(
  overrides: Partial<SyncBanxicoFxDeps> = {},
): {
  deps: SyncBanxicoFxDeps;
  upserted: Array<BanxicoRateRow & { fetched_at: string }>;
} {
  const upserted: Array<BanxicoRateRow & { fetched_at: string }> = [];
  const store: ExchangeRatesStore = {
    from: () => ({
      upsert: (rows) => {
        upserted.push(...rows);
        return Promise.resolve({ error: null });
      },
    }),
  };
  const deps: SyncBanxicoFxDeps = {
    authenticateCron: () =>
      Promise.resolve({ ok: true, via: "cron_secret" as const }),
    env: (key) => (key === "BANXICO_API_TOKEN" ? "secret-token" : undefined),
    fetchRates: () =>
      Promise.resolve([
        {
          series_id: BANXICO_DOF_SERIES_ID,
          currency: "USD",
          rate_date: "2026-12-08",
          rate: 20.15,
          source: "banxico",
        },
      ]),
    createServiceClient: () => store,
    now: () => new Date("2026-12-08T18:00:00.000Z"),
    ...overrides,
  };
  return { deps, upserted };
}

Deno.test("sync-banxico-fx handler: 503 sin BANXICO_API_TOKEN", async () => {
  const { deps } = makeDeps({ env: () => undefined });
  const res = await handleSyncBanxicoFx(makeReq(), deps);
  assertEquals(res.status, 503);
});

Deno.test("sync-banxico-fx handler: persiste tasas con fetched_at y responde resumen", async () => {
  const { deps, upserted } = makeDeps();
  const res = await handleSyncBanxicoFx(makeReq(), deps);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.synced, 1);
  assertEquals(upserted.length, 1);
  assertEquals(upserted[0].fetched_at, "2026-12-08T18:00:00.000Z");
});

Deno.test("sync-banxico-fx handler: error de Banxico responde 502", async () => {
  const { deps } = makeDeps({
    fetchRates: () => Promise.reject(new Error("Banxico timeout")),
  });
  const res = await handleSyncBanxicoFx(makeReq(), deps);
  assertEquals(res.status, 502);
});
