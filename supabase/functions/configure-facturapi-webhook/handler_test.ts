import { assertEquals } from "@std/assert";
import type { SupabaseLike } from "../_shared/types.ts";
import { handleConfigureFacturapiWebhook } from "./handler.ts";

const org = "00000000-0000-4000-8000-000000000091";
const webhookId = "test-hook-91";
const receiverUrl =
  "https://staging.example.test/functions/v1/facturapi-webhook";
const providerRecord = {
  id: webhookId,
  organization: "provider-org-fixture",
  status: "enabled",
  url: receiverUrl,
  livemode: false,
  enabled_events: [
    "invoice.status_updated",
    "invoice.cancellation_status_updated",
  ],
  secret: "fixture-signature-secret",
};

function harness(
  provider: unknown = providerRecord,
  role = "admin",
  testOnly = true,
) {
  const writes: unknown[] = [];
  const reads: Array<
    { table: string; cols: string; filters: Record<string, unknown> }
  > = [];
  const lookedUp: Array<{ key: string; id: string }> = [];
  const admin = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const query = {
        select(cols: string) {
          reads.push({ table, cols, filters });
          return query;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return query;
        },
        neq(col: string, val: unknown) {
          filters[col + ":neq"] = val;
          return query;
        },
        limit() {
          return query;
        },
        maybeSingle() {
          if (table === "profiles") {
            return Promise.resolve({ data: { is_active: true }, error: null });
          }
          if (table !== "billing_secrets") {
            throw new Error("Unexpected single query " + table);
          }
          return Promise.resolve({
            data: filters["organization_id:neq"] ? null : {
              facturapi_test_key: "sk_test_fixture",
              facturapi_live_key: "sk_live_fixture",
            },
            error: null,
          });
        },
        then(resolve: (result: { data: unknown; error: null }) => unknown) {
          const rows: Record<string, unknown> = {
            user_roles: [{ role }],
            organization_memberships: [{
              organization_id: org,
              member_type: "internal",
            }],
            organizations: [{ is_active: true }],
            facturapi_webhook_settings: [{
              mode: "test",
              webhook_id: webhookId,
            }],
          };
          return Promise.resolve(resolve({ data: rows[table], error: null }));
        },
        upsert(payload: unknown) {
          if (table !== "facturapi_webhook_settings") {
            throw new Error("Unexpected write");
          }
          writes.push(payload);
          return Promise.resolve({ error: null });
        },
      };
      return query;
    },
  };
  const invoke = (body: Record<string, unknown>) =>
    handleConfigureFacturapiWebhook(
      new Request("https://staging.example.test/configure", {
        method: "POST",
        headers: { Authorization: "Bearer fixture" },
        body: JSON.stringify(body),
      }),
      {
        createCallerClient: () => ({
          auth: {
            getClaims: () =>
              Promise.resolve({
                data: { claims: { sub: "admin-fixture" } },
                error: null,
              }),
          },
        }),
        createServiceClient: () => admin as unknown as SupabaseLike,
        env: (k) =>
          ({
            FACTURAPI_WEBHOOK_TEST_ONLY: String(testOnly),
            FACTURAPI_WEBHOOK_PUBLIC_URL: receiverUrl,
          } as Record<string, string>)[k],
        retrieveWebhook: (key, id) => {
          lookedUp.push({ key, id });
          return Promise.resolve(provider);
        },
      },
    );
  return { invoke, writes, reads, lookedUp };
}

Deno.test("configure webhook returns only IDs, the endpoint, and the mode restriction", async () => {
  const h = harness();
  const response = await h.invoke({
    action: "status",
    organization_id: "untrusted",
  });
  assertEquals(response.status, 200);
  assertEquals(await response.json(), {
    receiver_url: receiverUrl,
    test_only: true,
    webhook_ids: { test: webhookId },
  });
  assertEquals(
    h.reads.find((r) => r.table === "facturapi_webhook_settings")?.filters,
    { organization_id: org },
  );
  assertEquals(h.lookedUp, []);
  assertEquals(h.writes, []);
});

Deno.test("connect Test uses the tenant key and saves the provider secret only server-side", async () => {
  const h = harness();
  const response = await h.invoke({
    action: "connect",
    mode: "test",
    webhook_id: webhookId,
    organization_id: "untrusted",
  });
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { ok: true });
  assertEquals(h.lookedUp, [{ key: "sk_test_fixture", id: webhookId }]);
  assertEquals(h.writes, [{
    organization_id: org,
    mode: "test",
    facturapi_organization_id: providerRecord.organization,
    webhook_id: webhookId,
    signing_secret: providerRecord.secret,
  }]);
});

Deno.test("Test-only staging and normal user access fail before provider requests", async () => {
  const live = harness();
  const response = await live.invoke({
    action: "connect",
    mode: "live",
    webhook_id: webhookId,
  });
  assertEquals(response.status, 403);
  assertEquals(live.lookedUp, []);
  const sales = harness(providerRecord, "ventas");
  assertEquals((await sales.invoke({ action: "status" })).status, 403);
  assertEquals(
    sales.reads.some((r) => r.table === "facturapi_webhook_settings"),
    false,
  );
});

Deno.test("connect accepts a legacy Live subscription to all events", async () => {
  const h = harness(
    {
      ...providerRecord,
      livemode: true,
      enabled_events: ["*"],
    },
    "admin",
    false,
  );
  const response = await h.invoke({
    action: "connect",
    mode: "live",
    webhook_id: webhookId,
  });
  assertEquals(response.status, 200);
  assertEquals(h.lookedUp, [{ key: "sk_live_fixture", id: webhookId }]);
  assertEquals(h.writes, [{
    organization_id: org,
    mode: "live",
    facturapi_organization_id: providerRecord.organization,
    webhook_id: webhookId,
    signing_secret: providerRecord.secret,
  }]);
});

Deno.test("connect accepts the dashboard signing secret when Live retrieval omits it", async () => {
  const signingSecret = "dashboard-signature-fixture";
  const h = harness(
    {
      ...providerRecord,
      livemode: true,
      secret: undefined,
    },
    "admin",
    false,
  );
  const response = await h.invoke({
    action: "connect",
    mode: "live",
    webhook_id: webhookId,
    signing_secret: signingSecret,
    organization_id: "untrusted",
  });
  assertEquals(response.status, 200);
  assertEquals(await response.json(), { ok: true });
  assertEquals(h.lookedUp, [{ key: "sk_live_fixture", id: webhookId }]);
  assertEquals(h.writes, [{
    organization_id: org,
    mode: "live",
    facturapi_organization_id: providerRecord.organization,
    webhook_id: webhookId,
    signing_secret: signingSecret,
  }]);
});

Deno.test("connect prefers the secret returned by Facturapi over a supplied one", async () => {
  const h = harness();
  const response = await h.invoke({
    action: "connect",
    mode: "test",
    webhook_id: webhookId,
    signing_secret: "other-dashboard-signature-fixture",
  });
  assertEquals(response.status, 200);
  assertEquals(
    (h.writes[0] as { signing_secret: string }).signing_secret,
    providerRecord.secret,
  );
});

Deno.test("connect rejects API keys, masked values and invalid input as signing secrets", async () => {
  const h = harness({ ...providerRecord, secret: undefined });
  for (
    const invalid of [
      "sk_live_fixture",
      "sk_test_fixture",
      "****",
      "••••",
      "",
      " ",
      "x".repeat(1025),
      123,
    ]
  ) {
    const response = await h.invoke({
      action: "connect",
      mode: "test",
      webhook_id: webhookId,
      signing_secret: invalid,
    });
    assertEquals(response.status, 422);
    const body = await response.json();
    assertEquals(body.code, "FACTURAPI_WEBHOOK_SECRET_INVALID");
    assertEquals(Object.keys(body).sort(), ["code", "error"]);
  }
  assertEquals(h.writes, []);
});

const rejectionCases = [
  ["RESPONSE_INVALID", { id: "wrong-id" }],
  ["RESPONSE_INVALID", { organization: undefined }],
  ["RESPONSE_INVALID", { enabled_events: "*" }],
  ["MODE_MISMATCH", { livemode: true, enabled_events: ["*"] }],
  ["URL_MISMATCH", {
    url: "https://elsewhere.example.test",
    enabled_events: ["*"],
  }],
  ["DISABLED", { status: "disabled", enabled_events: ["*"] }],
  ["EVENTS_MISSING", { enabled_events: ["invoice.status_updated"] }],
  ["SECRET_UNAVAILABLE", { secret: undefined, enabled_events: ["*"] }],
  ["SECRET_UNAVAILABLE", { secret: "x".repeat(1025) }],
] as const;

for (const [code, changed] of rejectionCases) {
  Deno.test(`connect reports ${code} without writing or exposing provider data (${Object.keys(changed)[0]})`, async () => {
    const h = harness({ ...providerRecord, ...changed });
    const response = await h.invoke({
      action: "connect",
      mode: "test",
      webhook_id: webhookId,
    });
    assertEquals(response.status, 422);
    const body = await response.json();
    assertEquals(body.code, `FACTURAPI_WEBHOOK_${code}`);
    assertEquals(Object.keys(body).sort(), ["code", "error"]);
    assertEquals(typeof body.error, "string");
    assertEquals(body.error.includes(providerRecord.secret), false);
    assertEquals(h.writes, []);
  });
}

Deno.test("a supplied secret never bypasses provider metadata or administration checks", async () => {
  const input = {
    action: "connect",
    mode: "test",
    webhook_id: webhookId,
    signing_secret: "dashboard-signature-fixture",
  };
  for (const [code, changed] of rejectionCases) {
    if (code === "SECRET_UNAVAILABLE") continue;
    const h = harness({ ...providerRecord, ...changed, secret: undefined });
    const response = await h.invoke(input);
    assertEquals(response.status, 422);
    assertEquals((await response.json()).code, `FACTURAPI_WEBHOOK_${code}`);
    assertEquals(h.writes, []);
  }
  const normalUser = harness(providerRecord, "ventas");
  assertEquals((await normalUser.invoke(input)).status, 403);
  assertEquals(normalUser.lookedUp, []);
  assertEquals(normalUser.writes, []);
});

Deno.test("configure webhook captures 502 retrieve error with verified identity", async () => {
  const identities: Array<Record<string, unknown>> = [];
  const captures: Array<{ status?: number; stage?: string }> = [];
  const admin = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const query = {
        select() {
          return query;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return query;
        },
        neq(col: string, val: unknown) {
          filters[col + ":neq"] = val;
          return query;
        },
        limit() {
          return query;
        },
        maybeSingle() {
          if (table === "profiles") {
            return Promise.resolve({ data: { is_active: true }, error: null });
          }
          return Promise.resolve({
            data: filters["organization_id:neq"] ? null : {
              facturapi_test_key: "sk_test_fixture",
              facturapi_live_key: "sk_live_fixture",
            },
            error: null,
          });
        },
        then(resolve: (result: { data: unknown; error: null }) => unknown) {
          const rows: Record<string, unknown> = {
            user_roles: [{ role: "admin" }],
            organization_memberships: [{
              organization_id: org,
              member_type: "internal",
            }],
            organizations: [{ is_active: true }],
          };
          return Promise.resolve(resolve({ data: rows[table], error: null }));
        },
      };
      return query;
    },
  };
  const response = await handleConfigureFacturapiWebhook(
    new Request("https://staging.example.test/configure", {
      method: "POST",
      headers: { Authorization: "Bearer fixture" },
      body: JSON.stringify({
        action: "connect",
        mode: "test",
        webhook_id: webhookId,
      }),
    }),
    {
      createCallerClient: () => ({
        auth: {
          getClaims: () =>
            Promise.resolve({
              data: { claims: { sub: "admin-fixture" } },
              error: null,
            }),
        },
      }),
      createServiceClient: () => admin as unknown as SupabaseLike,
      env: (k) =>
        ({
          FACTURAPI_WEBHOOK_TEST_ONLY: "true",
          FACTURAPI_WEBHOOK_PUBLIC_URL: receiverUrl,
        } as Record<string, string>)[k],
      retrieveWebhook: () => Promise.reject(new Error("pac down")),
      diagnostics: {
        identify: (id) => identities.push({ ...id }),
        capture: (_err, status, stage) => captures.push({ status, stage }),
      },
    },
  );
  assertEquals(response.status, 502);
  assertEquals(identities, [
    { userId: "admin-fixture", role: "admin" },
    { userId: "admin-fixture", role: "admin", organizationId: org },
  ]);
  assertEquals(captures, [{
    status: 502,
    stage: "configure_webhook_retrieve",
  }]);
});
