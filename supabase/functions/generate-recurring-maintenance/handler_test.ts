import { assertEquals } from "@std/assert";
import type { OrgQueryClient } from "../_shared/orgContext.ts";
import {
  handleRecurringMaintenance,
  type RecurringMaintenanceDeps,
} from "./handler.ts";
import type { MaintenanceClientLike, MaintenancePolicyRow } from "./logic.ts";

const ORG_ID = "11111111-1111-4111-8111-111111111111";

type StubClient = OrgQueryClient & MaintenanceClientLike;

function makeStubClient(rows: MaintenancePolicyRow[]): StubClient {
  return {
    rpc: () => Promise.resolve({ data: true, error: null }),
    from: () => ({
      insert: () => Promise.resolve({ error: null }),
      update: () => ({
        eq: () => ({
          eq: () => Promise.resolve({ error: null }),
        }),
      }),
      select: () => ({
        eq: () => ({
          eq: () => ({
            limit: () => Promise.resolve({ data: [], error: null }),
          }),
          then: <T>(
            resolve: (v: { data: MaintenancePolicyRow[]; error: null }) => T,
          ) => Promise.resolve({ data: rows, error: null }).then(resolve),
        }),
      }),
    }),
  } as unknown as StubClient;
}

function makeDeps(
  rows: MaintenancePolicyRow[],
  overrides: Partial<RecurringMaintenanceDeps<StubClient>> = {},
): RecurringMaintenanceDeps<StubClient> {
  const client = makeStubClient(rows);
  return {
    authenticateCron: () => Promise.resolve({ ok: true, via: "cron" as const }),
    createAdminClient: () => client,
    currentMonth: () => "2026-12",
    resolveScope: () =>
      Promise.resolve({ ok: true, organizationId: ORG_ID, global: false }),
    generateForPolicies: (_c, candidates) =>
      Promise.resolve({
        generated: candidates.length,
        skipped: 0,
        pendingRemaining: 0,
        failedPolicies: 0,
        details: [],
      }),
    ...overrides,
  };
}

Deno.test("generate-recurring-maintenance handler: clasifica omitidas por estado vs rentadas", async () => {
  const rows: MaintenancePolicyRow[] = [
    {
      id: "pol-1",
      organization_id: ORG_ID,
      forklift_id: "fk-1",
      last_generated_month: "2026-11",
      forklifts: { id: "fk-1", name: "Montacargas A", status: "rented" },
    } as MaintenancePolicyRow,
    {
      id: "pol-2",
      organization_id: ORG_ID,
      forklift_id: "fk-2",
      last_generated_month: "2026-11",
      forklifts: { id: "fk-2", name: "Montacargas B", status: "available" },
    } as MaintenancePolicyRow,
    {
      id: "pol-3",
      organization_id: ORG_ID,
      forklift_id: "fk-3",
      last_generated_month: "2026-12",
      forklifts: { id: "fk-3", name: "Montacargas C", status: "rented" },
    } as MaintenancePolicyRow,
  ];

  const req = new Request(
    "https://example.invalid/generate-recurring-maintenance",
    {
      method: "POST",
      headers: { Origin: "http://localhost:8080" },
    },
  );
  const res = await handleRecurringMaintenance(req, makeDeps(rows));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.generated, 1);
  assertEquals(body.skipped, 1);
  assertEquals(body.omitted_by_status, 1);
  assertEquals(body.month, "2026-12");
});
