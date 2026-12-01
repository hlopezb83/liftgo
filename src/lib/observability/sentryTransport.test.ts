import { afterEach, describe, expect, it, vi } from "vitest";
import * as Sentry from "@sentry/react";
import { createClient } from "@supabase/supabase-js";
import { dependencies } from "../../../package.json";
import { createClientSentryOptions } from "./sentry";
import { clearSentryIdentity, syncSentryIdentity } from "./identity";
import { captureOperationalError } from "./captureOperationalError";
import { observeDatabaseRead, setDatabaseReadSessionState } from "./databaseReadContext";

type Envelope = Parameters<ReturnType<NonNullable<Sentry.BrowserOptions["transport"]>>["send"]>[0];
const envelopes: Envelope[] = [];
const options = (): Sentry.BrowserOptions => ({ ...createClientSentryOptions("production", "https://public@example.com/1"),
  defaultIntegrations: false,
  transport: () => ({ send: async (envelope: Envelope) => { envelopes.push(envelope); return { statusCode: 200 }; }, flush: async () => true }) });
const events = () => envelopes.flatMap((envelope) => envelope[1].filter((item) => item[0].type === "event").map((item) => item[1]));

afterEach(async () => {
  setDatabaseReadSessionState("checking");
  clearSentryIdentity();
  await Sentry.close(1000);
  for (const scope of [Sentry.getCurrentScope(), Sentry.getIsolationScope()]) {
    scope.clearBreadcrumbs();
    scope.setClient(undefined);
  }
  envelopes.length = 0;
  vi.unstubAllEnvs();
});

describe("SDK real con transporte en memoria, sin red", () => {
  it("atribuye un 401 de PostgREST a la operación y al estado de sesión al iniciarla", async () => {
    Sentry.init(options());
    const postgrest = createClient("https://database.example.invalid", "fixture-publishable-key", {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "sentry-query-fixture" },
      global: {
        fetch: vi.fn(async () => new Response(JSON.stringify({
          code: "42501",
          message: "permission denied for table private_finance_table",
          details: "fixture-private-row",
          hint: "fixture-private-hint",
        }), { status: 401, headers: { "Content-Type": "application/json" } })),
      },
    });
    setDatabaseReadSessionState("checking");
    const operation = "get_accounts_payable_summary";
    const request = observeDatabaseRead(operation, postgrest.rpc(operation));
    setDatabaseReadSessionState("session_present");
    const { error, status } = await request;
    expect(status).toBe(401);
    expect(error).toMatchObject({ code: "42501" });
    expect(error).not.toHaveProperty("status");
    captureOperationalError(error, { phase: "query", errorCode: "DB_PERMISSION_DENIED" });
    await Sentry.flush(1000);

    expect(events()).toHaveLength(1);
    const event = events()[0] as Sentry.Event;
    expect(event.tags).toMatchObject({ "db.operation": operation, "auth.session_state": "checking" });
    expect(event.contexts?.operation).toMatchObject({ status: 401, code: "42501" });
    for (const value of ["fixture-publishable-key", "private_finance_table", "fixture-private-row", "fixture-private-hint"]) {
      expect(JSON.stringify(event)).not.toContain(value);
    }
  });

  it("sólo adjunta contexto técnico a operaciones identificadas de antemano", async () => {
    Sentry.init(options());
    setDatabaseReadSessionState("no_session");
    const error = { code: "42501", message: "permission denied for table supplier_bills" };
    const response = { error, status: 401 };
    const unknownOperation = "unknown-operation-fixture-id";
    expect(await observeDatabaseRead(unknownOperation, Promise.resolve(response))).toBe(response);
    captureOperationalError(error, { phase: "query", errorCode: "DB_PERMISSION_DENIED" });
    await Sentry.flush(1000);

    expect(events()).toHaveLength(1);
    const event = events()[0] as Sentry.Event;
    expect(event.tags?.["db.operation"]).toBeUndefined();
    expect(event.tags?.["auth.session_state"]).toBeUndefined();
    expect(event.contexts?.operation?.status).toBeUndefined();
    expect(JSON.stringify(event)).not.toContain(unknownOperation);
  });

  it("envía un incidente saneado y conserva versión, código y empresa verificada", async () => {
    Sentry.init(options());
    syncSentryIdentity({ userId: "actor-a", organizationId: "org-a", role: "admin", workspace: "organization" });
    Sentry.setExtra("apiKey", "sk_" + "test_" + "AUDIT_NOT_A_REAL_KEY");
    const error = new Error("Falló audit@example.com password=arbitrary-secret");
    captureOperationalError(error, { phase: "mutation", errorCode: "INTERNAL_ERROR" });
    captureOperationalError(error, { phase: "mutation", errorCode: "INTERNAL_ERROR" });
    await Sentry.flush(1000);
    expect(events()).toHaveLength(1);
    const event = events()[0] as Sentry.Event;
    expect(event.sdk?.version).toBe(dependencies["@sentry/react"]);
    expect(event.tags).toMatchObject({ organization_id: "org-a", role: "admin", phase: "mutation" });
    expect(event.user).toEqual({ id: "actor-a" });
    for (const privateValue of ["arbitrary-secret", "audit@example.com", "AUDIT_NOT_A_REAL_KEY"]) expect(JSON.stringify(event)).not.toContain(privateValue);
  });

  it("cambia empresa, limpia breadcrumbs previos y retira identidad al salir", async () => {
    Sentry.init(options());
    syncSentryIdentity({ userId: "actor-a", organizationId: "org-a", role: "admin", workspace: "organization" });
    Sentry.addBreadcrumb({ message: "old-company-operation" });
    syncSentryIdentity({ userId: "actor-b", organizationId: "org-b", role: "sales", workspace: "organization" });
    Sentry.captureMessage("new-company-operation", "error");
    await Sentry.flush(1000);
    const event = events()[0] as Sentry.Event;
    expect(event.tags?.organization_id).toBe("org-b");
    expect(event.contexts?.route?.route).toBe("/");
    expect(JSON.stringify(event)).not.toContain("old-company-operation");
    clearSentryIdentity();
    Sentry.captureMessage("signed-out", "error");
    await Sentry.flush(1000);
    const signedOut = events()[1] as Sentry.Event;
    expect(signedOut.user?.id).toBeUndefined();
    expect(signedOut.tags?.organization_id).toBeUndefined();
    expect(signedOut.tags?.role).toBeUndefined();
  });

  it("suprime validaciones, conflictos esperados y warnings", async () => {
    Sentry.init(options());
    captureOperationalError(new Error("Validación"), { errorCode: "VALIDATION_FAILED" });
    captureOperationalError(Object.assign(new Error("Conflicto"), { status: 409 }), { errorCode: "UNKNOWN" });
    captureOperationalError(new Error("Aviso"), { severity: "warning", errorCode: "UNKNOWN" });
    await Sentry.flush(1000);
    expect(events()).toHaveLength(0);
  });

  it("captura fallos sin enviar spans ni activar Replay cuando tracesSampleRate=0, incluso con flag antiguo", async () => {
    vi.stubEnv("VITE_SENTRY_REPLAY", "1");
    vi.stubEnv("VITE_SENTRY_TRACES_SAMPLE_RATE", "0");
    const config = options();
    expect(config.tracesSampleRate).toBe(0);
    expect(config.replaysSessionSampleRate).toBe(0);
    expect(config.replaysOnErrorSampleRate).toBe(0);
    Sentry.init(config);
    syncSentryIdentity({ userId: "actor-a", organizationId: "org-a", role: "admin", workspace: "organization" });
    Sentry.startSpan({ name: "/customers/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d", attributes: { "url.full": "/auth#access_token=opaque", "params.id": "private-id" } }, () => {});
    captureOperationalError(new Error("Fallo de consulta"), { phase: "query", errorCode: "INTERNAL_ERROR" });
    await Sentry.flush(1000);
    const itemTypes = envelopes.flatMap((envelope) => envelope[1].map((item) => item[0].type));
    for (const type of ["span", "transaction", "replay_event", "replay_recording", "log", "metric"]) expect(itemTypes).not.toContain(type);
    expect(events()).toHaveLength(1);
    expect((events()[0] as Sentry.Event).tags?.organization_id).toBe("org-a");
    expect(Sentry.getReplay()).toBeUndefined();
    expect(JSON.stringify(envelopes)).not.toContain("opaque");
    expect(JSON.stringify(envelopes)).not.toContain("private-id");
  });

  it("sanea spans cuando tracesSampleRate está activo (1.0) y nunca activa Replay", async () => {
    vi.stubEnv("VITE_SENTRY_TRACES_SAMPLE_RATE", "1");
    const config = options();
    expect(config.tracesSampleRate).toBe(1);
    expect(config.replaysSessionSampleRate).toBe(0);
    expect(config.replaysOnErrorSampleRate).toBe(0);
    Sentry.init(config);
    syncSentryIdentity({ userId: "actor-a", organizationId: "org-a", role: "admin", workspace: "organization" });
    Sentry.startSpan({ name: "/customers/9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d", attributes: { "url.full": "/auth#access_token=opaque", "params.id": "private-id" } }, () => {});
    await Sentry.flush(1000);
    expect(Sentry.getReplay()).toBeUndefined();
    expect(JSON.stringify(envelopes)).not.toContain("opaque");
    expect(JSON.stringify(envelopes)).not.toContain("private-id");
  });
});
