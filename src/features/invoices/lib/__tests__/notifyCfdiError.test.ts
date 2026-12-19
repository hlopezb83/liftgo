import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  notifyError: vi.fn().mockReturnValue("toast-1"),
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: state.notifyError,
}));

import { notifyCfdiError } from "../notifyCfdiError";

describe("notifyCfdiError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("translates SAT/PAC error codes with warning severity and safe context", () => {
    const rawPac = { message: "Error 302: Sello digital inválido en CFDI" };

    const toastId = notifyCfdiError({
      error: rawPac,
      folio: "FAC-0042",
      receptorRfc: "XAXX010101000",
      uuid: "11111111-1111-4111-8111-111111111111",
      phase: "Timbrado",
    });

    expect(toastId).toBe("toast-1");
    expect(state.notifyError).toHaveBeenCalledWith({
      error: rawPac,
      title: "Timbrado: Sello inválido",
      description: expect.stringContaining("sello digital"),
      phase: "Timbrado",
      severity: "warning",
      durationMs: 10_000,
      dedupeKey: "cfdi:FAC-0042:SAT-302",
      context: {
        codigoSat: "SAT-302",
        tipoDeFalla: "csd",
        folio: "FAC-0042",
        receptorRfc: "XAXX010101000",
        uuid: "11111111-1111-4111-8111-111111111111",
        respuestaCompletaDelPac: "Error 302: Sello digital inválido en CFDI",
      },
    });
  });

  it("falls back to critical severity, generic title, and s/folio dedupeKey on unknown errors", () => {
    const unknownErr = { detail: "Unexpected gateway timeout" };

    notifyCfdiError({
      error: unknownErr,
      phase: "Cancelación",
    });

    expect(state.notifyError).toHaveBeenCalledWith({
      error: unknownErr,
      title: "No se pudo completar el cancelación",
      description: expect.any(String),
      phase: "Cancelación",
      severity: "critical",
      dedupeKey: "cfdi:s/folio:unknown",
      context: {
        codigoSat: null,
        tipoDeFalla: "unknown",
        folio: null,
        receptorRfc: null,
        uuid: null,
        respuestaCompletaDelPac: '{"detail":"Unexpected gateway timeout"}',
      },
    });
  });

  it("handles circular error objects safely without throwing", () => {
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;

    notifyCfdiError({ error: circular, uuid: "uuid-9" });

    expect(state.notifyError).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: "Timbrado CFDI",
        dedupeKey: "cfdi:uuid-9:unknown",
        context: expect.objectContaining({
          uuid: "uuid-9",
          respuestaCompletaDelPac: "[object Object]",
        }),
      }),
    );
  });
});
