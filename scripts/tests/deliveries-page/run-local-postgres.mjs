import { runDisposablePostgres } from "../../lib/run-disposable-postgres.mjs";

await runDisposablePostgres({
  optInEnv: "RUN_LOCAL_DELIVERIES_TESTS",
  optInMessage: "Opt in with RUN_LOCAL_DELIVERIES_TESTS=1. Only a fresh synthetic cluster is supported.",
  forbiddenEnvs: ["DELIVERIES_TEST_DB_URL", "DELIVERIES_TEST_PORT", "DELIVERIES_TEST_CLUSTER"],
  forbiddenMessage: "An existing database/port/cluster cannot be supplied.",
  tempPrefix: "liftgo-deliveries-pg-",
  label: "deliveries",
  portEnv: "DELIVERIES_TEST_PORT",
  clusterEnv: "DELIVERIES_TEST_CLUSTER",
  commandArgs: ["scripts/tests/deliveries-page/deliveries.integration.mjs"],
  timeoutMs: 90_000,
});
