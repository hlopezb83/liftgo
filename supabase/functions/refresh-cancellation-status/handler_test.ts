// Unit tests for refresh-cancellation-status pure handler.
import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  handleRefreshCancellation,
  type RefreshCancellationDeps,
} from "./handler.ts";
import {
  buildSupabaseMock,
  type MockConfig,
} from "../_shared/test/supabaseClientMock.ts";
import {
  facturapiOk,
  installFacturapiMock,
} from "../_shared/test/facturapiMock.ts";

const INVOICE_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const ORG_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_ORG_ID = "44444444-4444-4444-8444-444444444444";

function makeRequest(body: unknown, opts: { auth?: string | null } = {}) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Origin": "http://localhost:8080",
  };
  if (opts.auth !== null) headers["Authorization"] = opts.auth ?? "Bearer t";
  return new Request("https://example.com/refresh-cancellation-status", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function makeDeps(opts: {
  service?: MockConfig;
  env?: Record<string, string>;
}) {
  const caller = buildSupabaseMock({ claims: { sub: USER_ID } });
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
      // Compat legado: única organización en BD (permite fallback a env keys
      // FACTURAPI_*_KEY salvo que el test override para simular multiempresa).
      organizations: { data: [{ id: ORG_ID, is_active: true }], error: null },
      ...(opts.service?.selects ?? {}),
    },
  });
  const env = opts.env ?? {};
  const deps: RefreshCancellationDeps = {
    createCallerClient: () => caller.client,
    createServiceClient: () => service.client,
    env: (k) => env[k],
  };
  return { deps, serviceState: service };
}

Deno.test("refresh-cancellation: 401 sin Authorization", async () => {
  const { deps } = makeDeps({});
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID }, { auth: null }),
    deps,
  );
  assertEquals(res.status, 401);
});

Deno.test("refresh-cancellation: 403 si no es admin/administrativo", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "ventas" }], error: null } },
    },
  });
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID }),
    deps,
  );
  assertEquals(res.status, 403);
});

Deno.test("refresh-cancellation: 400 si invoice_id no es UUID", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "admin" }], error: null } },
    },
  });
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: "x" }),
    deps,
  );
  assertEquals(res.status, 400);
});

Deno.test("refresh-cancellation: 404 si la factura no tiene facturapi_invoice_id", async () => {
  const { deps } = makeDeps({
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        invoices: {
          data: {
            facturapi_invoice_id: null,
            facturapi_env: "test",
            organization_id: ORG_ID,
          },
          error: null,
        },
      },
    },
  });
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID }),
    deps,
  );
  assertEquals(res.status, 404);
});

Deno.test("refresh-cancellation: requiere la llave histórica de Facturapi", async () => {
  const { deps } = makeDeps({
    env: {},
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        invoices: {
          data: {
            facturapi_invoice_id: "fapi_1",
            facturapi_env: "test",
            organization_id: ORG_ID,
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
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID }),
    deps,
  );
  assertEquals(res.status, 412);
  assertEquals((await res.json()).code, "FACTURAPI_DOCUMENT_KEY_MISSING");
});

Deno.test("refresh-cancellation: SAT accepted marca cancelled", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_1/status": (req) => {
      assertEquals(req.method, "PUT");
      return new Response("", { status: 200 });
    },
    "/invoices/fapi_1": () => facturapiOk({ cancellation_status: "accepted" }),
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          invoices: {
            data: {
              facturapi_invoice_id: "fapi_1",
              facturapi_env: "test",
              organization_id: ORG_ID,
            },
            error: null,
          },
          company_settings: {
            data: { facturapi_mode: "test", organization_id: ORG_ID },
            error: null,
          },
          billing_secrets: { data: null, error: null },
        },
        updatesSeq: { invoices: [{ data: { id: INVOICE_ID }, error: null }] },
      },
    });
    const res = await handleRefreshCancellation(
      makeRequest({ invoice_id: INVOICE_ID }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.cancellation_status, "accepted");
    const upd = serviceState.updates.find((u) => u.table === "invoices");
    assert(upd, "expected invoice update");
    assertEquals(upd!.patch.cfdi_status, "cancelled");
    assertEquals(upd!.patch.status, "cancelled");
  } finally {
    mock.restore();
  }
});

Deno.test("refresh-cancellation: SAT pending NO marca cancelled", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_p/status": () => new Response("", { status: 200 }),
    "/invoices/fapi_p": () => facturapiOk({ cancellation_status: "pending" }),
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          invoices: {
            data: {
              facturapi_invoice_id: "fapi_p",
              facturapi_env: "test",
              organization_id: ORG_ID,
            },
            error: null,
          },
          company_settings: {
            data: { facturapi_mode: "test", organization_id: ORG_ID },
            error: null,
          },
          billing_secrets: { data: null, error: null },
        },
        updatesSeq: { invoices: [{ data: { id: INVOICE_ID }, error: null }] },
      },
    });
    const res = await handleRefreshCancellation(
      makeRequest({ invoice_id: INVOICE_ID }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.cancellation_status, "pending");
    const upd = serviceState.updates.find((u) => u.table === "invoices");
    assertEquals(upd!.patch.cfdi_status, undefined);
  } finally {
    mock.restore();
  }
});

Deno.test("refresh-cancellation: Facturapi PUT falla -> 502", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_e/status": () => new Response("err", { status: 500 }),
  });
  try {
    const { deps } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          invoices: {
            data: {
              facturapi_invoice_id: "fapi_e",
              facturapi_env: "test",
              organization_id: ORG_ID,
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
    const res = await handleRefreshCancellation(
      makeRequest({ invoice_id: INVOICE_ID }),
      deps,
    );
    await res.text();
    assertEquals(res.status, 502);
  } finally {
    mock.restore();
  }
});

// FIX-13: acepta credit_note_id como alternativa a invoice_id.
const CREDIT_NOTE_ID = "44444444-4444-4444-8444-444444444444";

Deno.test("refresh-cancellation: 400 si no se envía ni invoice_id ni credit_note_id", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "admin" }], error: null } },
    },
  });
  const res = await handleRefreshCancellation(makeRequest({}), deps);
  assertEquals(res.status, 400);
});

Deno.test("refresh-cancellation: 400 si se envían ambos ids a la vez", async () => {
  const { deps } = makeDeps({
    service: {
      selects: { user_roles: { data: [{ role: "admin" }], error: null } },
    },
  });
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID, credit_note_id: CREDIT_NOTE_ID }),
    deps,
  );
  assertEquals(res.status, 400);
});

Deno.test("refresh-cancellation: credit_note_id resuelve contra tabla credit_notes", async () => {
  const mock = installFacturapiMock({
    "/invoices/fapi_nc/status": () => new Response("", { status: 200 }),
    "/invoices/fapi_nc": () => facturapiOk({ cancellation_status: "accepted" }),
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          credit_notes: {
            data: {
              facturapi_invoice_id: "fapi_nc",
              facturapi_env: "test",
              organization_id: ORG_ID,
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
          credit_notes: [{ data: { id: CREDIT_NOTE_ID }, error: null }],
        },
      },
    });
    const res = await handleRefreshCancellation(
      makeRequest({ credit_note_id: CREDIT_NOTE_ID }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 200);
    assertEquals(body.cancellation_status, "accepted");
    const upd = serviceState.updates.find((u) => u.table === "credit_notes");
    assert(upd, "expected credit_notes update, not invoices");
    assertEquals(upd!.patch.status, "cancelled");
  } finally {
    mock.restore();
  }
});

// ────────────────────────────────────────────────────────────────────────────
// Multiempresa · Fase 1 — regresión de aislamiento fiscal
// ────────────────────────────────────────────────────────────────────────────

Deno.test("refresh-cancellation: MULTIEMPRESA rechaza factura de otra organización (403) sin claim ni PAC", async () => {
  let facturapiCalled = 0;
  const mock = installFacturapiMock({
    "/invoices/fapi_other": () => {
      facturapiCalled++;
      return facturapiOk({ cancellation_status: "accepted" });
    },
  });
  try {
    const { deps, serviceState } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          invoices: {
            data: {
              facturapi_invoice_id: "fapi_other",
              facturapi_env: "test",
              organization_id: OTHER_ORG_ID,
            },
            error: null,
          },
        },
      },
    });
    const res = await handleRefreshCancellation(
      makeRequest({ invoice_id: INVOICE_ID }),
      deps,
    );
    const body = await res.json();
    assertEquals(res.status, 403);
    assertEquals(body.error, "El documento pertenece a otra empresa.");
    assertEquals(serviceState.updates.length, 0, "no debe tocarse la factura");
    assertEquals(facturapiCalled, 0, "el PAC nunca debe invocarse");
  } finally {
    mock.restore();
  }
});

Deno.test("refresh-cancellation: MULTIEMPRESA sin credenciales propias en modo live rechaza (no reutiliza llaves ajenas)", async () => {
  const { deps, serviceState } = makeDeps({
    env: { FACTURAPI_LIVE_KEY: "sk_live_ajena" },
    service: {
      selects: {
        user_roles: { data: [{ role: "admin" }], error: null },
        invoices: {
          data: {
            facturapi_invoice_id: "fapi_z2",
            facturapi_env: "live",
            organization_id: ORG_ID,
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
    },
  });
  const res = await handleRefreshCancellation(
    makeRequest({ invoice_id: INVOICE_ID }),
    deps,
  );
  const body = await res.json();
  assertEquals(res.status, 412);
  assertEquals(body.code, "FACTURAPI_DOCUMENT_KEY_MISSING");
  assertEquals(
    serviceState.updates.length,
    0,
    "no debe actualizarse sin key propia",
  );
});

for (
  const [remote, prior, next] of [
    ["verifying", "pending", "pending"],
    ["verifying", "accepted", "accepted"],
    ["rejected", "accepted", "accepted"],
    ["none", "pending", "none"],
  ] as const
) {
  Deno.test(`refresh-cancellation: estado antiguo ${prior} con PAC ${remote} queda ${next}`, async () => {
    const mock = installFacturapiMock({
      "/invoices/fapi_old/status": () =>
        facturapiOk({ status: "valid", cancellation_status: remote }),
    });
    try {
      const { deps, serviceState } = makeDeps({
        env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
        service: {
          selects: {
            user_roles: { data: [{ role: "admin" }], error: null },
            invoices: {
              data: {
                facturapi_invoice_id: "fapi_old",
                facturapi_env: "test",
                organization_id: ORG_ID,
                cancellation_status: prior,
                cancellation_requested_at: "2020-01-01T00:00:00.000Z",
                updated_at: "2020-01-01T01:00:00.000Z",
              },
              error: null,
            },
            company_settings: { data: { facturapi_mode: "test" }, error: null },
          },
          updatesSeq: { invoices: [{ data: { id: INVOICE_ID }, error: null }] },
        },
      });
      const res = await handleRefreshCancellation(
        makeRequest({ invoice_id: INVOICE_ID }),
        deps,
      );
      assertEquals(res.status, 200);
      assertEquals((await res.json()).cancellation_status, next);
      if (next === prior) assertEquals(serviceState.updates.length, 0);
      else {
        assertEquals(serviceState.updates.map((u) => u.patch), [{
          cancellation_status: next,
        }]);
        assert(
          serviceState.updates[0].filters.some(({ col, val }) =>
            col === "organization_id" && val === ORG_ID
          ),
        );
        assert(
          serviceState.updates[0].filters.some(({ col, val }) =>
            col === "cancellation_status" && val === prior
          ),
        );
      }
    } finally {
      mock.restore();
    }
  });
}

Deno.test("refresh-cancellation: captura error 502 de Facturapi con identidad verificada", async () => {
  const identities: Array<Record<string, unknown>> = [];
  const captures: Array<{ status?: number; stage?: string }> = [];
  const mock = installFacturapiMock({
    "/invoices/fapi_e/status": () => new Response("err", { status: 500 }),
  });
  try {
    const { deps } = makeDeps({
      env: { FACTURAPI_TEST_KEY: "sk_test_fixture" },
      service: {
        selects: {
          user_roles: { data: [{ role: "admin" }], error: null },
          invoices: {
            data: {
              facturapi_invoice_id: "fapi_e",
              facturapi_env: "test",
              organization_id: ORG_ID,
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
    const res = await handleRefreshCancellation(
      makeRequest({ invoice_id: INVOICE_ID }),
      {
        ...deps,
        diagnostics: {
          identify: (id) => identities.push({ ...id }),
          capture: (_err, status, stage) => captures.push({ status, stage }),
        },
      },
    );
    await res.text();
    assertEquals(res.status, 502);
    assertEquals(identities, [
      { userId: USER_ID, role: "admin" },
      { userId: USER_ID, role: "admin", organizationId: ORG_ID },
    ]);
    assertEquals(captures, [{ status: 502, stage: "refresh_cancel_pac" }]);
  } finally {
    mock.restore();
  }
});
