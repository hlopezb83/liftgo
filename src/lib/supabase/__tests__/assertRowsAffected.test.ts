import { describe, expect, it } from "vitest";
import { assertRowsAffected } from "../assertRowsAffected";

describe("assertRowsAffected", () => {
  it("throws contextual error when data is null or empty", () => {
    expect(() => assertRowsAffected(null, "Actualizar reserva")).toThrow(
      "Actualizar reserva: no se modificó ningún registro. Verifica tus permisos o que el registro exista.",
    );
    expect(() => assertRowsAffected([], "Eliminar partida")).toThrow(
      "Eliminar partida: no se modificó ningún registro. Verifica tus permisos o que el registro exista.",
    );
  });

  it("does not throw when at least one row is returned", () => {
    expect(() => assertRowsAffected([{ id: "row-1" }], "Actualizar reserva")).not.toThrow();
  });
});
