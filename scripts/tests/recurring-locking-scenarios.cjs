const assert = require("node:assert/strict");

const uid = (n) => `10900000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ids = (ns) => `ARRAY[${ns.map((n) => `'${uid(n)}'::uuid`).join(",")}]`;
const call = (ns, start = "2026-01-01", end = "2026-01-31") =>
  `SELECT * FROM create_recurring_invoice(${ids(ns)}, '${uid(2)}','QA','[]',100,16,16,116,'${start}','${end}','XAXX010101000','QA','601','01000','G03')`;
const lock = (n) =>
  `pg_advisory_xact_lock(('x'||substr(md5('${uid(n)}'),1,15))::bit(60)::bigint)`;

async function waitBlocked(observer, client, event = "advisory") {
  for (let i = 0; i < 100; i++) {
    const r = await observer.query(
      "SELECT wait_event FROM pg_stat_activity WHERE pid=$1",
      [client.processID],
    );
    if (r.rows[0]?.wait_event === event) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw Error("not blocked");
}

// Both schemas run these checks using their own seed data and three reserved sessions.
async function runLockingScenarios({ a, b, c, reset }) {
  async function concurrent(first, second) {
    await a.query("BEGIN");
    const r1 = await a.query(call(first));
    const pending = b
      .query(call(second))
      .then((r) => ({ rows: r.rows }))
      .catch((e) => ({ code: e.code, message: e.message }));
    await waitBlocked(c, b);
    await a.query("COMMIT");
    return [r1.rows[0], await pending];
  }
  await reset();
  let [one, two] = await concurrent([10], [10]);
  assert.equal(two.rows[0].invoice_id, one.invoice_id);
  assert.equal(two.rows[0].already_existed, true);
  console.log(
    "PASS same booking+period concurrent: one invoice, second reuses",
  );
  await reset();
  [one, two] = await concurrent([10, 11], [11, 10]);
  assert.equal(two.rows[0].invoice_id, one.invoice_id);
  assert.equal(two.rows[0].already_existed, true);
  console.log("PASS reversed grouped ids: no deadlock, one invoice");
  await reset();
  [, two] = await concurrent([10, 11], [11, 12]);
  assert.equal(two.code, "23514");
  assert.equal(
    (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
    1,
  );
  assert.equal(
    (
      await c.query(
        `SELECT last_billed_date FROM bookings WHERE id='${uid(12)}'`,
      )
    ).rows[0].last_billed_date,
    null,
  );
  console.log("PASS partial group collision:23514, third booking untouched");
  await reset();
  await a.query("BEGIN");
  await a.query(call([10]));
  const p = b.query(call([10]));
  await waitBlocked(c, b);
  await a.query("ROLLBACK");
  two = (await p).rows[0];
  assert.equal(two.already_existed, false);
  assert.equal(
    (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
    1,
  );
  console.log("PASS first transaction rollback: waiter creates exactly one");

  // Each mutation happens only after the observer confirms that the invoice
  // request is waiting. This is a functional regression, not a sleep-based race.
  for (const mutation of [
    "status='cancelled'",
    "status='completed'",
    "recurring_billing=false",
    `customer_id='${uid(99)}'`,
    "start_date='2026-02-01'",
    "end_date='2026-01-15'",
    `organization_id='${uid(99)}'`,
    "DELETE",
  ]) {
    await reset();
    await a.query("BEGIN");
    await a.query(`SELECT ${lock(10)}`);
    const pending = b
      .query(call([10]))
      .then((r) => ({ rows: r.rows }))
      .catch((e) => ({ code: e.code }));
    await waitBlocked(c, b);
    await a.query(
      mutation === "DELETE"
        ? `DELETE FROM bookings WHERE id='${uid(10)}'`
        : `UPDATE bookings SET ${mutation} WHERE id='${uid(10)}'`,
    );
    await a.query("COMMIT");
    const outcome = await pending;
    assert.equal(
      outcome.code,
      "23514",
      `must reject changed booking: ${mutation}`,
    );
    assert.equal(
      (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
      0,
    );
    assert.equal(
      (await c.query("SELECT count(*)::int n FROM invoice_bookings")).rows[0].n,
      0,
    );
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int n FROM bookings WHERE last_billed_date IS NOT NULL",
        )
      ).rows[0].n,
      0,
    );
    console.log(`PASS revalidate after advisory wait: ${mutation}`);
  }
  // A normal booking writer does not have to participate in advisory locking.
  await reset();
  await a.query("BEGIN");
  await a.query(`UPDATE bookings SET status='cancelled' WHERE id='${uid(10)}'`);
  let pending = b
    .query(call([10]))
    .then((r) => ({ rows: r.rows }))
    .catch((e) => ({ code: e.code }));
  await waitBlocked(c, b, "transactionid");
  await a.query("COMMIT");
  assert.equal((await pending).code, "23514");
  assert.equal(
    (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
    0,
  );
  console.log("PASS cancelled while waiting on booking row lock: no invoice");
  // Row protection lasts until transaction completion, including after the RPC.
  await reset();
  await a.query("BEGIN");
  await a.query(call([10]));
  pending = b.query(
    `UPDATE bookings SET status='cancelled' WHERE id='${uid(10)}'`,
  );
  await waitBlocked(c, b, "transactionid");
  await a.query("ROLLBACK");
  await pending;
  assert.equal(
    (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
    0,
  );
  console.log("PASS booking update waits for invoice transaction completion");
  // At stronger isolation, PostgreSQL must reject stale versions rather than
  // quietly billing against the transaction's older eligibility snapshot.
  for (const isolation of ["REPEATABLE READ", "SERIALIZABLE"]) {
    await reset();
    await b.query(`BEGIN ISOLATION LEVEL ${isolation}`);
    await b.query("SELECT count(*) FROM bookings");
    await a.query("BEGIN");
    await a.query(
      `UPDATE bookings SET status='cancelled' WHERE id='${uid(10)}'`,
    );
    pending = b
      .query(call([10]))
      .then((r) => ({ rows: r.rows }))
      .catch((e) => ({ code: e.code }));
    await waitBlocked(c, b, "transactionid");
    await a.query("COMMIT");
    assert.equal((await pending).code, "40001");
    await b.query("ROLLBACK");
    assert.equal(
      (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
      0,
    );
    console.log(`PASS ${isolation}: stale eligibility aborts with 40001`);
  }
  await reset();
  await c.query(
    `UPDATE bookings SET organization_id='${uid(99)}' WHERE id='${uid(11)}'`,
  );
  await assert.rejects(c.query(call([10, 11])), { code: "23514" });
  assert.equal(
    (await c.query("SELECT count(*)::int n FROM invoices")).rows[0].n,
    0,
  );
  console.log("PASS mixed organization group rejected without invoice");
  // Preserve 0107 active-document semantics: pending cancellation is not reusable
  // capacity, accepted cancellation is. This fixture has no external provider.
  await reset();
  const original = (await c.query(call([10]))).rows[0];
  await c.query(
    `UPDATE invoices SET cfdi_status='stamped', cfdi_uuid=gen_random_uuid(), status='cancelled', cancellation_status='pending'`,
  );
  assert.equal(
    (await c.query(call([10]))).rows[0].invoice_id,
    original.invoice_id,
  );
  await c.query("UPDATE invoices SET cancellation_status='accepted'");
  assert.notEqual(
    (await c.query(call([10]))).rows[0].invoice_id,
    original.invoice_id,
  );
  console.log("PASS current active-invoice predicate preserved");
}

module.exports = { uid, call, waitBlocked, runLockingScenarios };
