import { afterEach, describe, it, expect, vi, beforeEach } from "vitest";
import { buildErrorReport } from "../errorReport";

const sonner = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  promise: vi.fn(),
  dismiss: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: sonner }));
vi.mock("@/lib/ui/errorDetailsStore", () => ({ openErrorReport: vi.fn() }));
vi.mock("@/lib/ui/errorReport", () => ({ buildErrorReport: vi.fn((input) => ({ ...input, requestId: "report" })) }));

import {
  notifySuccess,
  notifyInfo,
  notifyWarning,
  notifyError,
  notifyValidation,
  notifyAsync,
} from "@/lib/ui/appFeedback";

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

describe("appFeedback", () => {
  it("returns the original async operation without browser crypto", async () => {
    vi.stubGlobal("crypto", undefined);
    const promise = Promise.resolve(42);
    expect(notifyAsync(promise, { loading: "Guardando…", success: "Guardado" })).toBe(promise);
    expect(sonner.promise).toHaveBeenCalledWith(promise, expect.objectContaining({ id: expect.stringMatching(/^local-/) }));
    await expect(promise).resolves.toBe(42);
  });
  it("muestra el motivo de negocio en español de una función", () => {
    notifyError({ error: new Error("El REP no está timbrado"), title: "No se pudo cancelar" });
    expect(sonner.error).toHaveBeenCalledWith("No se pudo cancelar", expect.objectContaining({
      description: "El REP no está timbrado",
    }));
  });

  it("un error desconocido usa ayuda en español y conserva la causa para copiar JSON", () => {
    const cause = new Error("Unexpected provider exception: operation uncertain");
    notifyError({ error: cause, title: "No se pudo guardar" });
    expect(sonner.error).toHaveBeenCalledWith("No se pudo guardar", expect.objectContaining({
      description: "No se confirmó la operación. Actualiza los datos para comprobar el estado del cambio.",
    }));
    expect(buildErrorReport).toHaveBeenCalledWith(expect.objectContaining({ error: cause }));
    expect(sonner.error.mock.calls[0][1].action.props.report.error).toBe(cause);
  });

  it("notifySuccess pasa título y duración por defecto", () => {
    notifySuccess("Factura creada");
    expect(sonner.success).toHaveBeenCalledWith(
      "Factura creada",
      expect.objectContaining({ duration: 3500 }),
    );
  });

  it("notifySuccess soporta description, action y durationMs override", () => {
    const action = { label: "Ver", onClick: vi.fn() };
    notifySuccess("OK", { description: "detalle", action, durationMs: 10_000 });
    expect(sonner.success).toHaveBeenCalledWith(
      "OK",
      expect.objectContaining({ description: "detalle", action, duration: 10_000 }),
    );
  });

  it("notifyInfo usa duración 4000", () => {
    notifyInfo("Sin pólizas pendientes");
    expect(sonner.info).toHaveBeenCalledWith(
      "Sin pólizas pendientes",
      expect.objectContaining({ duration: 4000 }),
    );
  });

  it("notifyWarning acepta string y objeto", () => {
    notifyWarning("Cuidado");
    expect(sonner.warning).toHaveBeenLastCalledWith(
      "Cuidado",
      expect.objectContaining({ duration: 6000 }),
    );

    notifyWarning({ title: "Cuidado", description: "detalle" });
    expect(sonner.warning).toHaveBeenLastCalledWith(
      "Cuidado",
      expect.objectContaining({ description: "detalle", duration: 6000 }),
    );
  });

  it("notifyValidation usa aviso corto con diagnóstico", () => {
    notifyValidation({ message: "Monto > 0" });
    expect(sonner.warning).toHaveBeenCalledWith(
      "Revisa los datos",
      expect.objectContaining({ description: "Monto > 0", duration: 5000 }),
    );
    expect(sonner.warning.mock.calls[0][1].action.props.report).toBeDefined();
  });

  it("notifyError critical → duración Infinity, con closeButton y acción", () => {
    notifyError({ error: new Error("boom"), title: "Falló" });
    const [, opts] = sonner.error.mock.calls[0];
    expect(opts.duration).toBe(Infinity);
    expect(opts.closeButton).toBe(true);
    expect(opts.action.props.onDetails).toBeTypeOf("function");
    opts.action.props.onDetails();
    expect(sonner.dismiss).toHaveBeenCalledWith(opts.id);
  });

  it("notifyError severity=warning → duración finita (6s)", () => {
    notifyError({ error: new Error("dup"), title: "Duplicado", severity: "warning" });
    const [, opts] = sonner.warning.mock.calls[0];
    expect(opts.duration).toBe(6000);
  });

  it("notifyError sin error → usa message como fuente del reporte", () => {
    notifyError({ message: "Algo pasó", title: "Error" });
    expect(sonner.error).toHaveBeenCalled();
  });

  it("notifyAsync delega en toast.promise y devuelve la promesa original", async () => {
    const promise = Promise.resolve(42);
    const result = notifyAsync(promise, { loading: "Timbrando…", success: (n) => `OK ${n}` });
    expect(sonner.promise).toHaveBeenCalledTimes(1);
    await expect(result).resolves.toBe(42);
  });

  it("el fallo async conserva el error original y actualiza el toast en vez de crear otro", async () => {
    const promise = Promise.resolve(42);
    notifyAsync(promise, { loading: "Actualizando calendario…", success: "Actualizado", error: "No se pudo actualizar" });
    const failure = Object.assign(new Error("Sin conexión"), { status: 503 });
    const result = sonner.promise.mock.calls[0][1].error(failure);
    expect(result).toMatchObject({ message: "No se pudo actualizar", duration: Infinity, closeButton: true });
    expect(result).not.toHaveProperty("id");
    expect(result.action.props.onDetails).toBeTypeOf("function");
    result.action.props.onDetails();
    expect(sonner.dismiss).toHaveBeenCalledWith(sonner.promise.mock.calls[0][1].id);
    expect(buildErrorReport).toHaveBeenLastCalledWith(expect.objectContaining({ error: failure }));
    await promise;
  });

  it("el texto contextual del llamador se utiliza sin duplicarlo debajo", () => {
    notifyError({ error: new Error("No se pudo exportar"), message: "No se pudo exportar" });
    expect(sonner.error).toHaveBeenCalledWith("No se pudo exportar", expect.objectContaining({ description: undefined }));
  });

  it("errores técnicos en inglés con la palabra 'no' caen al mensaje seguro en español", () => {
    notifyError({
      error: new Error("JSON object requested, multiple (or no) rows returned"),
      title: "Error al cargar",
    });
    expect(sonner.error).toHaveBeenCalledWith(
      "Error al cargar",
      expect.objectContaining({
        description: "No se confirmó la operación. Actualiza los datos para comprobar el estado del cambio.",
      }),
    );
  });

  it("errores de negocio en español sin acentos pero con palabras españolas pasan tal cual", () => {
    notifyError({
      error: new Error("El registro para este cliente no puede editarse"),
      title: "No se pudo guardar",
    });
    expect(sonner.error).toHaveBeenCalledWith(
      "No se pudo guardar",
      expect.objectContaining({
        description: "El registro para este cliente no puede editarse",
      }),
    );
  });

  it("firmas técnicas en inglés con acentos citados caen al mensaje seguro en español", () => {
    notifyError({
      error: new Error('invalid input syntax for type uuid: "póliza"'),
      title: "No se pudo guardar",
    });
    expect(sonner.error).toHaveBeenCalledWith(
      "No se pudo guardar",
      expect.objectContaining({
        description: "No se confirmó la operación. Actualiza los datos para comprobar el estado del cambio.",
      }),
    );
  });

  it("notifyError respeta durationMs override y severidad traducida por translatePgError", () => {
    notifyError({
      error: { code: "23505", message: "duplicate key value violates unique constraint" },
      title: "No se pudo guardar",
      durationMs: 10_000,
    });
    expect(sonner.warning).toHaveBeenCalledWith(
      "No se pudo guardar",
      expect.objectContaining({ duration: 10_000 }),
    );
  });
});
