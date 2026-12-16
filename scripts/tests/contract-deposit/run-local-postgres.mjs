import { runDisposablePostgres } from "../../lib/run-disposable-postgres.mjs";

await runDisposablePostgres({
  optInEnv: "RUN_LOCAL_DEPOSIT_TESTS",
  optInMessage: "Opt in with RUN_LOCAL_DEPOSIT_TESTS=1. Only a fresh synthetic cluster is supported.",
  forbiddenEnvs: ["DEPOSIT_TEST_DB_URL", "DEPOSIT_TEST_PORT", "DEPOSIT_TEST_CLUSTER"],
  forbiddenMessage: "An existing database/port/cluster cannot be supplied.",
  tempPrefix: "liftgo-deposit-pg-",
  label: "deposit",
  portEnv: "DEPOSIT_TEST_PORT",
  clusterEnv: "DEPOSIT_TEST_CLUSTER",
  commandArgs: ["scripts/tests/contract-deposit/deposit.integration.mjs"],
  timeoutMs: 90_000,
});
