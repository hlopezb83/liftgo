// Opt-in only: owns a fresh PostgreSQL cluster, never accepts a database URL.
if (process.env.RUN_LOCAL_RECURRING_TESTS !== "1") {
  console.log(
    "SKIP: set RUN_LOCAL_RECURRING_TESTS=1 and PG_BIN for disposable PostgreSQL tests",
  );
  process.exit(0);
}
// Use the repository's frozen postgres dependency, not an untracked pg install.
const postgres = require("../lib/postgres-factory.cjs")(require("postgres"));
const { uid, runLockingScenarios } = require("./recurring-locking-scenarios.cjs");
const fs = require("fs");
const path = require("path"),
  os = require("os"),
  net = require("net");
const { execFileSync } = require("child_process");
const config = {
  host: "127.0.0.1",
  user: "postgres",
  database: "postgres",
  statement_timeout: 10000,
};
const root = path.resolve(__dirname, "../..");
const bin = process.env.PG_BIN;
if (!bin || !path.isAbsolute(bin))
  throw Error(
    "PG_BIN must be an absolute directory of trusted PostgreSQL binaries",
  );
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recurring-0114-"));
const clients = [];
function pg(cmd, args) {
  return execFileSync(path.join(bin, cmd), args, {
    encoding: "utf8",
    timeout: 30000,
  });
}
async function start() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  config.port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  pg("initdb", [
    "-D",
    path.join(dir, "data"),
    "-U",
    "postgres",
    "--auth=trust",
  ]);
  // No socket directory, no external listener, no previously initialized database.
  pg("pg_ctl", [
    "-D",
    path.join(dir, "data"),
    "-l",
    path.join(dir, "server.log"),
    "-o",
    `-h 127.0.0.1 -p ${config.port} -c unix_socket_directories=`,
    "start",
  ]);
}

async function conn() {
  const sql = postgres({
    ...config,
    password: "",
    ssl: false,
    max: 1,
    prepare: false,
    connect_timeout: 5,
    idle_timeout: 0,
    connection: { statement_timeout: config.statement_timeout },
    onnotice: () => {},
  });
  // Reserve a physical session: BEGIN/COMMIT and pg_stat_activity must observe
  // the same backend throughout each concurrent scenario.
  const session = await sql.reserve();
  const [{ pid }] = await session.unsafe("SELECT pg_backend_pid() AS pid");
  const c = {
    processID: pid,
    async query(text, parameters = []) {
      return { rows: await session.unsafe(text, parameters) };
    },
    async end() {
      session.release();
      await sql.end({ timeout: 1 });
    },
  };
  clients.push(c);
  return c;
}
(async () => {
  await start();
  const c = await conn();
  await c.query(`CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT '{"role":"service_role"}'::jsonb$$; CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT true$$; CREATE FUNCTION current_internal_organization_id() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$; CREATE FUNCTION is_internal_member(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$; CREATE FUNCTION fx_is_missing(text,numeric) RETURNS boolean LANGUAGE sql AS $$SELECT false$$; CREATE SEQUENCE invoice_seq; CREATE FUNCTION next_draft_invoice_number() RETURNS text LANGUAGE sql AS $$SELECT 'QA-'||nextval('invoice_seq')$$;
CREATE TABLE bookings(id uuid PRIMARY KEY,organization_id uuid,customer_id uuid,booking_number text,status text,recurring_billing boolean,start_date date,end_date date,last_billed_date date);
CREATE TABLE invoices(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid,invoice_number text,booking_id uuid,customer_id uuid,customer_name text,line_items jsonb,subtotal numeric,tax_rate numeric,tax_amount numeric,total numeric,status text,due_date date,billing_period_start date,billing_period_end date,receptor_rfc text,receptor_razon_social text,receptor_regimen_fiscal text,receptor_domicilio_fiscal_cp text,uso_cfdi text,forma_pago text,metodo_pago text,moneda text,tipo_cambio numeric,cfdi_status text,cfdi_uuid uuid,cancellation_status text);
CREATE TABLE invoice_bookings(invoice_id uuid,booking_id uuid,organization_id uuid,PRIMARY KEY(invoice_id,booking_id));`);
  const sql = fs.readFileSync(
    path.join(root, "drizzle/migrations/0107_quote_charge_tracking.sql"),
    "utf8",
  );
  await c.query(
    sql.match(
      /CREATE FUNCTION public.quote_charge_invoice_active[\s\S]*?\$\$;/,
    )[0],
  );
  await c.query(
    sql.match(
      /CREATE OR REPLACE FUNCTION public.create_recurring_invoice[\s\S]*?\$function\$;/,
    )[0],
  );
  if (process.env.RECURRING_BASELINE !== "1")
    await c.query(
      fs.readFileSync(
        path.join(
          root,
          "drizzle/migrations/0114_recurring_invoice_booking_lock.sql",
        ),
        "utf8",
      ),
    );
  async function reset() {
    await c.query("TRUNCATE invoice_bookings,invoices,bookings");
    for (const n of [10, 11, 12])
      await c.query(
        `INSERT INTO bookings VALUES('${uid(n)}','${uid(1)}','${uid(2)}','B${n}','active',true,'2026-01-01','2026-12-31',null)`,
      );
  }
  const a = await conn(),
    b = await conn();
  await runLockingScenarios({ a, b, c, reset });
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(clients.map((c) => c.end().catch(() => {})));
    if (fs.existsSync(path.join(dir, "data/postmaster.pid")))
      pg("pg_ctl", ["-D", path.join(dir, "data"), "stop", "-m", "fast"]);
    console.log(`Disposable cluster stopped; diagnostics: ${dir}`);
  });
