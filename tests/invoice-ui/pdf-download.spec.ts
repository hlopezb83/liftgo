import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { test } from "../mobile/mobileTest";
import { closeOfflinePages } from "../offlineTeardown";

test.use({ profile: "invoice" });
test.afterEach(async ({ context }) => {
  expect(await closeOfflinePages(context)).toEqual([]);
});

const invoice = {
  id: "00000000-0000-4000-8000-000000000071",
  invoice_number: "QA-FAC-071",
  customer_name: "QA Cliente ficticio",
  status: "draft",
  cfdi_status: "pending",
  metodo_pago: "PUE",
  moneda: "MXN",
  tipo_cambio: 1,
  total: 116,
  subtotal: 100,
  tax_rate: 16,
  tax_amount: 16,
  issued_at: "2026-11-30",
  due_date: "2026-12-01",
  line_items: [{ description: "Renta ficticia", quantity: 1, unit_price: 100, amount: 100 }],
};

for (const workerAvailable of [true, false]) {
  test("descarga un PDF de factura " + (workerAvailable ? "con worker de exportación" : "si falla el worker de exportación"), async ({ context, page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    await context.route(origin + "/api/sentry-tunnel", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 204 }) : route.fallback());
    await context.route(/\/rest\/v1\/(invoices|payments|credit_notes|company_settings|audit_logs|collection_notes|customer_payment_intents)\?/, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== "http://127.0.0.1:54321" || request.method() !== "GET") return route.fallback();
      const rows = url.pathname.endsWith("/invoices") ? [invoice] : [];
      const json = request.headers().accept?.includes("vnd.pgrst.object") ? rows[0] ?? null : rows;
      return route.fulfill({ headers: { "access-control-allow-origin": origin }, json });
    });

    if (!workerAvailable) {
      await page.addInitScript(() => {
        const NativeWorker = window.Worker;
        window.Worker = class extends NativeWorker {
          constructor(url: URL | string, options?: WorkerOptions) {
            // Block the application worker only. PDFKit can decode PNGs using its own worker.
            if (String(url).includes("/renderPdf.worker-")) throw new Error("Worker de exportación no disponible");
            super(url, options);
          }
        };
      });
    }

    const workerScripts: string[] = [];
    const fallbackScripts: string[] = [];
    page.on("worker", (worker) => workerScripts.push(worker.url()));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.includes("/renderPdfBlob-")) fallbackScripts.push(request.url());
    });
    await page.goto("/invoices/" + invoice.id);
    const download = page.waitForEvent("download", { timeout: 25_000 }).catch(async (error) => {
      const alerts = await page.getByRole("region", { name: /Notificaciones/ }).textContent();
      throw new Error("La factura no se descargó. " + alerts, { cause: error });
    });
    await page.getByRole("button", { name: "PDF borrador", exact: true }).click();
    const pdf = await download;
    expect(pdf.suggestedFilename()).toBe("QA-FAC-071.pdf");

    const bytes = await readFile((await pdf.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.subarray(-20).toString()).toContain("%%EOF");
    expect(workerScripts.some((url) => url.includes("renderPdf.worker-"))).toBe(workerAvailable);
    expect(fallbackScripts.length > 0).toBe(!workerAvailable);
  });
}
