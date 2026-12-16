import { runDisposablePostgres } from "../../lib/run-disposable-postgres.mjs";

await runDisposablePostgres({
  optInEnv: "RUN_LOCAL_QUOTES_TESTS",
  optInMessage: "Opt in with RUN_LOCAL_QUOTES_TESTS=1. This launcher owns a fresh synthetic cluster.",
  forbiddenEnvs: ["QUOTES_TEST_DB_URL", "QUOTES_TEST_PORT", "QUOTES_TEST_CLUSTER"],
  forbiddenMessage: "An existing database/port/cluster cannot be supplied.",
  tempPrefix: "liftgo-quotes-pg-",
  label: "quote",
  portEnv: "QUOTES_TEST_PORT",
  clusterEnv: "QUOTES_TEST_CLUSTER",
  commandArgs: ["scripts/tests/quotes/quotes-page.integration.mjs"],
  timeoutMs: 180_000,
  pgTimeoutMs: 45_000,
});
