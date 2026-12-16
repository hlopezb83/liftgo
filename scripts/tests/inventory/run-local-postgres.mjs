import { runDisposablePostgres } from "../../lib/run-disposable-postgres.mjs";

await runDisposablePostgres({
  optInEnv: "RUN_LOCAL_INVENTORY_TESTS",
  optInMessage: "Opt in with RUN_LOCAL_INVENTORY_TESTS=1. This launcher owns a fresh synthetic cluster.",
  forbiddenEnvs: ["INVENTORY_TEST_DB_URL", "INVENTORY_TEST_PORT", "INVENTORY_TEST_CLUSTER"],
  forbiddenMessage: "An existing database/port/cluster cannot be supplied.",
  tempPrefix: "liftgo-inventory-pg-",
  label: "inventory",
  portEnv: "INVENTORY_TEST_PORT",
  clusterEnv: "INVENTORY_TEST_CLUSTER",
  commandArgs: ["scripts/tests/inventory/inventory-page.integration.mjs"],
  timeoutMs: 180_000,
});
