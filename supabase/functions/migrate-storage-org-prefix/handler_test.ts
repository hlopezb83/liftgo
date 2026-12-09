import { assertEquals } from "@std/assert";
import {
  handleStorageMigration,
  type StorageMigrationHandlerDeps,
} from "./handler.ts";
import type { AdminClient } from "./specsAndTypes.ts";

const ORG_ID = "11111111-1111-4111-8111-111111111111";

function makeMigrationAdminMock(opts: {
  organizations?: Array<{ id: string; is_active: boolean }>;
  tables?: Record<string, Array<Record<string, unknown>>>;
  bucketObjects?: Record<string, Array<{ name: string; id?: string | null }>>;
  failTable?: string;
} = {}): AdminClient {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    organizations: opts.organizations ?? [{ id: ORG_ID, is_active: true }],
    ...(opts.tables ?? {}),
  };
  const bucketObjects = opts.bucketObjects ?? {};

  const from = (table: string) => {
    const chain = {
      select: (_cols?: string) => chain,
      not: (_col: string, _op: string, _val: unknown) => chain,
      in: (_col: string, _vals: readonly unknown[]) => chain,
      eq: (_col: string, _val: unknown) => chain,
      or: (_expr: string) => chain,
      order: (_col: string, _opts?: unknown) => chain,
      limit: (_n: number) => chain,
      range: (_from: number, _to: number) => chain,
      then: <T>(
        resolve: (v: { data: unknown; error: unknown }) => T,
      ) =>
        Promise.resolve(
          opts.failTable === table
            ? { data: null, error: { message: "synthetic table failure" } }
            : { data: tables[table] ?? [], error: null },
        ).then(resolve),
    };
    return chain;
  };

  return {
    from,
    storage: {
      from: (bucket: string) => ({
        list: (_prefix: string, _opts?: unknown) =>
          Promise.resolve({ data: bucketObjects[bucket] ?? [], error: null }),
      }),
    },
  } as unknown as AdminClient;
}

function makeReq(method: string, body?: unknown): Request {
  return new Request("https://example.invalid/migrate-storage-org-prefix", {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:8080",
    },
    ...(method === "GET" || method === "OPTIONS"
      ? {}
      : { body: JSON.stringify(body ?? {}) }),
  });
}

function baseDeps(
  overrides: Partial<StorageMigrationHandlerDeps> = {},
): StorageMigrationHandlerDeps {
  return {
    authenticateCron: () =>
      Promise.resolve({ ok: true, via: "cron_secret" as const }),
    createAdminClient: () => makeMigrationAdminMock(),
    env: () => undefined,
    ...overrides,
  };
}

Deno.test("migrate-storage-org-prefix: OPTIONS responde CORS 200", async () => {
  const res = await handleStorageMigration(makeReq("OPTIONS"), baseDeps());
  assertEquals(res.status, 200);
  await res.text();
});

Deno.test("migrate-storage-org-prefix: rechaza método distinto de POST (405)", async () => {
  const res = await handleStorageMigration(makeReq("GET"), baseDeps());
  assertEquals(res.status, 405);
});

Deno.test("migrate-storage-org-prefix: propaga fallo de authenticateCronRequest", async () => {
  const res = await handleStorageMigration(
    makeReq("POST", { mode: "plan" }),
    baseDeps({
      authenticateCron: () =>
        Promise.resolve({ ok: false, status: 401, error: "Unauthorized" }),
    }),
  );
  assertEquals(res.status, 401);
  assertEquals(await res.json(), { error: "Unauthorized" });
});

Deno.test("migrate-storage-org-prefix: rechaza modo inválido (400)", async () => {
  const res = await handleStorageMigration(
    makeReq("POST", { mode: "destroy_everything" }),
    baseDeps(),
  );
  assertEquals(res.status, 400);
});

Deno.test("migrate-storage-org-prefix: modo plan clasifica candidatos y objetos huérfanos", async () => {
  const admin = makeMigrationAdminMock({
    tables: {
      documents: [
        { id: "doc-1", organization_id: ORG_ID, file_url: "legacy/doc.pdf" },
        {
          id: "doc-2",
          organization_id: ORG_ID,
          file_url: `${ORG_ID}/scoped/doc.pdf`,
        },
      ],
    },
    bucketObjects: {
      documents: [
        { name: "legacy/doc.pdf", id: "obj-1" },
        { name: `${ORG_ID}/scoped/doc.pdf`, id: "obj-2" },
      ],
    },
  });

  const res = await handleStorageMigration(
    makeReq("POST", { mode: "plan" }),
    baseDeps({ createAdminClient: () => admin }),
  );
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.mode, "plan");
  assertEquals(body.truncated, false);
  assertEquals(body.counts.candidates, 1);
  assertEquals(body.counts.already_scoped, 1);
  assertEquals(body.source_deletion.enabled, false);
});

Deno.test("migrate-storage-org-prefix: apply exige flag de entorno habilitado (403)", async () => {
  const res = await handleStorageMigration(
    makeReq("POST", {
      mode: "apply",
      confirmation: "COPY_UPDATE_VERIFY_NO_DELETE",
    }),
    baseDeps({ env: () => "false" }),
  );
  assertEquals(res.status, 403);
});

Deno.test("migrate-storage-org-prefix: apply_orphans exige confirmación explícita (409)", async () => {
  const res = await handleStorageMigration(
    makeReq("POST", { mode: "apply_orphans", confirmation: "wrong" }),
    baseDeps({
      env: (k) => k === "STORAGE_MIGRATION_APPLY_ENABLED" ? "true" : undefined,
    }),
  );
  assertEquals(res.status, 409);
});

Deno.test("migrate-storage-org-prefix: delete_sources falla cerrado cuando gate está apagado (403)", async () => {
  const res = await handleStorageMigration(
    makeReq("POST", { mode: "delete_sources" }),
    baseDeps(),
  );
  assertEquals(res.status, 403);
  const body = await res.json();
  assertEquals(body.error, "source_deletion_disabled");
});

Deno.test("migrate-storage-org-prefix: captura errores inesperados y responde 500", async () => {
  const captured: Array<{ status?: number; stage?: string }> = [];
  const res = await handleStorageMigration(
    makeReq("POST", { mode: "plan" }),
    baseDeps({
      createAdminClient: () =>
        makeMigrationAdminMock({ failTable: "organizations" }),
      diagnostics: {
        identify: () => {},
        capture: (_err, status, stage) => captured.push({ status, stage }),
      },
    }),
  );
  assertEquals(res.status, 500);
  assertEquals(captured, [{ status: 500, stage: "migrate_storage_unhandled" }]);
});
