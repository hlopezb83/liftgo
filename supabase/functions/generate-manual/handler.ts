import { aiChatCompletion, AiGatewayError } from "../_shared/ai.ts";
import { enforceRateLimit, requireAdmin } from "../_shared/auth.ts";
import { handleCors } from "../_shared/cors.ts";
import {
  createRequestDiagnostics,
  type EdgeDiagnostics,
} from "../_shared/edgeDiagnostics.ts";
import { jsonError, jsonResponse } from "../_shared/http.ts";
import { resolveCallerOrganization } from "../_shared/orgContext.ts";
import { insertManual, type ManualClientLike } from "./manual.ts";

const SYSTEM_PROMPT =
  `Eres un redactor técnico experto en sistemas ERP y software de gestión. Tu tarea es generar un manual de usuario completo, detallado y profesional para la aplicación "Lift Go" — un sistema de gestión de renta de montacargas.

El manual debe estar en español, ser extremadamente detallado, incluir ejemplos prácticos y flujos de trabajo paso a paso que un usuario real seguiría en su día a día.

Para CADA sección debes incluir:
- Descripción clara del módulo y su propósito
- Lista de campos disponibles con explicación de cada uno
- Pasos numerados para cada acción principal (crear, editar, eliminar, etc.)
- Tips, notas importantes y mejores prácticas
- Ejemplos concretos con datos ficticios realistas
- Workflows relacionados con otros módulos

Usa formato Markdown rico: encabezados ##, ###, listas numeradas, listas con viñetas, **negritas** para campos y botones, y bloques de tip con > para notas importantes.`;

const USER_PROMPT =
  `Genera un manual de usuario completo para la aplicación "Lift Go" con las siguientes 18 secciones. Cada sección debe tener al menos 400 palabras de contenido detallado.

SECCIONES:

1. **Introducción General** — Qué es Lift Go, para quién es, conceptos clave del sistema (equipo, reserva, contrato, factura), roles de usuario disponibles (admin, administrativo, dispatcher, mecánico, auditor, cliente).

2. **Panel Principal (Dashboard)** — Tarjetas de estadísticas (flota total, disponibles, rentados, en mantenimiento), gráfica de flujo de efectivo (facturado vs cobrado por mes), utilización por equipo (% de días rentado), utilización semanal (últimas 12 semanas), alertas de mantenimiento próximo, facturas vencidas. Ejemplo: "Si tienes 10 montacargas y 7 están rentados, verás 70% de utilización".

3. **Calendario** — Vista Gantt que muestra reservas activas por equipo en una línea de tiempo. Vista lista con equipos y sus reservas. Tarjetas de estadísticas: equipos disponibles hoy, reservas activas, por vencer en 7 días, próximas entregas. Cómo identificar huecos de disponibilidad.

4. **Clientes** — Crear cliente con nombre, empresa, RFC, régimen fiscal, uso CFDI, domicilio fiscal CP, representante legal, contacto, teléfono, email, dirección, notas. Editar cliente. Ver detalle con historial de reservas y facturas. Exportar listado a CSV. Datos fiscales necesarios para facturación CFDI.

5. **Cotizaciones** — Crear cotización: seleccionar cliente, equipo, fechas, agregar partidas (descripción, cantidad, precio unitario, clave SAT). Estados: borrador → enviada → aceptada/declinada. Vigencia de la cotización. Convertir cotización aceptada en reserva. Ejemplo de flujo completo.

6. **Reservas** — Crear reserva: seleccionar equipo disponible, cliente, fechas inicio/fin, activar facturación recurrente. Estados: confirmada → completada → cancelada. El equipo cambia a "rentado" automáticamente. Facturación recurrente: genera facturas automáticas cada mes. Cancelar reserva libera el equipo.

7. **Contratos** — Crear contrato vinculado a reserva: número consecutivo automático, ciudad, tarifas (diaria/semanal/mensual), depósito, horas máximas por mes, tarifa hora extra, frecuencia de pago, interés moratorio, testigos, ubicación de uso. Generar PDF con cláusulas legales, checklist de entrega (Anexo A) y pagaré (Anexo B). Plantilla editable desde Configuración. Placeholders dinámicos.

8. **Entregas y Recolecciones** — Programar entrega: fecha, hora, dirección, chofer (del catálogo), teléfono, notas. Tipos: entrega o recolección. Estados: programada → en tránsito → completada. Vincular a reserva. Registrar fecha de completado.

9. **Devoluciones (Inspección de Retorno)** — Seleccionar reserva activa, registrar condición (buena/daño menor/daño mayor), notas de daño, costo de daño, horas usadas, nivel de combustible, inspector. Al completar: reserva pasa a "completada", equipo vuelve a "disponible". Opción de generar factura por daños post-inspección.

10. **Facturas** — Crear factura: número consecutivo, cliente, partidas con clave SAT y unidad SAT, subtotal/IVA/total automáticos. Campos CFDI: serie, folio, forma de pago, método de pago, uso CFDI, moneda, tipo de cambio. Estados: borrador → enviada → pagada → vencida → cancelada. Registrar pagos parciales o totales. Generar facturas recurrentes para reservas activas. Exportar a CSV. Datos del receptor (RFC, razón social, régimen fiscal, CP).

11. **Equipos (Flota)** — Agregar montacargas: nombre, modelo (del catálogo), fabricante, año, número de serie, capacidad kg, altura de mástil, tipo de combustible, tarifas (diaria/semanal/mensual), foto, notas. Estados: disponible → rentado → en mantenimiento → retirado → vendido. Ver detalle con historial de reservas, mantenimientos y cambios de estado. Eliminar equipo (elimina dependencias).

12. **Mantenimiento** — Registrar servicio: seleccionar equipo, tipo de servicio, fecha, mecánico (del catálogo), costo, descripción, fecha de próximo servicio. Ver historial por equipo. Alertas cuando el próximo servicio está dentro de 7 días.

13. **Daños** — Registrar daño: equipo, descripción, costo estimado, costo real, cliente responsable, vincular a reserva e inspección. Estados: reportado → en reparación → reparado → facturado. Vincular a registro de mantenimiento y a factura. Flujo completo: inspección detecta daño → se registra → se repara → se factura al cliente.

14. **Reportes** — Cuatro reportes disponibles: (a) Utilización de flota — % de ocupación por equipo y periodo. (b) Ingresos — total facturado, cobrado y pendiente por periodo. (c) Costos de mantenimiento — gasto por equipo y tipo de servicio. (d) Rentabilidad por modelo — ingresos vs costos por modelo de equipo.

15. **Configuración de Operaciones** — Tres pestañas: (a) Modelos de equipo — catálogo de marcas/modelos con especificaciones default. (b) Operadores/Choferes — nombre, teléfono, email, licencia, activo/inactivo. (c) Mecánicos — nombre, teléfono, email, especialización, activo/inactivo. (d) Plantilla de Contrato — editor de cláusulas, declaraciones, checklist y pagaré con placeholders.

16. **Datos Fiscales de la Empresa** — Configurar: razón social, RFC, régimen fiscal, lugar de expedición, logo. Estos datos se usan automáticamente en facturas y contratos PDF.

17. **Gestión de Usuarios** — Ver usuarios del sistema con su rol y email. Invitar nuevo usuario por email (se le asigna rol dispatcher por default). Cambiar rol de usuario existente. Eliminar usuario. Roles disponibles: admin (acceso total), administrativo (operación completa + configuración), dispatcher (operación sin configuración), mecánico (mantenimiento), auditor (solo lectura), cliente (portal).

18. **Workflows Completos** — Documenta estos flujos de inicio a fin con pasos numerados:
(a) **Flujo de renta completo**: Cotización → Reserva → Contrato → Entrega → Uso → Devolución/Inspección → Facturación → Cobro
(b) **Flujo de facturación recurrente**: Reserva con billing recurrente → Sistema genera factura mensual automática → Registro de pago
(c) **Flujo de daños**: Inspección de retorno detecta daño → Registro de daño → Orden de mantenimiento → Reparación → Factura al cliente
(d) **Flujo de mantenimiento preventivo**: Registro de servicio con próxima fecha → Alerta en dashboard → Equipo pasa a mantenimiento → Se completa → Vuelve a disponible`;

const MANUAL_TOOL = {
  type: "function" as const,
  function: {
    name: "save_manual",
    description: "Guarda las secciones del manual de usuario generado",
    parameters: {
      type: "object",
      properties: {
        sections: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Título de la sección" },
              icon: {
                type: "string",
                description:
                  "Nombre del icono lucide-react sugerido (ej: LayoutDashboard, Truck, Users)",
              },
              content: {
                type: "string",
                description:
                  "Contenido completo de la sección en formato Markdown con al menos 400 palabras",
              },
            },
            required: ["title", "icon", "content"],
            additionalProperties: false,
          },
        },
      },
      required: ["sections"],
      additionalProperties: false,
    },
  },
};

export interface GenerateManualDeps<
  TClient extends ManualClientLike = ManualClientLike,
> {
  requireAdmin?: (req: Request) => Promise<
    | { ok: true; userId: string; role?: string | null; adminClient: TClient }
    | { ok: false; response: Response }
  >;
  enforceRateLimit?: (
    req: Request,
    adminClient: TClient,
    bucket: string,
    identifier: string,
    maxRequests: number,
    windowSeconds: number,
  ) => Promise<Response | null>;
  resolveCallerOrganization?: typeof resolveCallerOrganization;
  aiChatCompletion?: typeof aiChatCompletion;
  insertManual?: typeof insertManual;
  diagnostics?: EdgeDiagnostics;
}

async function generateManualSections(
  req: Request,
  complete: typeof aiChatCompletion,
  diag: ReturnType<typeof createRequestDiagnostics>,
): Promise<
  { ok: true; sections: unknown[] } | { ok: false; response: Response }
> {
  let parsedArgs: Record<string, unknown> | null;
  try {
    const { toolArguments } = await complete({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: USER_PROMPT },
      ],
      tools: [MANUAL_TOOL],
      toolChoice: { type: "function", function: { name: "save_manual" } },
    });
    parsedArgs = toolArguments;
  } catch (aiErr) {
    if (aiErr instanceof AiGatewayError) {
      if (aiErr.status >= 500) {
        diag.capture(aiErr, aiErr.status, "generate_manual_ai_gateway");
      }
      return {
        ok: false,
        response: jsonError(req, aiErr.status, aiErr.message),
      };
    }
    throw aiErr;
  }

  const sections = (parsedArgs as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(sections) || sections.length === 0) {
    const msg = parsedArgs
      ? "No se generaron secciones"
      : "La IA no retornó el formato esperado";
    diag.capture(new Error(msg), 500, "generate_manual_ai_format");
    return { ok: false, response: jsonError(req, 500, msg) };
  }
  return { ok: true, sections };
}

async function persistManualResult<TClient extends ManualClientLike>(
  req: Request,
  supabase: TClient,
  organizationId: string,
  sections: unknown[],
  persistManual: typeof insertManual,
  diag: ReturnType<typeof createRequestDiagnostics>,
): Promise<Response> {
  const saved = await persistManual(supabase, organizationId, sections);
  if (!saved.ok) {
    const msg = saved.message ?? "Error al guardar el manual";
    if (saved.status >= 500) {
      diag.capture(new Error(msg), saved.status, "generate_manual_persist");
    }
    return jsonError(req, saved.status, msg);
  }
  return jsonResponse(req, { success: true, manual: saved.manual });
}

export async function handleGenerateManual<
  TClient extends ManualClientLike = ManualClientLike,
>(
  req: Request,
  deps: GenerateManualDeps<TClient> = {},
): Promise<Response> {
  const corsRes = handleCors(req);
  if (corsRes) return corsRes;
  const diag = createRequestDiagnostics(deps.diagnostics);

  try {
    const authFn = deps.requireAdmin ??
      (requireAdmin as NonNullable<
        GenerateManualDeps<TClient>["requireAdmin"]
      >);
    const auth = await authFn(req);
    if (!auth.ok) return auth.response;

    diag.authenticated({ userId: auth.userId, role: auth.role ?? undefined });
    const supabase = auth.adminClient;

    // SEC: la generación del manual consume muchos créditos de AI; mismo
    // límite que parse-csf (5 req / 60s por usuario).
    const rateFn = deps.enforceRateLimit ??
      (enforceRateLimit as unknown as NonNullable<
        GenerateManualDeps<TClient>["enforceRateLimit"]
      >);
    const limited = await rateFn(
      req,
      supabase,
      "generate-manual",
      auth.userId,
      5,
      60,
    );
    if (limited) return limited;

    // Multiempresa: la organización sale SIEMPRE de la membresía interna verificada.
    const resolveOrg = deps.resolveCallerOrganization ??
      resolveCallerOrganization;
    const callerOrg = await resolveOrg(supabase, auth.userId);
    if (!callerOrg.ok) {
      return jsonError(req, callerOrg.status, callerOrg.message);
    }
    diag.organization(callerOrg.organizationId);

    const aiResult = await generateManualSections(
      req,
      deps.aiChatCompletion ?? aiChatCompletion,
      diag,
    );
    if (!aiResult.ok) return aiResult.response;

    // Multiempresa: el consecutivo y el manual son POR ORGANIZACIÓN.
    return await persistManualResult(
      req,
      supabase,
      callerOrg.organizationId,
      aiResult.sections,
      deps.insertManual ?? insertManual,
      diag,
    );
  } catch (e) {
    diag.capture(e, 500, "generate_manual_unhandled");
    console.error("[generate-manual] error:", e);
    return jsonError(req, 500, "Error interno del servidor");
  }
}
