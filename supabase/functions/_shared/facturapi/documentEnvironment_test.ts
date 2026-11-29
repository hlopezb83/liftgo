import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { FacturapiError, type FacturapiMode } from "./client.ts";
import {
  createDocumentFacturapiResolver,
  type FacturapiDocumentIdentity,
  loadDocumentRetryFacturapiConfig,
  pinFacturapiAttemptMode,
  resolveRelatedInvoiceFacturapiConfig,
} from "./documentEnvironment.ts";
import { buildSupabaseMock } from "../test/supabaseClientMock.ts";
import { facturapiOk, installFacturapiMock } from "../test/facturapiMock.ts";
import { fiscalConfigFingerprint } from "./retryContext.ts";

const identity: FacturapiDocumentIdentity = {
  mode: null,
  documentId: "local-1",
  providerId: "pac-1",
  uuid: "F1CA0F1D-E0A2-4CBF-8745-D9C4C6815046",
  type: "E",
};

function fixture(lookup: (key: string, id: string) => Promise<unknown>) {
  const modes: FacturapiMode[] = [];
  const queries: unknown[][] = [];
  return {
    modes,
    queries,
    resolve: createDocumentFacturapiResolver({
      organizationId: "org-fiscal",
      admin: {
        from() {
          throw new Error("unexpected database access");
        },
      },
      env: () => undefined,
    }, {
      load: ({ modeOverride, organizationId }) => {
        assertEquals(organizationId, "org-fiscal");
        if (modeOverride !== "test" && modeOverride !== "live") {
          throw new Error("must request a fixed environment");
        }
        modes.push(modeOverride);
        return Promise.resolve({
          ok: true,
          mode: modeOverride,
          apiKey: "fixture_" + modeOverride,
        });
      },
      lookup: (key, id) => {
        queries.push([key, id]);
        return lookup(key, id);
      },
    }),
  };
}

function pacRecord(key: string, overrides: Record<string, unknown> = {}) {
  return {
    id: identity.providerId,
    uuid: String(identity.uuid).toLowerCase(),
    type: identity.type,
    status: "valid",
    livemode: key.endsWith("live"),
    ...overrides,
  };
}

function pacError(status: number) {
  return Object.assign(Object.create(FacturapiError.prototype), { status });
}

Deno.test("document config uses only the stored mode, cached per organization batch", async () => {
  const f = fixture(() => {
    throw new Error("unexpected proxy");
  });
  for (let i = 0; i < 2; i++) {
    const result = await f.resolve({ ...identity, mode: "test" });
    assertEquals(result, { ok: true, apiKey: "fixture_test", mode: "test" });
  }
  assertEquals(f.modes, ["test"]);
  assertEquals(f.queries, []);
});

Deno.test("legacy provider ID and UUID mapped uniquely to Test", async () => {
  const f = fixture((key) =>
    key === "fixture_test"
      ? Promise.resolve(pacRecord(key))
      : Promise.reject(pacError(404))
  );
  const result = await f.resolve(identity);
  assertEquals(result, { ok: true, apiKey: "fixture_test", mode: "test" });
  assertEquals(f.queries, [["fixture_test", "pac-1"], [
    "fixture_live",
    "pac-1",
  ]]);
});

Deno.test("a pending legacy REP with no UUID requires the exact local ID", async () => {
  const f = fixture((key) =>
    key === "fixture_live"
      ? Promise.resolve(
        pacRecord(key, { type: "P", uuid: null, external_id: "local-1" }),
      )
      : Promise.reject(pacError(404))
  );
  const result = await f.resolve({ ...identity, uuid: null, type: "P" });
  assertEquals(result, { ok: true, apiKey: "fixture_live", mode: "live" });
});

Deno.test("ambiguous, mismatched and unavailable legacy lookups do not select a key", async () => {
  const ambiguous = fixture((key) => Promise.resolve(pacRecord(key)));
  const mismatch = fixture((key) =>
    Promise.resolve(
      pacRecord(key, key === "fixture_live" ? { livemode: false } : {}),
    )
  );
  const draft = fixture((key) =>
    key === "fixture_test"
      ? Promise.resolve(pacRecord(key, { status: "draft" }))
      : Promise.reject(pacError(404))
  );
  const unavailable = fixture((key) =>
    key === "fixture_test"
      ? Promise.resolve(pacRecord(key))
      : Promise.reject(pacError(503))
  );
  for (
    const [resolver, status] of [
      [ambiguous.resolve, 412],
      [mismatch.resolve, 412],
      [draft.resolve, 412],
      [unavailable.resolve, 503],
    ] as const
  ) {
    const result = await resolver(identity);
    assertEquals(result.ok, false);
    if (!result.ok) assertEquals(result.status, status);
  }
});

Deno.test("legacy rows with no provider ID and rows with invalid mode never query Facturapi", async () => {
  const f = fixture(() => {
    throw new Error("unexpected proxy");
  });
  const unbound = await f.resolve({ ...identity, providerId: null });
  const invalid = await f.resolve({ ...identity, mode: "staging" });
  assertEquals([unbound.ok, invalid.ok], [false, false]);
  assertEquals(f.modes, []);
  assertEquals(f.queries, []);
});

Deno.test("queued legacy cancellation verifies the lease and compares the historical key fingerprint", async () => {
  const queueId = "11111111-1111-4111-8111-111111111111";
  const organizationId = "org-fiscal";
  const keys = {
    facturapi_test_key: "sk_test_fixture",
    facturapi_live_key: "sk_live_fixture",
  };
  const job = {
    organization_id: organizationId,
    document_id: identity.documentId,
    operation: "cancel_nc",
    mode_at_enqueue: "test",
    key_fingerprint: await fiscalConfigFingerprint(
      "test",
      keys.facturapi_test_key,
    ),
    config_source: "attempt",
    removed: false,
  };
  const reads: string[] = [];
  const { client } = buildSupabaseMock({
    selectsByFilter: {
      company_settings: () => {
        throw new Error("must not read the active mode");
      },
      billing_secrets: (filters) => ({
        data: filters.length === 1 ? keys : null,
        error: null,
      }),
      cfdi_retry_queue: () => {
        reads.push("lease");
        return { data: { id: queueId }, error: null };
      },
      platform_fiscal_jobs: () => {
        reads.push("job");
        return { data: job, error: null };
      },
    },
  });
  const mock = installFacturapiMock({
    "/invoices/pac-1": (request) => {
      const key = request.headers.get("Authorization")?.replace("Bearer ", "");
      assertEquals(request.method, "GET");
      reads.push("pac");
      return key === keys.facturapi_test_key
        ? facturapiOk(pacRecord(key))
        : new Response('{"message":"not found"}', {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
    },
  });
  const input = {
    admin: client,
    organizationId,
    env: () => undefined,
    body: { retry_queue: { id: queueId, token: "2026-11-29T12:00:00Z" } },
    isServiceRole: true,
    documentId: identity.documentId,
    operation: "cancel_nc",
    document: identity,
  };
  try {
    const forbidden = await loadDocumentRetryFacturapiConfig({
      ...input,
      isServiceRole: false,
    });
    assertEquals(forbidden.ok, false);
    if (!forbidden.ok) assertEquals(forbidden.status, 403);
    assertEquals(reads, []);
    assertEquals(await loadDocumentRetryFacturapiConfig(input), {
      ok: true,
      mode: "test",
      apiKey: keys.facturapi_test_key,
    });
    assertEquals(reads, ["lease", "pac", "pac", "lease", "job"]);
  } finally {
    mock.restore();
  }
});

Deno.test("issuance pins the environment under the organization and unreleased claim", async () => {
  const { client, updates } = buildSupabaseMock({
    updatesSeq: { payments: [{ data: { id: "rep-1" }, error: null }] },
  });
  const options = {
    admin: client,
    table: "payments",
    documentId: "rep-1",
    organizationId: "org-fiscal",
    mode: "test",
  } as const;
  assertEquals(
    await pinFacturapiAttemptMode({ ...options, previousMode: "live" }),
    false,
  );
  assertEquals(updates, []);
  assertEquals(
    await pinFacturapiAttemptMode({ ...options, previousMode: null }),
    true,
  );
  assertEquals(updates, [{
    table: "payments",
    patch: { rep_facturapi_env: "test" },
    filters: [
      { col: "id", val: "rep-1" },
      { col: "organization_id", val: "org-fiscal" },
      { col: "rep_cfdi_status", val: "stamping" },
      { col: "rep_facturapi_id", val: null },
      { col: "rep_cfdi_uuid", val: null },
      { col: "rep_facturapi_env", val: null },
    ],
  }]);
});

Deno.test("new NC or REP uses the verified parent invoice mode despite current company settings", async () => {
  const { client } = buildSupabaseMock({
    selectsByFilter: {
      company_settings: () => {
        throw new Error("must not read the active mode");
      },
      billing_secrets: (filters) => ({
        data: filters.length === 1
          ? {
            facturapi_test_key: "sk_test_fixture",
            facturapi_live_key: "sk_live_fixture",
          }
          : null,
        error: null,
      }),
    },
  });
  const input = {
    admin: client,
    organizationId: "org-fiscal",
    env: () => undefined,
  };
  const source = {
    organization_id: "org-fiscal",
    facturapi_env: "test",
    facturapi_invoice_id: identity.providerId,
    cfdi_uuid: identity.uuid,
  };
  assertEquals(
    await resolveRelatedInvoiceFacturapiConfig(
      input,
      source,
      "inv-parent",
      null,
    ),
    { ok: true, apiKey: "sk_test_fixture", mode: "test" },
  );
  const conflict = await resolveRelatedInvoiceFacturapiConfig(
    input,
    source,
    "inv-parent",
    "live",
  );
  assertEquals(conflict.ok, false);
  if (!conflict.ok) {
    assertEquals(conflict.code, "FACTURAPI_DOCUMENT_ENV_UNVERIFIED");
  }
  const cross = await resolveRelatedInvoiceFacturapiConfig(
    input,
    { ...source, organization_id: "other-org" },
    "inv-parent",
    null,
  );
  assertEquals(cross.ok, false);
});
