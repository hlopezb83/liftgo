import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export async function runDisposablePostgres({
  optInEnv,
  optInMessage,
  forbiddenEnvs,
  forbiddenMessage,
  tempPrefix,
  label,
  portEnv,
  clusterEnv,
  commandArgs,
  extraEnv = {},
  timeoutMs = 90_000,
  pgTimeoutMs = 30_000,
  initdbExtraArgs = ["--no-locale", "--encoding=UTF8"],
  pgServerOpts = "-c unix_socket_directories= -c jit=off",
}) {
  if (process.env[optInEnv] !== "1") {
    throw new Error(optInMessage);
  }
  if (forbiddenEnvs.some((key) => Boolean(process.env[key]))) {
    throw new Error(forbiddenMessage);
  }
  const bin = process.env.PG_BIN;
  if (!bin || !path.isAbsolute(bin)) {
    throw new Error("PG_BIN must name trusted PostgreSQL binaries.");
  }

  const directory = mkdtempSync(path.join(os.tmpdir(), tempPrefix));
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));

  // Inherit stdout/stderr: pg_ctl's background server can otherwise keep a
  // captured stdout pipe open after pg_ctl has exited successfully on Windows.
  const pg = (name, args) =>
    execFileSync(path.join(bin, name), args, {
      stdio: ["ignore", "inherit", "inherit"],
      timeout: pgTimeoutMs,
      windowsHide: true,
    });

  let started = false;
  try {
    pg("initdb", ["-D", path.join(directory, "data"), "-U", "postgres", "--auth=trust", ...initdbExtraArgs]);
    pg("pg_ctl", [
      "-D",
      path.join(directory, "data"),
      "-l",
      path.join(directory, "postgres.log"),
      "-o",
      `-h 127.0.0.1 -p ${port} ${pgServerOpts}`.trim(),
      "start",
    ]);
    started = true;
    execFileSync(process.execPath, commandArgs, {
      cwd: root,
      stdio: "inherit",
      timeout: timeoutMs,
      windowsHide: true,
      env: { ...process.env, ...extraEnv, [portEnv]: String(port), [clusterEnv]: directory },
    });
  } finally {
    if (started || existsSync(path.join(directory, "data", "postmaster.pid"))) {
      pg("pg_ctl", ["-D", path.join(directory, "data"), "-m", "immediate", "stop"]);
    }
    console.log(`Disposable ${label} cluster stopped. Diagnostics: ${directory}`);
  }
}
