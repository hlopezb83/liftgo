import { Buffer } from "node:buffer";
import { readFileSync, readdirSync } from "node:fs";
import { expect, type BrowserContext } from "@playwright/test";
import { invoiceListFixtures } from "./invoiceListFixtures";

const BACKEND = "http://127.0.0.1:54321";
export type OfflineProfile = "dispatcher" | "portal" | "invoice" | "invoice-list" | "booking-list";

const USER = "00000000-0000-4000-8000-000000000001";
const ORG = "00000000-0000-4000-8000-000000000002";
const BOOKING = "00000000-0000-4000-8000-000000000003";
const FORKLIFT = "00000000-0000-4000-8000-000000000004";
const customer =
  "QA Móvil Cliente de prueba con nombre largo y varias palabras";
const equipment = {
  name: "QA Equipo de prueba con nombre largo y varias palabras",
  model: "QA-01",
};
const booking = {
  id: BOOKING,
  organization_id: ORG,
  booking_number: "QA-RES-001",
  customer_name: customer,
  forklift_id: FORKLIFT,
  forklifts: equipment,
  status: "confirmed",
  start_date: "2026-10-01",
  end_date: "2026-10-31",
  recurring_billing: false,
  last_billed_date: null,
  is_e2e: false,
};
const bookingListFixtures = [
  { booking_number: "QA-RES-101", status: "confirmed", start_date: "2000-01-01" },
  { booking_number: "QA-RES-102", status: "confirmed", start_date: "2099-01-01" },
  { booking_number: "QA-RES-103", status: "confirmed", start_date: "2099-01-02" },
  { booking_number: "QA-RES-104", status: "completed", start_date: "2099-01-03" },
  { booking_number: "QA-RES-105", status: "cancelled", start_date: "2099-01-04" },
].map((item, index) => ({ ...booking, ...item, id: `00000000-0000-4000-8000-00000000010${index}`, end_date: "2099-01-31" }));
const rows: Record<string, unknown[]> = {
  user_roles: [{ role: "dispatcher", user_id: USER }],
  role_permissions: [
    "Dashboard",
    "Flota",
    "Reservas",
    "Calendario",
    "Entregas",
    "Clientes",
    "Contratos",
    "Cotizaciones",
    "CRM / Prospectos",
    "Mantenimiento",
    "Daños",
    "Refacciones",
    "Proveedores",
    "Reportes",
    "Feedback",
    "Auditoría",
    "Configuración",
    "Gestión de Usuarios",
    "Facturas",
    "Pagos",
    "Gastos",
    "MRR",
    "Facturas de Proveedor",
    "Flujo de Caja",
    "Cuentas Bancarias",
    "Conciliación Bancaria",
  ].map((module) => ({
    role: "dispatcher",
    module,
    access_level: [
      "Dashboard",
      "Flota",
      "Reservas",
      "Calendario",
      "Entregas",
      "Clientes",
    ].includes(module)
      ? "read"
      : "none",
  })),
  bookings: [booking],
  forklifts: [{ id: FORKLIFT, ...equipment }],
  deliveries: [
    {
      id: "00000000-0000-4000-8000-000000000005",
      organization_id: ORG,
      delivery_number: "QA-ENT-001",
      type: "delivery",
      status: "scheduled",
      forklift_id: FORKLIFT,
      forklifts: equipment,
      scheduled_date: "2026-10-21",
      scheduled_time: "10:00",
      address: "Calle ficticia 123, instalación ficticia QA",
      driver_name: "QA Operador ficticio",
      booking_id: BOOKING,
      historical_reconciliation: null,
    },
  ],
  return_inspections: [
    {
      id: "00000000-0000-4000-8000-000000000006",
      inspection_number: "QA-DEV-001",
      forklift_id: FORKLIFT,
      forklifts: equipment,
      booking_id: BOOKING,
      bookings: booking,
      inspected_at: "2026-10-20T12:00:00Z",
      condition: "good",
      hours_reading: 100,
      notes: "Fixture local QA",
    },
  ],
  // DeliveryFormDialog mounts this read even when the dispatcher cannot write.
  drivers: [
    {
      id: "00000000-0000-4000-8000-000000000007",
      name: "QA Operador ficticio",
      is_active: true,
    },
  ],
  organization_customers: [],
  profiles: [],
  notifications: [],
  user_preferences: [],
};

// Portal rows are synthetic and read-only. No live customer or fiscal data.
export const portalInvoices = [1, 2].map((n) => ({
  id: `00000000-0000-4000-8000-00000000001${n}`,
  invoice_number: `QA-FAC-00${n}`,
  status: "paid",
  issued_at: "2026-10-01",
  due_date: "2026-10-31",
  total: 1160,
  subtotal: 1000,
  tax_rate: 16,
  tax_amount: 160,
  moneda: n === 1 ? "MXN" : "USD",
  paid_amount: 1160,
  balance: 0,
  cfdi_uuid: null,
  line_items: [],
}));
export const portalQuotes = [1, 2].map((n) => ({
  id: `00000000-0000-4000-8000-00000000002${n}`,
  quote_number: `QA-COT-00${n}`,
  status: "accepted",
  created_at: "2026-10-01T12:00:00Z",
  valid_until: n === 1 ? "2026-10-31" : null,
  total: 1160,
  subtotal: 1000,
  tax_rate: 16,
  tax_amount: 160,
  currency: n === 1 ? "MXN" : "USD",
  accepted_at: null,
  line_items: [],
}));
const portalRows: Record<string, unknown[]> = {
  user_roles: [{ role: "customer", user_id: USER }],
  role_permissions: [],
  quotes: portalQuotes,
  payments: [],
};

// Invoice review uses the same real app and fail-closed transport as mobile QA.
// All identity and fiscal values below are deliberately synthetic.
export const invoiceCustomerName = "QA Cliente ficticio para revisión de factura";
const invoiceRows: Record<string, unknown[]> = {
  user_roles: [{ role: "admin", user_id: USER }],
  role_permissions: [
    { role: "admin", module: "Facturas", access_level: "full" },
  ],
  organization_customers: [{
    organization_id: ORG,
    status: "active",
    alias: invoiceCustomerName,
    razon_social: invoiceCustomerName,
    rfc: "AAA010101AAA",
    regimen_fiscal: "601",
    uso_cfdi: "G03",
    domicilio_fiscal_cp: "64000",
    tax_rate: 16,
    customers: {
      id: "00000000-0000-4000-8000-000000000031",
      name: invoiceCustomerName,
      company: invoiceCustomerName,
      rfc: "AAA010101AAA",
      created_by_organization_id: ORG,
    },
  }],
  bookings: [],
  forklifts: [],
  invoices: [],
  invoice_bookings: [],
  booking_extensions: [],
  return_inspections: [],
  profiles: [],
  notifications: [],
  user_preferences: [],
};

// Resolve generated IDs from this exact compiled artifact, never hard-code a
// hash or inject application internals. Only the allowed read server functions
// are mocked; an unexpected server function fails closed.
function serverFunctionIds(profile: OfflineProfile): Map<string, unknown> {
  const files = readdirSync("dist/server/_ssr").filter((f) =>
    /^server-.*\.mjs$/.test(f),
  );
  const source = files
    .map((f) => readFileSync(`dist/server/_ssr/${f}`, "utf8"))
    .join("\n");
  const payloads: Record<string, unknown> = {
    getOrganizationContext: {
      context: {
        status: "ready",
        organizationId: ORG,
        memberType: profile === "portal" ? "portal" : "internal",
        customerId:
          profile === "portal" ? "00000000-0000-4000-8000-000000000010" : null,
      },
      errorCode: null,
    },
    getPlatformOperatorStatusFn: { isOperator: false },
  };
  if (profile === "invoice") {
    payloads.getIssuerBranding = {
      errorCode: null,
      result: {
        status: "ready",
        branding: {
          razon_social: "QA Empresa ficticia",
          rfc: "AAA010101AAA",
          regimen_fiscal: "601",
          lugar_expedicion: "64000",
        },
      },
    };
  }
  const result = new Map<string, unknown>();
  for (const [name, payload] of Object.entries(payloads)) {
    const id = source.match(
      new RegExp(
        `"([a-f0-9]+)": \\{\\s*functionName: "${name}_createServerFn_handler"`,
      ),
    )?.[1];
    if (!id) throw new Error(`Missing compiled read server function: ${name}`);
    result.set(id, { result: payload, context: {} });
  }
  return result;
}

export async function installOfflineDispatcher(
  context: BrowserContext,
  origin: string,
  authenticated = true,
  profile: OfflineProfile = "dispatcher",
) {
  expect(["localhost", "127.0.0.1", "[::1]"]).toContain(
    new URL(origin).hostname,
  );
  const functions = authenticated
    ? serverFunctionIds(profile)
    : new Map<string, unknown>();
  const activeRows = profile === "booking-list" ? { ...rows, bookings: bookingListFixtures } : profile === "portal" ? portalRows : profile === "invoice-list"
    ? { ...invoiceRows, invoices: invoiceListFixtures } : profile === "invoice" ? invoiceRows : rows;
  const unexpected: string[] = [];
  const observed = new Set<string>();
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const user = {
    id: USER,
    aud: "authenticated",
    role: "authenticated",
    email: `${profile}@example.invalid`,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const session = {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: USER, aud: "authenticated", role: "authenticated", iat: now, exp: now + 3600, amr: [{ method: "password", timestamp: now }] })}.synthetic-test-signature`,
    refresh_token: "synthetic-test-refresh",
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: "bearer",
    user,
  };
  if (authenticated)
    await context.addInitScript(
      ({ origin: target, session: data }) => {
        if (location.origin === target)
          localStorage.setItem("sb-127-auth-token", JSON.stringify(data));
      },
      { origin, session },
    );
  // No live realtime connections either.
  await context.routeWebSocket("**/*", (socket) => socket.close());
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const cors = {
      "access-control-allow-origin": origin,
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "GET, POST, HEAD, OPTIONS",
      "access-control-expose-headers": "content-range",
    };
    const json = (value: unknown) =>
      route.fulfill({
        status: 200,
        headers: cors,
        contentType: "application/json",
        body: JSON.stringify(value),
      });
    const reject = () => {
      unexpected.push(`${method} ${url.pathname}`);
      return route.abort();
    };
    if (url.origin === origin) {
      if (
        request.headers()["x-tsr-serverfn"] === "true" ||
        url.pathname.includes("_serverFn")
      ) {
        const id = url.pathname.split("/").pop()!;
        if (method !== "GET" || !functions.has(id)) return reject();
        observed.add(id);
        return json(functions.get(id));
      }
      if (method !== "GET") return reject();
      // Do not let a local redirect bypass the external-network guard.
      try {
        const response = await route.fetch({ maxRedirects: 0 });
        if (response.status() >= 300 && response.status() < 400) return reject();
        return route.fulfill({ response });
      } catch {
        return route.abort().catch(() => {});
      }
    }
    if (url.origin !== BACKEND) return route.abort();
    if (method === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === "/auth/v1/user" && method === "GET") return json(user);
    const rpc = url.pathname.replace("/rest/v1/rpc/", "");
    if (url.pathname === "/rest/v1/rpc/get_global_search" && method === "POST") {
      if (!authenticated || profile !== "dispatcher") return reject();
      const input = request.postDataJSON();
      const sections = input?.p_sections;
      const allowedSections = ["customers", "bookings", "deliveries", "returns"];
      const query = input?.p_query;
      if (
        input?.p_expected_organization_id !== ORG ||
        typeof query !== "string" ||
        query !== query.trim().toLowerCase() ||
        query.length < 2 ||
        query.length > 256 ||
        !Array.isArray(sections) ||
        sections.length !== allowedSections.length ||
        !allowedSections.every((section) => sections.includes(section))
      ) {
        return reject();
      }
      observed.add(rpc);
      return json({
        invoices: [],
        quotes: [],
        customers: [],
        bookings: [],
        deliveries: [],
        returns: [],
      });
    }
    if (url.pathname === "/rest/v1/rpc/get_deliveries_page" && method === "POST") {
      if (!authenticated) return reject();
      const input = request.postDataJSON() as {
        p_expected_organization_id?: string;
        p_search?: string | null;
        p_type?: string;
        p_status?: string;
        p_history?: string;
      };
      if (input?.p_expected_organization_id !== ORG) return reject();
      const needle = input.p_search?.trim().toLowerCase() ?? "";
      const all = (activeRows.deliveries ?? []) as Array<{
        delivery_number: string;
        driver_name: string | null;
        address: string | null;
        type: string;
        status: string;
        forklifts: { name: string } | null;
      }>;
      const items = input.p_history === "reconciled"
        ? []
        : all.filter((row) =>
            (!input.p_type || input.p_type === "all" || row.type === input.p_type) &&
            (!input.p_status || input.p_status === "all" || row.status === input.p_status) &&
            (!needle || `${row.delivery_number} ${row.driver_name ?? ""} ${row.address ?? ""} ${row.forklifts?.name ?? ""}`.toLowerCase().includes(needle))
          );
      observed.add(rpc);
      observed.add("deliveries");
      return json({ items, totalCount: items.length, overdueCount: 0, pageIndex: 0, today: "2026-10-20" });
    }
    const readRpcs: Record<string, unknown> = {
      get_organization_display_name: "QA Empresa ficticia móvil",
      get_public_branding: [{ razon_social: "QA Empresa ficticia móvil" }],
      get_sidebar_badge_counts: {},
      get_effective_exchange_rate: [{
        series_id: "SF60653",
        currency: "USD",
        rate_date: "2026-10-01",
        rate: 18.5,
        source: "banxico",
        fetched_at: "2026-10-01T18:30:00Z",
      }],
    };
    if (profile === "invoice") {
      // This RPC only previews the number; it never reserves/increments it.
      readRpcs.peek_next_draft_invoice_number = "QA-FAC-001";
      if (url.pathname === "/rest/v1/rpc/get_invoice_booking_candidate_page" && method === "POST") {
        const input = request.postDataJSON();
        if (input?.p_expected_organization_id !== ORG || input.p_page !== 0 || input.p_page_size !== 50 ||
          input.p_search !== "" || (input.p_customer_id ?? null) !== null || input.p_include_e2e !== false ||
          !Array.isArray(input.p_linked_ids) || input.p_linked_ids.length !== 0) return reject();
        observed.add(rpc);
        return json({ rows: [], linked: [], hasMore: false, pageIndex: 0 });
      }
    }
    if (profile === "portal" && method === "POST") {
      if (rpc === "get_portal_invoices_page") {
        const input = request.postDataJSON();
        if (
          input.p_offset !== 0 ||
          input.p_page_size !== 25 ||
          input.p_only_balance !== false
        )
          return reject();
        observed.add(rpc);
        return json({
          rows: portalInvoices,
          total_count: portalInvoices.length,
        });
      }
      if (rpc === "get_portal_invoice") {
        const invoice = portalInvoices.find(
          (row) => row.id === request.postDataJSON().p_invoice_id,
        );
        if (!invoice) return reject();
        observed.add(rpc);
        return json([invoice]);
      }
    }
    if (
      url.pathname.startsWith("/rest/v1/rpc/") &&
      rpc in readRpcs &&
      ["GET", "POST"].includes(method)
    )
      return json(readRpcs[rpc]);
    if (
      url.pathname.startsWith("/rest/v1/") &&
      ["GET", "HEAD"].includes(method) &&
      !url.pathname.includes("/rpc/")
    ) {
      const table = url.pathname.split("/").pop()!;
      observed.add(table);
      // Unknown table reads are surfaced, not silently treated as empty success.
      if (!(table in activeRows)) return reject();
      let result = activeRows[table];
      if (profile === "booking-list" && table === "bookings" && url.searchParams.has("start_date")) {
        const from = url.searchParams.get("start_date")?.replace(/^gte\./, "") ?? "";
        const statuses = url.searchParams.getAll("status");
        const order = url.searchParams.get("order") ?? "";
        const limit = url.searchParams.get("limit") ?? "";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(from) ||
          !statuses.some((value) => value === "eq.confirmed" || value === "in.(confirmed)") ||
          !/^start_date\.asc(?:\.nullslast)?,id\.asc$/.test(order) || !/^\d+$/.test(limit)) return reject();
        const status = statuses.find((value) => value.startsWith("eq."))?.slice(3);
        result = bookingListFixtures.filter((row) => row.start_date >= from && row.status === "confirmed" && (!status || row.status === status))
          .sort((a, b) => a.start_date.localeCompare(b.start_date));
      }
      if (profile === "invoice-list" && table === "invoices") {
        const ors = url.searchParams.getAll("or");
        if (url.searchParams.get("cfdi_status") === "eq.stamped") {
          if (!ors.includes("(cancellation_status.is.null,cancellation_status.not.in.(accepted,pending))")) return reject();
          result = invoiceListFixtures.filter((row) => row.cfdi_status === "stamped" && !["accepted", "pending"].includes(row.cancellation_status ?? ""));
        } else if (url.searchParams.get("cancellation_status") === "eq.pending") {
          if (!ors.includes("(cfdi_status.is.null,cfdi_status.neq.cancelled)")) return reject();
          result = invoiceListFixtures.filter((row) => row.cancellation_status === "pending" && row.cfdi_status !== "cancelled");
        } else if (ors.includes("(cfdi_status.eq.cancelled,cancellation_status.eq.accepted)")) {
          result = invoiceListFixtures.filter((row) => row.cfdi_status === "cancelled" || row.cancellation_status === "accepted");
        } else if (url.searchParams.has("cfdi_status") || url.searchParams.has("cancellation_status") || ors.some((value) => /cfdi_status|cancellation_status/.test(value))) {
          return reject();
        }
      }
      if (
        profile === "portal" &&
        table === "quotes" &&
        url.searchParams.has("id")
      ) {
        const id = url.searchParams.get("id")?.replace(/^eq\./, "");
        result = portalQuotes.filter((row) => row.id === id);
        if (result.length !== 1) return reject();
      }
      const wantCount = method === "HEAD" || request.headers().prefer?.includes("count=exact");
      const contentRange = result.length ? `0-${result.length - 1}/${result.length}` : "*/0";
      const headers = wantCount ? { ...cors, "content-range": contentRange } : cors;
      if (method === "HEAD") {
        return route.fulfill({ status: 200, headers, contentType: "application/json", body: "" });
      }
      return route.fulfill({
        status: 200,
        headers,
        contentType: "application/json",
        body: JSON.stringify(
          request.headers().accept?.includes("vnd.pgrst.object")
            ? (result[0] ?? null)
            : result,
        ),
      });
    }
    return reject();
  });
  return { unexpected, observed, bookingId: BOOKING };
}
