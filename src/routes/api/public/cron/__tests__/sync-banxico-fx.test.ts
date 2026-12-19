import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "../sync-banxico-fx";

const mockAuthenticateCronRequest = vi.fn();
const mockTriggerBanxicoSync = vi.fn();
const mockCaptureServerError = vi.fn();

vi.mock("@/integrations/supabase/cron-auth", () => ({
  authenticateCronRequest: (...args: unknown[]) => mockAuthenticateCronRequest(...args),
}));

vi.mock("@/lib/fx/banxicoSync.server", () => ({
  triggerBanxicoSync: (...args: unknown[]) => mockTriggerBanxicoSync(...args),
}));

vi.mock("@/lib/observability/serverSentry.server", () => ({
  captureServerError: (...args: unknown[]) => mockCaptureServerError(...args),
}));

function getPostHandler() {
  const server = Route.options.server as {
    handlers: {
      POST: (ctx: { request: Request }) => Promise<Response>;
    };
  };
  return server.handlers.POST;
}

describe("POST /api/public/cron/sync-banxico-fx", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the denial response when authenticateCronRequest denies the request", async () => {
    const deniedResponse = new Response("Unauthorized", { status: 401 });
    mockAuthenticateCronRequest.mockResolvedValue(deniedResponse);

    const request = new Request("https://example.com/api/public/cron/sync-banxico-fx", {
      method: "POST",
    });
    const response = await getPostHandler()({ request });

    expect(response).toBe(deniedResponse);
    expect(mockAuthenticateCronRequest).toHaveBeenCalledWith(request);
    expect(mockTriggerBanxicoSync).not.toHaveBeenCalled();
    expect(mockCaptureServerError).not.toHaveBeenCalled();
  });

  it("calls captureServerError when authenticateCronRequest returns a 5xx misconfiguration response", async () => {
    const misconfigResponse = new Response("Misconfigured", { status: 503 });
    mockAuthenticateCronRequest.mockResolvedValue(misconfigResponse);

    const request = new Request("https://example.com/api/public/cron/sync-banxico-fx", {
      method: "POST",
    });
    const response = await getPostHandler()({ request });

    expect(response).toBe(misconfigResponse);
    expect(mockTriggerBanxicoSync).not.toHaveBeenCalled();
    expect(mockCaptureServerError).toHaveBeenCalledTimes(1);
    const [capturedError, capturedContext] = mockCaptureServerError.mock.calls[0];
    expect(capturedError).toBeInstanceOf(Error);
    expect((capturedError as Error).message).toBe("Cron auth misconfigured");
    expect(capturedContext).toEqual({
      source: "cron.sync-banxico-fx",
      status: 503,
    });
  });

  it("returns 200 with cache-control: no-store on sync success", async () => {
    mockAuthenticateCronRequest.mockResolvedValue(null);
    mockTriggerBanxicoSync.mockResolvedValue({
      status: 200,
      body: { ok: true, rate: 20.15 },
    });

    const prevUrl = process.env["SUPABASE_URL"];
    const prevSecret = process.env["CRON_SECRET"];
    const prevKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    process.env["SUPABASE_URL"] = "https://supabase.test";
    process.env["CRON_SECRET"] = "cron-secret-test";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "service-role-test";

    try {
      const request = new Request("https://example.com/api/public/cron/sync-banxico-fx", {
        method: "POST",
      });
      const response = await getPostHandler()({ request });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      await expect(response.json()).resolves.toEqual({ ok: true, rate: 20.15 });
      expect(mockTriggerBanxicoSync).toHaveBeenCalledWith({
        SUPABASE_URL: "https://supabase.test",
        CRON_SECRET: "cron-secret-test",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-test",
      });
      expect(mockCaptureServerError).not.toHaveBeenCalled();
    } finally {
      process.env["SUPABASE_URL"] = prevUrl;
      process.env["CRON_SECRET"] = prevSecret;
      process.env["SUPABASE_SERVICE_ROLE_KEY"] = prevKey;
    }
  });

  it("calls captureServerError when triggerBanxicoSync returns a 5xx status", async () => {
    mockAuthenticateCronRequest.mockResolvedValue(null);
    mockTriggerBanxicoSync.mockResolvedValue({
      status: 502,
      body: { error: "Banxico upstream error" },
    });

    const request = new Request("https://example.com/api/public/cron/sync-banxico-fx", {
      method: "POST",
    });
    const response = await getPostHandler()({ request });

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ error: "Banxico upstream error" });
    expect(mockCaptureServerError).toHaveBeenCalledTimes(1);
    const [capturedError, capturedContext] = mockCaptureServerError.mock.calls[0];
    expect(capturedError).toBeInstanceOf(Error);
    expect((capturedError as Error).message).toBe("Banxico upstream error");
    expect(capturedContext).toEqual({
      source: "cron.sync-banxico-fx",
      status: 502,
    });
  });

  it("uses fallback error message for captureServerError when 5xx body has no error string", async () => {
    mockAuthenticateCronRequest.mockResolvedValue(null);
    mockTriggerBanxicoSync.mockResolvedValue({
      status: 500,
      body: {},
    });

    const request = new Request("https://example.com/api/public/cron/sync-banxico-fx", {
      method: "POST",
    });
    const response = await getPostHandler()({ request });

    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mockCaptureServerError).toHaveBeenCalledTimes(1);
    const [capturedError, capturedContext] = mockCaptureServerError.mock.calls[0];
    expect((capturedError as Error).message).toBe("Banxico sync failed");
    expect(capturedContext).toEqual({
      source: "cron.sync-banxico-fx",
      status: 500,
    });
  });
});
