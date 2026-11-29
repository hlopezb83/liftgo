import { describe, expect, it } from "vitest";
import { fixture, laneId, laneRow, mocks, reconcile } from "./reconcileOrchestrationHarness";

describe("Reconciling historical Facturapi environments", () => {
  it("uses each document's historical mode within one organization", async () => {
    const { tables } = fixture(["fac"]);
    tables.invoices.push(laneRow("fac", { id: "fac-live", facturapi_env: "live" }));
    tables.invoices.push(laneRow("fac", { id: "fac-test", facturapi_env: "test" }));
    mocks.config.mockImplementation(async ({ modeOverride }: { modeOverride: "test" | "live" }) => ({
      apiKey: `offline-${modeOverride}`,
      mode: modeOverride,
    }));

    expect((await reconcile()).results.map((row) => row.invoice_id)).toEqual(["fac-1", "fac-live", "fac-test"]);
    expect(mocks.createClient.mock.calls).toEqual([["offline-test"], ["offline-live"]]);
    expect(mocks.lookup.mock.calls.map(([client, id]) => [client.key, id])).toEqual([
      ["offline-test", "fac-1"], ["offline-live", "fac-live"], ["offline-test", "fac-test"],
    ]);
  });

  it("leaves unbound legacy rows with unknown provider IDs in reconciliation", async () => {
    const { tables } = fixture(["fac"]);
    const invoice = tables.invoices[0];
    Object.assign(invoice, { facturapi_env: null, facturapi_invoice_id: null, cfdi_uuid: null });
    expect((await reconcile()).results[0]).toMatchObject({
      invoice_id: laneId("fac"), status: "FACTURAPI_DOCUMENT_ENV_UNVERIFIED",
    });
    expect(invoice.cfdi_status).toBe("stamping");
    expect(mocks.config).not.toHaveBeenCalled();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });
});
