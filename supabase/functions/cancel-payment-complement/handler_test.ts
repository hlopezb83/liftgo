// Unit tests for cancel-payment-complement pure handler.
import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type CancelRepDeps,
  handleCancelPaymentComplement,
} from "./handler.ts";
import {
  buildSupabaseMock,
  type MockConfig,
} from "../_shared/test/supabaseClientMock.ts";
import {
  facturapiBadRequest,
  installFacturapiMock,
} from "../_shared/test/facturapiMock.ts";

const PAYMENT_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_ORG_ID = "55555555-5555-4555-8555-555555555555";
const USER_ID = "22222222-2222-4222-8222-222222222222";

for (
  const [status, expectedWarning] of [
    ["accepted", undefined],
    [
      "pending",
      "Cancelación solicitada. El complemento sigue vigente mientras se resuelve.",
    ],
    [
      "rejected",
      "La cancelación fue rechazada. Consulta el estado del complemento.",
    ],
    [
      "expired",
      "La solicitud de cancelación venció. Consulta el estado del complemento.",
    ],
  ] as const
) {
  Deno.test(`handler: el aviso corresponde al estado SAT ${status}`, async () => {
    const mock = installFacturapiMock({
      "/invoices/fapi_copy": () =>
        new Response(
          JSON.stringify({
            status: status === "accepted" ? "canceled" : "valid",
            cancellation_status: status,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    });
    try {
      const { deps, serviceState } = makeDeps({
        env: { FACTURAPI_TEST_KEY: "sk_test_mock" },
        service: {
          selects: {
            user_roles: { data: [{ role: "admin" }], error: null },
            payments: {
              data: {
                organization_id: ORG_ID,
                rep_cfdi_status: "stamped",
                rep_facturapi_id: "fapi_copy",
                rep_facturapi_env: "test",
              },
              error: null,
            },
            company_settings: {
              data: { facturapi_mode: "test", organization_id: ORG_ID },
              error: null,
            },
            billing_secrets: { data: null, error: null },
          },
          updatesSeq: {
            payments: [{
              data: {
                rep_facturapi_id: "fapi_copy",
                rep_facturapi_env: "test",
                rep_cfdi_status: "stamped",
              },
              error: null,
            }, { data: { id: PAYMENT_ID }, error: null }],
          },
        },
      });
      const res = await handleCancelPaymentComplement(
        makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
        deps,
      );
      const body = await res.json();
      assertEquals(res.status, 200);
      assertEquals(body.cancellation_status, status);
      assertEquals(body.accepted, status === "accepted");
      assertEquals(body.warning, expectedWarning);
      assertEquals(
        serviceState.updates.some((u) =>
          u.patch.rep_cfdi_status === "cancelled"
        ),
        status === "accepted",
      );
    } finally {
      mock.restore();
    }
  });
}

function makeRequest(
  body: unknown,
  opts: { auth?: string | null } = {},
): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Origin": "http://localhost:8080",
  };
  if (opts.auth !== null) {
    headers["Authorization"] = opts.auth ?? "Bearer test-token";
  }
  return new Request("https://example.com/cancel-payment-complement", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function makeDeps(opts: {
  service?: MockConfig;
  env?: Record<string, string>;
  fetchImpl?: typeof fetch;
  callerClaims?: ({ sub?: string } & Record<string, unknown>) | null;
}): {
  deps: CancelRepDeps;
  serviceState: ReturnType<typeof buildSupabaseMock>;
} {
  const caller = buildSupabaseMock({
    claims: opts.callerClaims === undefined ? { sub: USER_ID } : opts
      .callerClaims,
  });
  const service = buildSupabaseMock({
    ...(opts.service ?? {}),
    selects: {
      // M-1: authenticateWithDeps ahora verifica profiles.is_active — default
      // cuenta activa para no repetir el mock en cada test.
      profiles: { data: { is_active: true }, error: null },
      organization_memberships: {
        data: [{ organization_id: ORG_ID, member_type: "internal" }],
        error: null,
      },
      organizations: { data: [{ id: ORG_ID, is_active: true }], error: null },
      ...(opts.service?.selects ?? {}),
    },
  });
  const env = opts.env ?? {};
  return {
    serviceState: service,
    deps: {
      createCallerClient: () => caller.client,
      createServiceClient: () => service.client,
      fetchImpl: opts.fetchImpl ?? globalThis.fetch,
      env: (k) => env[k],
    },
  };
}

Deno.test("handler: 401 sin Authorization", async () => {
  const { deps } = makeDeps({});
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID }, { auth: null }),
    deps,
  );
  assertEquals(res.status, 401);
});

Deno.test("handler: 403 si no admin/administrativo", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "ventas" }], error: null } },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID }),
    deps,
  );
  assertEquals(res.status, 403);
});

// EC-A1: bypass service_role para el consumer de cfdi_retry_queue.
Deno.test("handler: EC-A1 service_role JWT salta la verificación de rol", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_xx": () =>
      new Response(
        JSON.stringify({ cancellation_status: "accepted", status: "canceled" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
  });
  try {
    const { deps, serviceState } = makeDeps({
      callerClaims: { role: "service_role" },
      env: { FACTURAPI_TEST_KEY: "sk_test_xxx" },
      service: {
        // Sin entrada user_roles: si el bypass no funcionara, el lookup
        // devolvería null y la función respondería 403.
        selects: {
          payments: {
            data: {
              organization_id: ORG_ID,
              rep_cfdi_status: "stamped",
              rep_facturapi_id: "fapi_xx",
              rep_facturapi_env: "test",
            },
            error: null,
          },
          company_settings: {
            data: { facturapi_mode: "test", organization_id: ORG_ID },
            error: null,
          },
          billing_secrets: { data: null, error: null },
        },
        updatesSeq: {
          payments: [{
            data: {
              rep_facturapi_id: "fapi_xx",
              rep_facturapi_env: "test",
              rep_cfdi_status: "stamped",
            },
            error: null,
          }, { data: { id: PAYMENT_ID }, error: null }],
        },
      },
    });
    const res = await handleCancelPaymentComplement(
      makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.success, true);
    const upd = serviceState.updates.find((u) =>
      u.table === "payments" && u.patch.rep_cfdi_status === "cancelled"
    );
    assert(upd, "expected cancelled update via service_role bypass");
  } finally {
    mock.restore();
  }
});

Deno.test("handler: 400 si payment_id no es UUID", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "admin" }], error: null } },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: "bad" }),
    deps,
  );
  assertEquals(res.status, 400);
});

Deno.test("handler: 404 si payment no existe", async () => {
  const { deps } = makeDeps({
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        payments: { data: null, error: null },
      },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
    deps,
  );
  assertEquals(res.status, 404);
});

Deno.test("handler: 400 si REP no está timbrado", async () => {
  const { deps } = makeDeps({
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        payments: {
          data: {
            organization_id: ORG_ID,
            rep_cfdi_status: "draft",
            rep_facturapi_id: null,
            rep_facturapi_env: "test",
          },
          error: null,
        },
      },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID }),
    deps,
  );
  assertEquals(res.status, 400);
});

Deno.test("handler: 400 si no hay API key configurada", async () => {
  const { deps } = makeDeps({
    env: {},
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        payments: {
          data: {
            organization_id: ORG_ID,
            rep_cfdi_status: "stamped",
            rep_facturapi_id: "fapi_xx",
            rep_facturapi_env: "test",
          },
          error: null,
        },
        company_settings: {
          data: { facturapi_mode: "test", organization_id: ORG_ID },
          error: null,
        },
        billing_secrets: { data: null, error: null },
      },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID }),
    deps,
  );
  assertEquals(res.status, 400);
});

Deno.test("handler: happy path llama Facturapi DELETE y marca cancelled", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_xx": (req) =>
      req.method === "DELETE"
        ? new Response(
          JSON.stringify({
            cancellation_status: "accepted",
            status: "canceled",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        )
        : new Response("not found", { status: 404 }),
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_xxx" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          payments: {
            data: {
              organization_id: ORG_ID,
              rep_cfdi_status: "stamped",
              rep_facturapi_id: "fapi_xx",
              rep_facturapi_env: "test",
            },
            error: null,
          },
          company_settings: {
            data: { facturapi_mode: "test", organization_id: ORG_ID },
            error: null,
          },
          billing_secrets: { data: null, error: null },
        },
        updatesSeq: {
          payments: [{
            data: {
              rep_facturapi_id: "fapi_xx",
              rep_facturapi_env: "test",
              rep_cfdi_status: "stamped",
            },
            error: null,
          }, { data: { id: PAYMENT_ID }, error: null }],
        },
      },
    });
    const res = await handleCancelPaymentComplement(
      makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.success, true);

    const upd = serviceState.updates.find((u) =>
      u.table === "payments" && u.patch.rep_cfdi_status === "cancelled"
    );
    assert(upd, "expected cancelled update");
    assert(typeof upd!.patch.rep_cancelled_at === "string");
    assert(
      mock.calls.some((c) =>
        c.method === "DELETE" && c.url.includes("motive=02")
      ),
    );
  } finally {
    mock.restore();
  }
});

Deno.test("handler: 502 si Facturapi falla y NO marca cancelled", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_xx": () => facturapiBadRequest("ya cancelado"),
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_xxx" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          payments: {
            data: {
              organization_id: ORG_ID,
              rep_cfdi_status: "stamped",
              rep_facturapi_id: "fapi_xx",
              rep_facturapi_env: "test",
            },
            error: null,
          },
          company_settings: {
            data: { facturapi_mode: "test", organization_id: ORG_ID },
            error: null,
          },
          billing_secrets: { data: null, error: null },
        },
        updates: { payments: { data: null, error: null } },
      },
    });
    const res = await handleCancelPaymentComplement(
      makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
      deps,
    );
    await res.json();
    assertEquals(res.status, 502);
    assert(
      !serviceState.updates.some((u) =>
        u.patch.rep_cfdi_status === "cancelled"
      ),
    );
  } finally {
    mock.restore();
  }
});

// Fix B v7.90.0: motivo inválido ahora se rechaza en cliente (400) en vez de
// caer silenciosamente a "02" y ocultar bugs del caller.
Deno.test("handler: motivo inválido responde 400 (SAT: motive obligatorio)", async () => {
  const { deps } = makeDeps({
    env: { FACTURAPI_TEST_KEY: "sk_test_xxx" },
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
      },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID, motive: "99" }),
    deps,
  );
  const body = await res.json();
  assertEquals(res.status, 400);
  assertEquals(body.error, "motive must be one of 01,02,03,04");
});

// ────────────────────────────────────────────────────────────────────────────
// Multiempresa · Fase 1 — regresión de aislamiento fiscal
// ────────────────────────────────────────────────────────────────────────────

Deno.test("handler: MULTIEMPRESA rechaza pago de otra organización (403) sin claim ni PAC", async () => {
  let facturapiCalled = 0;
  const mock = installFacturapiMock({
    "/invoices/fapi_other": () => {
      facturapiCalled++;
      return new Response(
        JSON.stringify({ cancellation_status: "accepted", status: "canceled" }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      );
    },
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_xxx" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          payments: {
            data: {
              organization_id: OTHER_ORG_ID,
              rep_cfdi_status: "stamped",
              rep_facturapi_id: "fapi_other",
              rep_facturapi_env: "test",
            },
            error: null,
          },
        },
      },
    });
    const res = await handleCancelPaymentComplement(
      makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 403);
    assertEquals(body.error, "El documento pertenece a otra empresa.");
    assertEquals(serviceState.updates.length, 0, "no debe tocarse el pago");
    assertEquals(facturapiCalled, 0, "el PAC nunca debe invocarse");
  } finally {
    mock.restore();
  }
});

Deno.test("handler: MULTIEMPRESA sin credenciales propias en modo live rechaza (no reutiliza llaves ajenas)", async () => {
  const { deps, serviceState } = makeDeps({
    env: { FACTURAPI_LIVE_KEY: "sk_live_ajena" },
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        payments: {
          data: {
            organization_id: ORG_ID,
            rep_cfdi_status: "stamped",
            rep_facturapi_id: "fapi_z2",
            rep_facturapi_env: "live",
          },
          error: null,
        },
        company_settings: {
          data: { facturapi_mode: "live", organization_id: ORG_ID },
          error: null,
        },
        billing_secrets: { data: null, error: null },
        organizations: {
          data: [{ id: ORG_ID, is_active: true }, { id: OTHER_ORG_ID }],
          error: null,
        },
      },
      updates: { payments: { data: null, error: null } },
    },
  });
  const res = await handleCancelPaymentComplement(
    makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
    deps,
  );
  const body = await res.json();
  assertEquals(res.status, 412);
  assertEquals(body.code, "FACTURAPI_DOCUMENT_KEY_MISSING");
  const upd = serviceState.updates.find((u) =>
    u.table === "payments" && u.patch.rep_cfdi_status !== undefined
  );
  assertEquals(upd, undefined, "no debe marcarse cancelado sin key propia");
});

for (
  const response of [null, [], {}, { status: "valid" }, {
    cancellation_status: "unknown",
  }, { cancellation_status: "accepted", status: "valid" }]
) {
  Deno.test(`Power10: ambiguous PAC cancellation retains claim: ${JSON.stringify(response)}`, async () => {
    let calls = 0;
    const pac = installFacturapiMock({
      "/invoices/fapi_uncertain": () => {
        calls++;
        return new Response(JSON.stringify(response), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });
    try {
      const { deps, serviceState } = makeDeps({
        env: { FACTURAPI_TEST_KEY: "sk_test_mock" },
        service: {
          selects: {
            user_roles: { data: [{ role: "admin" }], error: null },
            payments: {
              data: {
                id: PAYMENT_ID,
                organization_id: ORG_ID,
                rep_cfdi_status: "stamped",
                rep_facturapi_id: "fapi_uncertain",
                rep_facturapi_env: "test",
              },
              error: null,
            },
            company_settings: {
              data: { facturapi_mode: "test", organization_id: ORG_ID },
              error: null,
            },
            billing_secrets: { data: null, error: null },
          },
          rpcs: { assert_invoice_cancellable: { data: "", error: null } },
          updatesSeq: {
            payments: [{
              data: {
                id: PAYMENT_ID,
                rep_facturapi_id: "fapi_uncertain",
                rep_facturapi_env: "test",
              },
              error: null,
            }],
          },
        },
      });
      const res = await handleCancelPaymentComplement(
        makeRequest({ payment_id: PAYMENT_ID, motive: "02" }),
        deps,
      );
      assertEquals(res.status, 502);
      assertEquals((await res.json()).code, "PAC_UNCERTAIN");
      assertEquals(calls, 1);
      assertEquals(
        serviceState.updates.filter((u) => u.table === "payments").map((u) =>
          u.patch.rep_cancellation_status
        ),
        ["pending"],
      );
      assertEquals(
        serviceState.inserts.some((i) => i.table === "cfdi_retry_queue"),
        false,
      );
    } finally {
      pac.restore();
    }
  });
}
