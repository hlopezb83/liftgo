import { describe, expect, it } from "vitest";
import {
  assertEmisorMatchesSupplier,
  assertPagoMatchesInvoice,
  decodeRepXml,
  extractRepUuid,
  MAX_BASE64_CHARS,
  validateRepInput,
  type RepGuards,
} from "../supplierRep.validation";

class TestHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const guards: RepGuards = {
  HttpError: TestHttpError as unknown as RepGuards["HttpError"],
  isUUID: (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value),
};

const toB64 = (text: string) => Buffer.from(text, "utf8").toString("base64");
const PAYMENT_ID = "10000000-0000-4000-8000-000000000001";
const BILL_UUID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const REP_UUID = "11111111-2222-4333-8444-555555555555";

const buildRepXml = ({
  tipo = "P",
  emisorRfc = "AAA010101AAA",
  monto = "100.00",
  doctoUuid = BILL_UUID,
  timbreUuid = REP_UUID,
  includePago = true,
}: {
  tipo?: string;
  emisorRfc?: string;
  monto?: string;
  doctoUuid?: string;
  timbreUuid?: string;
  includePago?: boolean;
} = {}) => `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:pago20="http://www.sat.gob.mx/Pagos20" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" TipoDeComprobante="${tipo}">
  <cfdi:Emisor Rfc="${emisorRfc}" />
  <cfdi:Complemento>
    ${includePago ? `<pago20:Pagos Version="2.0"><pago20:Pago Monto="${monto}"><pago20:DoctoRelacionado IdDocumento="${doctoUuid}" ImpPagado="${monto}" /></pago20:Pago></pago20:Pagos>` : ""}
    ${timbreUuid ? `<tfd:TimbreFiscalDigital UUID="${timbreUuid}" />` : ""}
  </cfdi:Complemento>
</cfdi:Comprobante>`;

function expectHttp(fn: () => unknown, status: number, text: string | RegExp) {
  try {
    fn();
    expect.unreachable("Expected HttpError");
  } catch (err) {
    expect(err).toBeInstanceOf(TestHttpError);
    expect((err as TestHttpError).status).toBe(status);
    expect((err as TestHttpError).message).toMatch(text);
  }
}

describe("supplierRep.validation", () => {
  it("validates payment_id, required xml_base64, and 5MB limits", () => {
    expectHttp(() => validateRepInput(guards, { payment_id: "bad", xml_base64: "YQ==" }), 400, /payment_id inválido/);
    expectHttp(() => validateRepInput(guards, { payment_id: PAYMENT_ID, xml_base64: "" }), 400, /xml_base64 es obligatorio/);
    expectHttp(
      () => validateRepInput(guards, { payment_id: PAYMENT_ID, xml_base64: "A".repeat(MAX_BASE64_CHARS + 4) }),
      413,
      /XML excede/,
    );
    expectHttp(
      () => validateRepInput(guards, {
        payment_id: PAYMENT_ID,
        xml_base64: "YQ==",
        pdf_base64: "A".repeat(MAX_BASE64_CHARS + 4),
      }),
      413,
      /PDF excede/,
    );
    expect(() => validateRepInput(guards, { payment_id: PAYMENT_ID, xml_base64: toB64(buildRepXml()) })).not.toThrow();
  });

  it("decodes base64 XML and rejects malformed or non-P documents", () => {
    expectHttp(() => decodeRepXml(guards, "%%%not-base64%%%"), 400, /base64/);
    expectHttp(() => decodeRepXml(guards, toB64("<cfdi:Comprobante><unclosed>")), 400, /malformado/);
    expectHttp(() => decodeRepXml(guards, toB64(buildRepXml({ tipo: "I" }))), 400, /TipoDeComprobante distinto de P/);
    expect(decodeRepXml(guards, toB64(buildRepXml()))).toContain('TipoDeComprobante="P"');
  });

  it("verifies emisor RFC against supplier RFC", () => {
    const xml = buildRepXml({ emisorRfc: " aaa010101aaa " });
    expectHttp(() => assertEmisorMatchesSupplier(guards, xml, { rfc: "" }), 400, /no tiene RFC/);
    expectHttp(() => assertEmisorMatchesSupplier(guards, xml, { rfc: "BBB010101BBB" }), 400, /no coincide/);
    expect(() => assertEmisorMatchesSupplier(guards, xml, { rfc: "AAA010101AAA" })).not.toThrow();
  });

  it("verifies Pago node matches invoice UUID and expected amount within tolerance", () => {
    expectHttp(() => assertPagoMatchesInvoice(guards, buildRepXml({ includePago: false }), BILL_UUID, 100), 400, /no contiene nodos Pago/);
    expectHttp(() => assertPagoMatchesInvoice(guards, buildRepXml(), "99999999-9999-4999-8999-999999999999", 100), 400, /no incluye la factura/);
    expectHttp(() => assertPagoMatchesInvoice(guards, buildRepXml({ monto: "90.00" }), BILL_UUID, 100), 400, /monto no coincide/);
    expect(() => assertPagoMatchesInvoice(guards, buildRepXml({ monto: "100.005" }), BILL_UUID.toUpperCase(), 100)).not.toThrow();
  });

  it("extracts valid TimbreFiscalDigital UUID", () => {
    expectHttp(() => extractRepUuid(guards, buildRepXml({ timbreUuid: "" })), 400, /UUID válido/);
    expectHttp(() => extractRepUuid(guards, buildRepXml({ timbreUuid: "not-a-uuid" })), 400, /UUID válido/);
    expect(extractRepUuid(guards, buildRepXml())).toBe(REP_UUID);
  });
});
