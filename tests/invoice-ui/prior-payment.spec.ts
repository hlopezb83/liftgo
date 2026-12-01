import { expect } from "@playwright/test";
import { test } from "../mobile/mobileTest";
import { closeOfflinePages } from "../offlineTeardown";

test.use({ profile: "invoice" });
test.afterEach(async ({ context }) => {
  expect(await closeOfflinePages(context)).toEqual([]);
});

for (const metodo_pago of ["PUE", "PPD"] as const) {
  test("aplica un cobro anterior a la factura " + metodo_pago + " con su fecha real", async ({ context, page, baseURL }) => {
    await page.clock.setFixedTime(new Date("2026-11-30T18:00:00Z"));
    const api = "http://127.0.0.1:54321/rest/v1";
    const invoice = {
      id: "00000000-0000-4000-8000-000000000055",
      invoice_number: "QA-FAC-055",
      customer_name: "QA Cliente ficticio",
      status: "sent",
      cfdi_status: "stamped",
      facturapi_env: "test",
      metodo_pago,
      moneda: "MXN",
      tipo_cambio: 1,
      total: 1000,
      subtotal: 1000,
      tax_amount: 0,
      tax_rate: 0,
      issued_at: "2026-11-30",
      due_date: "2026-12-01",
      line_items: [],
    };
    const payments: Record<string, unknown>[] = [];
    const origin = new URL(baseURL!).origin;
    const headers = { "access-control-allow-origin": origin };

    // The local build's synthetic telemetry stays in the browser fixture.
    await context.route(origin + "/api/sentry-tunnel", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 204 }) : route.fallback());

    await context.route(new RegExp("/rest/v1/(invoices|payments|credit_notes|company_settings|audit_logs|collection_notes|customer_payment_intents|bank_statement_lines)\\?"), async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (!url.href.startsWith(api + "/")) return route.fallback();

      if (url.pathname.endsWith("/payments") && request.method() === "POST") {
        const payment = request.postDataJSON();
        expect(payment).toMatchObject({ invoice_id: invoice.id, amount: 1000, payment_date: "2026-11-27" });
        const saved = { ...payment, id: "00000000-0000-4000-8000-000000000056" };
        payments.push(saved);
        invoice.status = "paid";
        return route.fulfill({ status: 201, headers, json: saved });
      }
      if (request.method() !== "GET") return route.fallback();

      const rows = url.pathname.endsWith("/invoices")
        ? [invoice]
        : url.pathname.endsWith("/payments") ? payments : [];
      const json = request.headers().accept?.includes("vnd.pgrst.object") ? rows[0] ?? null : rows;
      return route.fulfill({ headers, json });
    });

    await page.goto("/invoices/" + invoice.id);
    await page.getByRole("button", { name: "Registrar pago", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Registrar pago" });
    const date = dialog.getByRole("textbox", { name: "Fecha del pago" });
    await date.fill("27112026");
    await expect(date).toHaveValue("27/11/2026");
    await expect(date).toHaveAccessibleDescription(/Se guardará con la fecha capturada/);
    await expect(dialog.getByRole("checkbox", { name: /Timbrar Complemento/ })).toHaveCount(0);
    if (metodo_pago === "PPD") await expect(dialog.getByRole("status")).toContainText("Revisa el REP con Contabilidad.");

    await dialog.getByRole("button", { name: "Registrar pago", exact: true }).click();
    await expect(dialog).toBeHidden();
    expect(payments).toHaveLength(1);
    await expect(page.getByText("Historial de Pagos", { exact: true })).toBeVisible();
    await expect(page.getByText("27/11/2026", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Saldo Pendiente", { exact: true }).locator("..")).toContainText("$0.00");
    await expect(page.getByRole("group", { name: "Cobro", exact: true })).toHaveText(/Pagado/);
    await expect(page.getByRole("button", { name: "Registrar pago", exact: true })).toHaveCount(0);
  });
}
