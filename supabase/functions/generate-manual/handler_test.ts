import { assertEquals } from "@std/assert";
import { AiGatewayError } from "../_shared/ai.ts";
import { type GenerateManualDeps, handleGenerateManual } from "./handler.ts";
import type { ManualClientLike } from "./manual.ts";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

function makeReq(method = "POST"): Request {
  return new Request("https://example.invalid/generate-manual", {
    method,
    headers: { Origin: "http://localhost:8080" },
  });
}

function makeDeps(
  overrides: Partial<GenerateManualDeps<ManualClientLike>> = {},
): GenerateManualDeps<ManualClientLike> {
  const stubClient: ManualClientLike = { from: () => ({}) };
  return {
    requireAdmin: () =>
      Promise.resolve({
        ok: true as const,
        userId: USER_ID,
        role: "admin",
        adminClient: stubClient,
      }),
    enforceRateLimit: () => Promise.resolve(null),
    resolveCallerOrganization: () =>
      Promise.resolve({
        ok: true as const,
        organizationId: ORG_ID,
        callerOrganizationId: ORG_ID,
      }),
    aiChatCompletion: () =>
      Promise.resolve({
        text: null,
        toolArguments: {
          sections: [{ title: "Intro", icon: "Book", content: "Contenido" }],
        },
        raw: {},
      }),
    insertManual: (_client, organizationId, sections) =>
      Promise.resolve({
        ok: true,
        status: 200,
        version: "1.0",
        manual: {
          organization_id: organizationId,
          version: "1.0",
          content: sections,
        },
      }),
    ...overrides,
  };
}

Deno.test("generate-manual handler: OPTIONS responde CORS 200", async () => {
  const res = await handleGenerateManual(makeReq("OPTIONS"), makeDeps());
  assertEquals(res.status, 200);
  await res.text();
});

Deno.test("generate-manual handler: propaga error de AiGatewayError sin guardar", async () => {
  let saved = false;
  const res = await handleGenerateManual(
    makeReq(),
    makeDeps({
      aiChatCompletion: () => {
        throw new AiGatewayError(429, "Rate limit exceeded");
      },
      insertManual: () => {
        saved = true;
        return Promise.resolve({ ok: true, status: 200 });
      },
    }),
  );
  assertEquals(res.status, 429);
  assertEquals(saved, false);
});

Deno.test("generate-manual handler: guarda manual en la organización del caller", async () => {
  const res = await handleGenerateManual(makeReq(), makeDeps());
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.success, true);
  assertEquals(body.manual.organization_id, ORG_ID);
});
