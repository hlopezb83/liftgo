/**
 * Catálogo SAT c_RegimenFiscal (CFDI 4.0) compartido entre frontend y Edge Functions.
 *
 * R9-12: la matriz de aplicabilidad se verificó contra la FUENTE OFICIAL del
 * SAT (Anexo 20, catCFDI_V_4_23032023.xls / catCFDI_V_33_23032023.xls):
 * 629 y 630 aplican solo a persona física (vigencia 01-01-2024).
 */

export type TipoPersona = "fisica" | "moral";

export interface RegimenFiscalDef {
  readonly code: string;
  readonly label: string;
  readonly aplicaFisica: boolean;
  readonly aplicaMoral: boolean;
}

export const REGIMEN_FISCAL_CATALOG: readonly RegimenFiscalDef[] = [
  {
    code: "601",
    label: "601 - General de Ley Personas Morales",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "603",
    label: "603 - Personas Morales con Fines no Lucrativos",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "605",
    label: "605 - Sueldos y Salarios e Ingresos Asimilados a Salarios",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "606",
    label: "606 - Arrendamiento",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "607",
    label: "607 - Régimen de Enajenación o Adquisición de Bienes",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "608",
    label: "608 - Demás ingresos",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "609",
    label: "609 - Consolidación",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "610",
    label:
      "610 - Residentes en el Extranjero sin Establecimiento Permanente en México",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "611",
    label: "611 - Ingresos por Dividendos (socios y accionistas)",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "612",
    label:
      "612 - Personas Físicas con Actividades Empresariales y Profesionales",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "614",
    label: "614 - Ingresos por Intereses",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "615",
    label: "615 - Régimen de los ingresos por obtención de premios",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "616",
    label: "616 - Sin obligaciones fiscales",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "620",
    label: "620 - Sociedades Cooperativas de Producción",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "621",
    label: "621 - Incorporación Fiscal",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "622",
    label: "622 - Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "623",
    label: "623 - Opcional para Grupos de Sociedades",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "624",
    label: "624 - Coordinados",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "625",
    label:
      "625 - Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "626",
    label: "626 - Régimen Simplificado de Confianza",
    aplicaFisica: true,
    aplicaMoral: true,
  },
  {
    code: "628",
    label: "628 - Hidrocarburos",
    aplicaFisica: false,
    aplicaMoral: true,
  },
  {
    code: "629",
    label:
      "629 - De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales",
    aplicaFisica: true,
    aplicaMoral: false,
  },
  {
    code: "630",
    label: "630 - Enajenación de acciones en bolsa de valores",
    aplicaFisica: true,
    aplicaMoral: false,
  },
] as const;

export const REGIMEN_FISCAL_CODES: ReadonlySet<string> = new Set(
  REGIMEN_FISCAL_CATALOG.map((r) => r.code),
);

const BY_CODE = new Map(REGIMEN_FISCAL_CATALOG.map((r) => [r.code, r]));

/** true si el valor es exactamente un código válido del catálogo vigente del SAT. */
export function isValidRegimenFiscalCode(
  value: string | null | undefined,
): boolean {
  const v = String(value ?? "").trim();
  return /^\d{3}$/.test(v) && BY_CODE.has(v);
}

/** Deriva el tipo de persona a partir de la longitud del RFC (12 = moral, 13 = física). */
export function tipoPersonaFromRfc(rfc: string): TipoPersona | null {
  const len = rfc.trim().length;
  if (len === 12) return "moral";
  if (len === 13) return "fisica";
  return null;
}

/** true si el régimen aplica para el tipo de persona dado. */
export function regimenAplicaPersona(
  code: string,
  tipoPersona: TipoPersona,
): boolean {
  const def = BY_CODE.get(code);
  if (!def) return false;
  return tipoPersona === "fisica" ? def.aplicaFisica : def.aplicaMoral;
}

/**
 * Normaliza valores tolerables (p.ej. "601 - General de Ley…", " 601 ") al
 * código puro. Devuelve null si no se puede derivar un código válido.
 * Se usa solo en captura (parse-csf), NUNCA para relajar el timbrado.
 */
export function normalizeRegimenFiscal(
  value: string | null | undefined,
): string | null {
  const v = String(value ?? "").trim();
  if (!v) return null;
  const match = v.match(/^(\d{3})(?!\d)/);
  if (!match) return null;
  return BY_CODE.has(match[1]) ? match[1] : null;
}

/** RFC genérico del CFDI global (público en general). */
export const RFC_GENERICO_NACIONAL = "XAXX010101000";

/**
 * R8-06: resuelve el régimen fiscal del receptor antes de armar el payload
 * del PAC. Para el receptor global (XAXX010101000) el SAT exige exactamente
 * "616"; para receptores reales devuelve el valor recortado para pasar por
 * `isValidRegimenFiscalCode`.
 */
export function resolveReceptorRegimenFiscal(
  isGlobalReceptor: boolean,
  rawValue: string | null | undefined,
): string {
  if (isGlobalReceptor) return "616";
  return String(rawValue ?? "").trim();
}
