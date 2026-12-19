import { describe, it, expect } from "vitest";
import { classifyFacturapiError } from "../facturapiErrors";

describe("classifyFacturapiError", () => {
  it("CFDI40148 → apunta al código postal", () => {
    const r = classifyFacturapiError("CFDI40148: campo inválido");
    expect(r.kind).toBe("receptor_data");
    expect(r.message).toMatch(/código postal/i);
  });

  it("mensaje literal DomicilioFiscalReceptor cae en CFDI40148 (CP)", () => {
    const raw =
      "invoice_stamping_failed: Validación de timbrado: El campo DomicilioFiscalReceptor del receptor, debe pertenecer al nombre asociado al RFC registrado en el campo Rfc del Receptor.";
    const r = classifyFacturapiError(raw);
    expect(r.kind).toBe("receptor_data");
    expect(r.message).toMatch(/código postal/i);
  });

  it("CFDI40147 → apunta al código postal del receptor", () => {
    const r = classifyFacturapiError("CFDI40147: código postal no existe en el catálogo");
    expect(r.kind).toBe("receptor_data");
    expect(r.code).toBe("CFDI40147");
    expect(r.message).toMatch(/código postal/i);
  });

  it("CFDI40145 → apunta a la razón social", () => {
    const r = classifyFacturapiError("CFDI40145: nombre inválido");
    expect(r.kind).toBe("receptor_data");
    expect(r.code).toBe("CFDI40145");
    expect(r.message).toMatch(/razón social/i);
  });

  it("CFDI40161 → apunta a Uso CFDI incompatible", () => {
    const r = classifyFacturapiError("CFDI40161: clave UsoCFDI no corresponde al régimen");
    expect(r.kind).toBe("receptor_data");
    expect(r.code).toBe("CFDI40161");
    expect(r.message).toMatch(/uso cfdi/i);
  });

  it("error de CSD sigue clasificándose como csd", () => {
    const r = classifyFacturapiError("certificate expired");
    expect(r.kind).toBe("csd");
  });

  it("error desconocido cae en unknown", () => {
    const r = classifyFacturapiError("something weird happened");
    expect(r.kind).toBe("unknown");
  });

  it("error desconocido con JSON, HTML o error técnico en inglés devuelve resumen seguro y conserva raw", () => {
    const jsonRaw = '{"status":502,"detail":"upstream failure"}';
    const jsonResult = classifyFacturapiError(jsonRaw);
    expect(jsonResult.kind).toBe("unknown");
    expect(jsonResult.raw).toBe(jsonRaw);
    expect(jsonResult.message).toMatch(/soporte/i);

    const htmlRaw = "<html><body>502 Bad Gateway</body></html>";
    const htmlResult = classifyFacturapiError(htmlRaw);
    expect(htmlResult.raw).toBe(htmlRaw);
    expect(htmlResult.message).toMatch(/soporte/i);

    const techRaw = "TypeError: fetch failed";
    const techResult = classifyFacturapiError(techRaw);
    expect(techResult.raw).toBe(techRaw);
    expect(techResult.message).toMatch(/soporte/i);
  });
});
