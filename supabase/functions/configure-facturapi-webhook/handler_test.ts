import { assertEquals, assertStringIncludes } from "@std/assert";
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

function harness(provider = providerRecord, role = "admin") {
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
            data: filters["organization_id:neq"]
              ? null
              : { facturapi_test_key: "sk_test_fixture" },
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
            FACTURAPI_WEBHOOK_TEST_ONLY: "true",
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

Deno.test("connect rejects mismatched URL, environment, missing event and disabled subscription", async () => {
  for (
    const changed of [
      { url: "https://elsewhere.example.test" },
      { livemode: true },
      { enabled_events: ["invoice.status_updated"] },
      { status: "disabled" },
    ]
  ) {
    const h = harness({ ...providerRecord, ...changed });
    const response = await h.invoke({
      action: "connect",
      mode: "test",
      webhook_id: webhookId,
    });
    assertEquals(response.status, 422);
    assertStringIncludes(await response.text(), "ambiente");
    assertEquals(h.writes, []);
  }
});
