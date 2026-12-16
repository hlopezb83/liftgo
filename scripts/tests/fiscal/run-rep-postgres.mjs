import { runDisposablePostgres } from "../../lib/run-disposable-postgres.mjs";

await runDisposablePostgres({
  optInEnv: "RUN_LOCAL_FISCAL_TESTS",
  optInMessage: "Opt in with RUN_LOCAL_FISCAL_TESTS=1; this launcher owns a new PostgreSQL cluster.",
  forbiddenEnvs: ["FISCAL_TEST_DB_URL", "FISCAL_TEST_PORT"],
  forbiddenMessage: "An existing fiscal database/port cannot be supplied to this launcher.",
  tempPrefix: "liftgo-rep-pg-",
  label: "REP",
  portEnv: "FISCAL_TEST_PORT",
  clusterEnv: "FISCAL_TEST_CLUSTER",
  commandArgs: ["node_modules/vitest/vitest.mjs", "run", "--config", "scripts/tests/fiscal/vitest.config.ts"],
  extraEnv: { TZ: "UTC" },
  timeoutMs: 180_000,
  initdbExtraArgs: [],
  pgServerOpts: "-c unix_socket_directories=",
});
