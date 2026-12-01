import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  BANXICO_CURRENCY,
  BANXICO_DOF_SERIES_ID,
  BANXICO_SOURCE,
  fetchBanxicoDofRates,
  lookbackRangeMonterrey,
  parseBanxicoDate,
  parseBanxicoRate,
  parseBanxicoSeriesPayload,
} from "./banxicoClient.ts";

Deno.test("parseBanxicoDate converts DD/MM/YYYY to YYYY-MM-DD and rejects invalid dates", () => {
  assertEquals(parseBanxicoDate("01/12/2026"), "2026-12-01");
  assertEquals(parseBanxicoDate("29/02/2024"), "2024-02-29");
  assertEquals(parseBanxicoDate("31/02/2026"), null);
  assertEquals(parseBanxicoDate("2026-12-01"), null);
  assertEquals(parseBanxicoDate(""), null);
});

Deno.test("parseBanxicoRate rejects N/E, non-positive, 1, and non-numeric values", () => {
  assertEquals(parseBanxicoRate("20.1456"), 20.1456);
  assertEquals(parseBanxicoRate(" 19.85 "), 19.85);
  assertEquals(parseBanxicoRate("N/E"), null);
  assertEquals(parseBanxicoRate("n/e"), null);
  assertEquals(parseBanxicoRate("1"), null);
  assertEquals(parseBanxicoRate("1.0"), null);
  assertEquals(parseBanxicoRate("0"), null);
  assertEquals(parseBanxicoRate("-18.5"), null);
  assertEquals(parseBanxicoRate("abc"), null);
  assertEquals(parseBanxicoRate(""), null);
});

Deno.test("lookbackRangeMonterrey uses America/Monterrey calendar date with 7-day lookback and 3-day lookahead", () => {
  // 2026-12-02T03:00:00Z is 2026-12-01 21:00 in America/Monterrey (UTC-6).
  const now = new Date("2026-12-02T03:00:00Z");
  assertEquals(lookbackRangeMonterrey(now, 7), {
    startYmd: "2026-11-24",
    endYmd: "2026-12-04",
  });
});

Deno.test("parseBanxicoSeriesPayload extracts only SF60653 valid rows", () => {
  const payload = {
    bmx: {
      series: [
        {
          idSerie: "SF43718",
          datos: [{ fecha: "01/12/2026", dato: "20.5000" }],
        },
        {
          idSerie: BANXICO_DOF_SERIES_ID,
          datos: [
            { fecha: "28/11/2026", dato: "N/E" },
            { fecha: "29/11/2026", dato: "1" },
            { fecha: "30/11/2026", dato: "20.1234" },
            { fecha: "01/12/2026", dato: "20.2500" },
          ],
        },
      ],
    },
  };

  assertEquals(parseBanxicoSeriesPayload(payload), [
    {
      series_id: BANXICO_DOF_SERIES_ID,
      currency: BANXICO_CURRENCY,
      rate_date: "2026-11-30",
      rate: 20.1234,
      source: BANXICO_SOURCE,
    },
    {
      series_id: BANXICO_DOF_SERIES_ID,
      currency: BANXICO_CURRENCY,
      rate_date: "2026-12-01",
      rate: 20.25,
      source: BANXICO_SOURCE,
    },
  ]);
});

Deno.test("fetchBanxicoDofRates sends Bmx-Token header to SF60653 endpoint and parses response", async () => {
  let capturedUrl = "";
  let capturedToken = "";

  const mockFetch: typeof fetch = (input, init) => {
    capturedUrl = String(input);
    capturedToken = new Headers(init?.headers).get("Bmx-Token") ?? "";
    return Promise.resolve(
      new Response(
        JSON.stringify({
          bmx: {
            series: [
              {
                idSerie: BANXICO_DOF_SERIES_ID,
                datos: [{ fecha: "01/12/2026", dato: "20.3150" }],
              },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
  };

  const rows = await fetchBanxicoDofRates({
    token: "secret-bmx-token",
    now: new Date("2026-12-01T18:00:00Z"),
    fetchFn: mockFetch,
  });

  assertEquals(
    capturedUrl,
    "https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF60653/datos/2026-11-24/2026-12-04",
  );
  assertEquals(capturedToken, "secret-bmx-token");
  assertEquals(rows, [
    {
      series_id: "SF60653",
      currency: "USD",
      rate_date: "2026-12-01",
      rate: 20.315,
      source: "banxico",
    },
  ]);
});

Deno.test("fetchBanxicoDofRates throws on non-2xx Banxico response", async () => {
  const mockFetch: typeof fetch = () =>
    Promise.resolve(new Response("Unauthorized", { status: 401 }));

  await assertRejects(
    () =>
      fetchBanxicoDofRates({
        token: "bad-token",
        startYmd: "2026-11-24",
        endYmd: "2026-12-01",
        fetchFn: mockFetch,
      }),
    Error,
    "Banxico SIE API returned HTTP 401",
  );
});
