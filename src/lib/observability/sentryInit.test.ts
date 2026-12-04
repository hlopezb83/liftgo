import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const sdk = vi.hoisted(() => ({
  init: vi.fn(), setTag: vi.fn(), getClient: vi.fn(),
}));
vi.mock("@sentry/react", () => sdk);
import { createClientSentryOptions, initClientSentry } from "./sentry";

beforeEach(() => { vi.clearAllMocks(); sdk.getClient.mockReturnValue(undefined); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("arranque explícito del cliente", () => {
  it("un fallo de inicialización no detiene la hidratación del ERP", () => {
    vi.stubEnv("MODE", "production");
    sdk.init.mockImplementationOnce(() => { throw new Error("SDK startup failed"); });
    expect(() => initClientSentry()).not.toThrow();
    expect(sdk.init).toHaveBeenCalledTimes(1);
  });

  it("no inicializa ni transmite en pruebas/desarrollo o SSR", () => {
    vi.stubEnv("MODE", "test"); initClientSentry();
    vi.stubEnv("MODE", "development"); vi.stubEnv("VITE_SENTRY_FORCE", ""); initClientSentry();
    vi.stubEnv("MODE", "production"); vi.stubGlobal("window", undefined); initClientSentry();
    expect(sdk.init).not.toHaveBeenCalled();
  });
  it("un DSN vacío permite deshabilitar el monitoreo", () => {
    vi.stubEnv("MODE", "production"); vi.stubEnv("VITE_SENTRY_DSN", ""); initClientSentry();
    expect(sdk.init).not.toHaveBeenCalled();
  });
  it("un DSN loopback sintético inicializa el cliente pero descarta envíos sin opt-in", async () => {
    vi.stubEnv("MODE", "production");
    vi.stubEnv("VITE_SENTRY_DSN", "http://public@127.0.0.1:54322/1");
    initClientSentry();
    expect(sdk.init).toHaveBeenCalledTimes(1);
    const opts = sdk.init.mock.calls[0][0];
    expect(opts.enabled).toBe(false);
    expect(opts.sendClientReports).toBe(false);
    expect(opts.beforeSend?.({ message: "test" } as never, {} as never)).toBeNull();
    const transport = opts.transport?.({} as never);
    await expect(transport?.send(new Uint8Array())).resolves.toEqual({ statusCode: 200 });
    await expect(transport?.flush(100)).resolves.toBe(true);
  });
  it("inicializa en producción una sola vez con tunnel, traces apagadas por defecto y Replay apagado", () => {
    vi.stubEnv("MODE", "production"); vi.stubEnv("VITE_SENTRY_REPLAY", "1");
    sdk.init.mockImplementation(() => sdk.getClient.mockReturnValue({}));
    initClientSentry(); initClientSentry();
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init.mock.calls[0][0]).toMatchObject({
      tunnel: "/api/sentry-tunnel",
      environment: "production",
      tracesSampleRate: 0, replaysSessionSampleRate: 0, replaysOnErrorSampleRate: 0,
    });
  });
  it("respeta VITE_SENTRY_ENVIRONMENT, opt-in de VITE_SENTRY_TRACES_SAMPLE_RATE y VITE_SENTRY_TUNNEL vacío", () => {
    vi.stubEnv("MODE", "production");
    vi.stubEnv("VITE_SENTRY_ENVIRONMENT", "preview");
    vi.stubEnv("VITE_SENTRY_TRACES_SAMPLE_RATE", "0.05");
    vi.stubEnv("VITE_SENTRY_TUNNEL", "");
    initClientSentry();
    expect(sdk.init.mock.calls[0][0]).toMatchObject({
      environment: "preview",
      tracesSampleRate: 0.05,
      tunnel: undefined,
    });
  });
  it("elimina breadcrumbs de console e interacción y no oculta fallos de chunks", () => {
    const config = createClientSentryOptions("production", "https://public@example.com/1");
    for (const category of ["console", "ui.input", "ui.click"]) expect(config.beforeBreadcrumb?.({ category })).toBeNull();
    expect(config.ignoreErrors).not.toContain("Failed to fetch dynamically imported module");
    expect(config.beforeSendLog?.({ level: "error", body: "private" } as never)).toBeNull();
    expect(config.beforeSendMetric?.({ name: "private" } as never)).toBeNull();
  });

  it("en beforeSend descarta errores de red cuando el navegador está sin conexión", () => {
    const spy = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    const config = createClientSentryOptions("production", "https://public@example.com/1");
    for (const msg of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      expect(config.beforeSend?.({ exception: { values: [{ value: msg }] } } as never, {} as never)).toBeNull();
    }
    spy.mockReturnValue(true);
    expect(config.beforeSend?.({ exception: { values: [{ value: "Failed to fetch" }] } } as never, {} as never)).not.toBeNull();
  });
});
