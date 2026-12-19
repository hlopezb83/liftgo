import { describe, expect, it } from "vitest";
import { redactPII, scrubEvent, scrubUrl } from "./scrubPII";

// A JWT-shaped value for redaction only. The unsupported algorithm and dummy
// signature make it unusable for authentication; no published token is copied.
function makeJwtShapedFixture(): string {
  const encode = (value: Record<string, string>) => btoa(JSON.stringify(value))
    .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return `${encode({ alg: "fixture-only", typ: "JWT" })}.${encode({ sub: "redaction-fixture" })}.intentionally_invalid_signature`;
}

describe("redactPII", () => {
  it("redacta email, RFC, CURP y JWT en un solo mensaje", () => {
    const jwt = makeJwtShapedFixture();
    const raw =
      `Falla al facturar juan.perez@acme.mx (RFC XAXX010101000, CURP HEGG560427MVZRRL04) token ${jwt}`;
    const out = redactPII(raw);
    expect(out).not.toMatch(/juan\.perez/);
    expect(out).not.toMatch(/XAXX010101000/);
    expect(out).not.toMatch(/HEGG560427/);
    expect(out).not.toContain(jwt);
    expect(out).toContain("[REDACTED]");
  });

  it("redacta completamente un JWT sintético aunque su firma no sea válida", () => {
    const jwt = makeJwtShapedFixture();
    expect(redactPII(`before ${jwt} after`)).toBe("before [REDACTED] after");
  });

  it("preserva texto con puntos que no tiene forma de JWT", () => {
    const raw = "release build.2026.10 completed";
    expect(redactPII(raw)).toBe(raw);
  });

  it("preserva el mensaje operativo (código de error, folio no-PII)", () => {
    const raw = "invoice FAC-0094 no encontrada (status=404)";
    expect(redactPII(raw)).toBe(raw);
  });

  it("no rompe con null/undefined", () => {
    expect(redactPII(null)).toBe("");
    expect(redactPII(undefined)).toBe("");
  });

  it("redacta teléfonos mexicanos pero preserva timestamps Unix y códigos técnicos de 10 dígitos", () => {
    expect(redactPII("Contacto +52 81 1234 5678")).toBe("Contacto [REDACTED]");
    expect(redactPII("Tel: (81) 1234-5678 y 8112345678")).toBe("Tel: [REDACTED] y [REDACTED]");
    expect(redactPII("fallo en ts=1732750000 epoch=1700000001")).toBe("fallo en ts=1732750000 epoch=1700000001");
    expect(redactPII("error code=8112345678")).toBe("error code=8112345678");
  });

  it("redacta RFC y CURP en minúsculas", () => {
    const out = redactPII("rfc xaxx010101000 curp hegg560427mvzrrl04");
    expect(out).not.toContain("xaxx010101000");
    expect(out).not.toContain("hegg560427mvzrrl04");
    expect(out).toBe("rfc [REDACTED] curp [REDACTED]");
  });

  it("redacta RFC que inicia con Ñ o & y tokens sb_secret_", () => {
    const fakeSbSecret = ["sb", "secret", "abc123", "XYZ"].join("_");
    expect(redactPII("rfc ÑXX010101000 y &XX010101000")).toBe("rfc [REDACTED] y [REDACTED]");
    expect(redactPII(`key=${fakeSbSecret}`)).toBe("key=[REDACTED]");
  });
});

describe("scrubUrl", () => {
  it("elimina filtros completos, incluidos identificadores y claves desconocidas", () => {
    const url = scrubUrl("/portal/statement?token=abc.def.ghi&customer=42");
    expect(url).toBe("/portal/statement");
  });

  it("redacta email embebido en el path", () => {
    const url = scrubUrl("https://app.liftgo.mx/clientes/juan@acme.mx/detalle");
    expect(url).not.toMatch(/juan@acme/);
    expect(url).toContain("[REDACTED]");
  });

  it("es tolerante a URLs relativas malformadas", () => {
    const url = scrubUrl("javascript:void(0)?token=xxx");
    expect(url).not.toContain("xxx");
  });
});

describe("scrubEvent", () => {
  it("elimina email/username/ip del bloque user, preserva id", () => {
    const ev = scrubEvent({
      user: { id: "u_1", email: "a@b.com", username: "ana", ip_address: "1.2.3.4" },
    });
    expect(ev.user).toEqual({ id: "u_1" });
  });

  it("scrubbea exception.value, request.url, breadcrumbs y query_string", () => {
    const ev = scrubEvent({
      message: "usuario ana@x.mx no autorizada",
      request: {
        url: "https://app.liftgo.mx/api?token=xxx.yyy.zzz",
        query_string: "token=xxx.yyy.zzz",
        cookies: "sb-access-token=abc",
        headers: { Authorization: "Bearer synthetic-header-marker", "x-trace-id": "t_1" },
      },
      exception: { values: [{ value: "no se pudo cotizar para ana@x.mx" }] },
      breadcrumbs: [
        { message: "GET /clientes/ana@x.mx", data: { url: "/clientes/ana@x.mx?token=zzz" } },
      ],
    });
    expect(ev.message).not.toMatch(/ana@x/);
    expect(ev.request?.url).not.toMatch(/xxx\.yyy/);
    expect(ev.request?.query_string).toBe("[REDACTED]");
    expect(ev.request?.cookies).toBe("[REDACTED]");
    expect((ev.request?.headers as Record<string, unknown>).Authorization).toBe("[REDACTED]");
    expect((ev.request?.headers as Record<string, unknown>)["x-trace-id"]).toBe("t_1");
    expect(ev.exception?.values?.[0]?.value).not.toMatch(/ana@x/);
    expect(ev.breadcrumbs?.[0]?.message).not.toMatch(/ana@x/);
    const bcData = ev.breadcrumbs?.[0]?.data as Record<string, unknown> | undefined;
    expect(bcData?.url).not.toMatch(/ana@x/);
    expect(bcData?.url).not.toMatch(/zzz/);
  });

  it("redacta claves compuestas sensibles pero preserva identificadores técnicos", () => {
    const uuid = "12345678-1234-1234-1234-1234567890ab";
    const ev = scrubEvent({
      extra: {
        csd_password: "secret",
        fiel_password: "secret",
        private_key: "secret",
        service_role_key: "secret",
        user_email: "ana@acme.mx",
        customer_rfc: "XAXX010101000",
        event_id: uuid,
        trace_id: "0123456789abcdef0123456789abcdef",
        span_id: "0123456789abcdef",
        organization_id: uuid,
        tenant: uuid,
        request_id: uuid,
      },
    });
    expect(ev.extra).toEqual({
      csd_password: "[REDACTED]",
      fiel_password: "[REDACTED]",
      private_key: "[REDACTED]",
      service_role_key: "[REDACTED]",
      user_email: "[REDACTED]",
      customer_rfc: "[REDACTED]",
      event_id: uuid,
      trace_id: "0123456789abcdef0123456789abcdef",
      span_id: "0123456789abcdef",
      organization_id: uuid,
      tenant: uuid,
      request_id: uuid,
    });
  });
});
