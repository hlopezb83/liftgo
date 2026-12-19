import { handleCors } from "../_shared/cors.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { type aiChatCompletion, AiGatewayError } from "../_shared/ai.ts";
import { normalizeRegimenFiscal } from "../_shared/regimenFiscal.ts";

export interface ParseCsfDependencies<Client> {
  requireRole: (req: Request, roles: string[]) => Promise<
    | { ok: true; userId: string; role: string | null; adminClient: Client }
    | { ok: false; response: Response }
  >;
  resolveCallerOrganization: (
    admin: Client,
    userId: string,
  ) => Promise<
    | { ok: true; organizationId: string }
    | { ok: false; status: number; message: string }
  >;
  enforceRateLimit: (
    req: Request,
    admin: Client,
    bucket: string,
    identifier: string,
    maxRequests: number,
    windowSeconds: number,
  ) => Promise<Response | null>;
  aiChatCompletion: typeof aiChatCompletion;
  setIdentity: (
    identity: { userId: string; organizationId?: string; role?: string },
  ) => void;
  capture: (error: unknown, status?: number, stage?: string) => void;
}
const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

async function readPdfBase64(req: Request): Promise<
  | { ok: true; pdfBase64: string }
  | { ok: false; response: Response }
> {
  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object") {
    return { ok: false, response: jsonError(req, 400, "Invalid JSON body") };
  }
  const { pdf_base64 } = rawBody as { pdf_base64?: unknown };
  if (!pdf_base64 || typeof pdf_base64 !== "string") {
    return {
      ok: false,
      response: jsonError(req, 400, "pdf_base64 es requerido"),
    };
  }
  if (pdf_base64.length > Math.ceil(MAX_PDF_BYTES * 4 / 3)) {
    return {
      ok: false,
      response: jsonError(
        req,
        413,
        "El PDF excede el tamaño máximo permitido (5MB)",
      ),
    };
  }
  return { ok: true, pdfBase64: pdf_base64 };
}

export async function handleParseCsf<Client>(
  req: Request,
  deps: ParseCsfDependencies<Client>,
): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    // --- AuthN + role check (back-office only) ---
    const auth = await deps.requireRole(req, [
      "admin",
      "administrativo",
      "dispatcher",
      "ventas",
    ]);
    if (!auth.ok) return auth.response;
    deps.setIdentity({ userId: auth.userId, role: auth.role ?? undefined });

    const org = await deps.resolveCallerOrganization(
      auth.adminClient,
      auth.userId,
    );
    if (!org.ok) return jsonError(req, org.status, org.message);
    deps.setIdentity({
      userId: auth.userId,
      organizationId: org.organizationId,
      role: auth.role ?? undefined,
    });

    const limited = await deps.enforceRateLimit(
      req,
      auth.adminClient,
      "parse-csf",
      auth.userId,
      5,
      60,
    );
    if (limited) return limited;

    const bodyResult = await readPdfBase64(req);
    if (!bodyResult.ok) return bodyResult.response;
    const pdf_base64 = bodyResult.pdfBase64;

    const systemPrompt =
      `Eres un extractor de datos fiscales mexicanos. El usuario te enviará el contenido de una Constancia de Situación Fiscal (CSF) del SAT en formato PDF (como imagen base64).

Extrae los siguientes campos del documento y devuélvelos usando la función extract_csf_data:
- rfc: El RFC del contribuyente (12 caracteres para personas morales, 13 para personas físicas). En MAYÚSCULAS.
- name: La denominación o razón social SIN el sufijo de régimen societario. Omite "S.A. de C.V.", "S. de R.L. de C.V.", "SAPI de C.V.", "S.A.B. de C.V.", "S.C.", "A.C.", "SOCIEDAD ANÓNIMA DE CAPITAL VARIABLE", "SOCIEDAD DE RESPONSABILIDAD LIMITADA", y variantes equivalentes. Devuelve en MAYÚSCULAS y sin acentos.
- domicilio_fiscal_cp: El código postal del domicilio fiscal (5 dígitos)
- address: La dirección completa del domicilio fiscal (calle, número, colonia, municipio, estado)
- regimen_fiscal: El código numérico del régimen fiscal (601, 603, 605, 606, 608, 610, 612, 614, 616, 620, 621, 622, 623, 624, 625, 626).
- representante_legal: El nombre del representante legal si aparece en el documento

Si un campo no se encuentra, devuelve una cadena vacía.`;

    try {
      const { toolArguments } = await deps.aiChatCompletion({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:application/pdf;base64,${pdf_base64}`,
                },
              },
              {
                type: "text",
                text:
                  "Extrae los datos fiscales de esta Constancia de Situación Fiscal.",
              },
            ],
          },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "extract_csf_data",
              description: "Devuelve los datos fiscales extraídos de la CSF",
              parameters: {
                type: "object",
                properties: {
                  rfc: { type: "string" },
                  name: { type: "string" },
                  domicilio_fiscal_cp: { type: "string" },
                  address: { type: "string" },
                  regimen_fiscal: { type: "string" },
                  representante_legal: { type: "string" },
                },
                required: [
                  "rfc",
                  "name",
                  "domicilio_fiscal_cp",
                  "address",
                  "regimen_fiscal",
                  "representante_legal",
                ],
                additionalProperties: false,
              },
            },
          },
        ],
        toolChoice: {
          type: "function",
          function: { name: "extract_csf_data" },
        },
      });

      if (!toolArguments) {
        return jsonError(
          req,
          422,
          "No se pudieron extraer datos del documento",
        );
      }
      // R6 A4B-08: el modelo puede devolver "601 - General de Ley…".
      // Sólo se entrega al formulario el código puro del catálogo SAT;
      // si no se puede derivar uno válido, se deja vacío para captura manual.
      const parsed = toolArguments as Record<string, unknown>;
      parsed.regimen_fiscal =
        normalizeRegimenFiscal(parsed.regimen_fiscal as string | null) ?? "";
      return jsonResponse(req, parsed);
    } catch (aiErr) {
      if (aiErr instanceof AiGatewayError) {
        deps.capture(aiErr, aiErr.status, "parse_csf_ai");
        return jsonError(req, aiErr.status, aiErr.message);
      }
      throw aiErr;
    }
  } catch (e) {
    deps.capture(e, 500, "parse_csf_unhandled");
    return jsonError(req, 500, "Error interno del servidor");
  }
}
