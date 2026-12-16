/**
 * Schemas Zod compartidos para validaciones de dominio recurrentes.
 *
 * Centraliza refinements que antes vivían inline en cada schema de formulario
 * (customers, suppliers, accounts-payable, portal, invoices, crm, operations),
 * garantizando que un cambio en la regla se refleje en toda la app.
 *
 * Convención: los helpers son **fábricas** (funciones) para preservar la
 * naturaleza inmutable de Zod y permitir componer con `.optional()`, `.nullable()`,
 * `.transform()`, etc., sin efectos colaterales entre consumidores.
 *
 * Zod 4: usamos los validadores top-level (`z.email`, `z.uuid`, etc.) por su
 * mejor tree-shaking y por evitar los helpers deprecados de `z.string()`.
 */
import "@/lib/forms/zodConfig";
import { z } from "zod";
import { isValidRegimenFiscalCode, regimenAplicaPersona, tipoPersonaFromRfc } from "@/lib/fiscal/regimenFiscal";
import { hasValidRfcChecksum } from "@/lib/fiscal/rfcChecksum";
import { RFC_REGEX } from "@/lib/fiscal/rfcPattern";

// ---------------------------------------------------------------------------
// Email opcional — acepta cadena vacía o email válido.
// Usado por: customers/suppliers/supplier-contacts.
// ---------------------------------------------------------------------------

/**
 * Campo de email opcional. Default `""` para RHF (evita `undefined` en inputs
 * controlados). Válido si es cadena vacía o pasa el parser de email de Zod 4
 * top-level `z.email()`.
 */
export const optionalEmail = () =>
  z
    .string()
    .default("")
    .refine((v) => !v || z.email().safeParse(v).success, {
      message: "Correo electrónico inválido",
    });

// ---------------------------------------------------------------------------
// RFC (Registro Federal de Contribuyentes, México)
// Formato: 3-4 letras + 6 dígitos (AAMMDD) + 3 alfanuméricos (homoclave).
// Persona moral: 12 caracteres. Persona física: 13.
// ---------------------------------------------------------------------------



/**
 * RFC opcional. Trim + uppercase para normalizar entrada del usuario.
 * Valida formato y dígito verificador solo si hay valor.
 */
export const rfcOptional = () =>
  z
    .string()
    .default("")
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => !v || RFC_REGEX.test(v), { message: "RFC inválido (formato AAAA000000AAA)" })
    // A4-05: el RFC capturado en clientes/proveedores termina en el CFDI; se
    // valida el dígito verificador desde la captura, no hasta el timbrado.
    .refine((v) => !v || !RFC_REGEX.test(v) || hasValidRfcChecksum(v), {
      message: "RFC inválido: el dígito verificador no coincide",
    });


/**
 * RFC obligatorio (uso fiscal: emisor, receptor de CFDI).
 * Trim + uppercase + validación estricta.
 */
export const rfcRequired = () =>
  z
    .string()
    .min(1, "RFC requerido")
    .transform((v) => v.trim().toUpperCase())
    .refine((v) => RFC_REGEX.test(v), { message: "RFC inválido (formato AAAA000000AAA)" })
    // A4-05: además del formato, se verifica el dígito verificador del SAT.
    .refine((v) => !RFC_REGEX.test(v) || hasValidRfcChecksum(v), {
      message: "RFC inválido: el dígito verificador no coincide",
    });

// ---------------------------------------------------------------------------
// CLABE bancaria (18 dígitos, México)
// ---------------------------------------------------------------------------

export const CLABE_REGEX = /^[0-9]{18}$/;

/**
 * Predicado puro para validar una CLABE. Acepta `null`/`undefined`/`""` como
 * válido (uso opcional). Trim implícito para tolerar espacios.
 */
function hasValidClabeCheckDigit(clabe: string): boolean {
  const weights = [3, 7, 1] as const;
  const sum = [...clabe.slice(0, 17)].reduce((total, char, index) => {
    return total + (Number(char) * weights[index % weights.length]) % 10;
  }, 0);
  return (10 - (sum % 10)) % 10 === Number(clabe[17]);
}

export const isValidClabe = (v: string | null | undefined): boolean => {
  if (!v) return true;
  const clabe = v.trim();
  if (!clabe) return true;
  return CLABE_REGEX.test(clabe)
    && clabe !== "0".repeat(18)
    && hasValidClabeCheckDigit(clabe);
};

/**
 * Campo CLABE opcional para formularios (default `""`, valida 18 dígitos si hay valor).
 */
export const clabeOptional = (message = "La CLABE debe tener 18 dígitos") =>
  z
    .string()
    .default("")
    .refine(isValidClabe, { message });

// ---------------------------------------------------------------------------
// Montos numéricos.
// ---------------------------------------------------------------------------

/**
 * Monto numérico **estricto** > 0. NO coerciona strings.
 *
 * Usar cuando el input proviene de un componente que ya emite `number`
 * (`CurrencyField`, `NumberField`). Si el `<input>` es HTML nativo y emite
 * string, usar `positiveAmountCoerced()`.
 */
export const positiveAmount = (message = "El monto debe ser mayor a 0") =>
  z.number({ error: message }).positive(message);

/**
 * Monto numérico > 0 con **coerción** de string → number.
 *
 * Usar cuando el input viene de un `<input type="number">` nativo que emite
 * string, o de imports XML/CFDI donde los montos llegan como texto.
 */
export const positiveAmountCoerced = (message = "El monto debe ser mayor a 0") =>
  z.coerce.number({ error: message }).positive(message);

/**
 * Monto numérico ≥ 0 con coerción. Útil para subtotales, impuestos y
 * retenciones que pueden ser 0 pero no negativos.
 */
export const nonNegativeAmountCoerced = (message = "No puede ser negativo") =>
  z.coerce.number({ error: message }).nonnegative(message);


// ---------------------------------------------------------------------------
// Régimen fiscal SAT (A4B-08 / A4B-09)
// ---------------------------------------------------------------------------


/**
 * Régimen fiscal opcional validado contra el catálogo vigente del SAT.
 * Permite cadena vacía (registros incompletos). `rfcFieldName` indica el
 * campo del mismo objeto del que se deriva el tipo de persona (12 = moral,
 * 13 = física) para el refinement cruzado de aplicabilidad.
 */
export const regimenFiscalOptional = () =>
  z
    .string()
    .default("")
    .refine((v) => v === "" || isValidRegimenFiscalCode(v), {
      message: "Régimen fiscal inválido: no pertenece al catálogo del SAT",
    });

/**
 * Refinement cruzado a agregar con `.superRefine` (o `.refine` a nivel
 * objeto): valida que el régimen fiscal capturado aplique al tipo de persona
 * derivado del RFC. Si el RFC o el régimen están vacíos, o el RFC no tiene
 * una longitud reconocible, no se valida (evita bloquear registros
 * incompletos).
 */
export function regimenFiscalMatchesRfc(rfc: string, regimenFiscal: string): boolean {
  if (!rfc || !regimenFiscal) return true;
  const tipoPersona = tipoPersonaFromRfc(rfc);
  if (!tipoPersona) return true;
  return regimenAplicaPersona(regimenFiscal, tipoPersona);
}
