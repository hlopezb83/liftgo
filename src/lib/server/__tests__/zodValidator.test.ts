import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ValidationHttpError, zodValidator } from "../zodValidator";

describe("zodValidator", () => {
  const schema = z.object({
    id: z.uuid("ID inválido"),
    name: z.string().trim().min(1, "Nombre obligatorio"),
    active: z.boolean().optional().default(true),
  });

  it("parses valid input and applies schema transforms and defaults", () => {
    const validate = zodValidator(schema);
    const id = "11111111-1111-4111-8111-111111111111";

    expect(validate({ id, name: "  LiftGo  " })).toEqual({
      id,
      name: "LiftGo",
      active: true,
    });
  });

  it.each([null, undefined, "", 42, [], {}, { id: "not-a-uuid", name: "Ok" }, { id: "11111111-1111-4111-8111-111111111111", name: "   " }])(
    "rejects malformed or null input (%j) with ValidationHttpError status 400",
    (payload) => {
      const validate = zodValidator(schema);
      let caught: unknown;
      try {
        validate(payload as never);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect(caught).toBeInstanceOf(ValidationHttpError);
      expect(caught).toMatchObject({ status: 400, name: "HttpError" });
    },
  );

  it("uses the custom error message when provided", () => {
    const validate = zodValidator(schema, "Entrada inválida personalizada");

    expect(() => validate(null as never)).toThrowError("Entrada inválida personalizada");
    try {
      validate(null as never);
    } catch (err) {
      expect(err).toMatchObject({ status: 400 });
    }
  });

  it("only imports zod so *.functions.ts bundles remain isomorphic", () => {
    const source = readFileSync(
      join(process.cwd(), "src", "lib", "server", "zodValidator.ts"),
      "utf8",
    );
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    expect(imports).toEqual(["zod"]);
  });
});
