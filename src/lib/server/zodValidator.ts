import "@/lib/forms/zodConfig";
import type { z } from "zod";

/**
 * Error HTTP 400 ligero para validadores de entrada isomórficos.
 * Evita importar módulos `.server` o clientes de base de datos en `*.functions.ts`.
 */
export class ValidationHttpError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Construye un validador en tiempo de ejecución para `.validator(...)` de
 * `createServerFn`. Valida `data` con `schema` antes de ejecutar middlewares o
 * handlers y lanza un error HTTP 400 limpio si la entrada es nula o malformada.
 */
export function zodValidator<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  errorMessage?: string,
): (data: z.input<TSchema>) => z.output<TSchema> {
  return (data: z.input<TSchema>): z.output<TSchema> => {
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const detail = parsed.error.issues[0]?.message;
      throw new ValidationHttpError(errorMessage ?? detail ?? "Invalid input");
    }
    return parsed.data;
  };
}
