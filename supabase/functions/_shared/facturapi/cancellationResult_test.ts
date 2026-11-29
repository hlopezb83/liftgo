import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cancellationResult } from "./cancellationResult.ts";
Deno.test("PAC cancellation needs explicit known status", () => {
  for (
    const value of [
      null,
      undefined,
      {},
      [],
      { status: "valid" },
      { status: "valid", cancellation_status: "accepted" },
      { cancellation_status: null },
      { cancellation_status: "new" },
      { cancellation_status: "none" },
    ]
  ) {
    assertEquals(cancellationResult(value), { ok: false });
  }
  for (
    const status of ["accepted", "pending", "rejected", "expired"] as const
  ) {
    assertEquals(cancellationResult({ cancellation_status: status }), {
      ok: true,
      status,
    });
  }
});

Deno.test("PAC verifying es una cancelación pendiente y no una aceptación", () => {
  assertEquals(
    cancellationResult({ status: "valid", cancellation_status: "verifying" }),
    {
      ok: true,
      status: "pending",
    },
  );
  assertEquals(cancellationResult({ cancellation: { status: "verifying" } }), {
    ok: true,
    status: "pending",
  });
  assertEquals(cancellationResult({ status: "canceled" }), {
    ok: true,
    status: "accepted",
  });
});
