import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { zodValidator } from "@/lib/server/zodValidator";
import { fiscalJobDetailInputSchema, fiscalJobDetailSchema, fiscalJobsInputSchema, fiscalJobsSchema } from "./platformFiscalJobs.types";

export const listPlatformFiscalJobsFn = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .validator(zodValidator(fiscalJobsInputSchema, "Filtros fiscales inválidos.")).handler(async ({ data, context }) => {
    const { HttpError } = await import("@/lib/server/adminGuards.server");
    const input = fiscalJobsInputSchema.safeParse(data);
    if (!input.success) throw new HttpError(400, "Filtros fiscales inválidos.");
    const { fiscalJobsRpc } = await import("../server/platformFiscalJobs.server");
    const result = await fiscalJobsRpc(context, "platform_list_fiscal_jobs", { p_search: input.data.search,
      p_org: input.data.organizationId, p_status: input.data.status, p_operation: input.data.operation, p_offset: input.data.offset });
    const parsed = fiscalJobsSchema.safeParse(result);
    if (!parsed.success) throw new HttpError(503, "No se pudieron cargar los trabajos fiscales. Reintenta.");
    return parsed.data;
  });
export const getPlatformFiscalJobFn = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .validator(zodValidator(fiscalJobDetailInputSchema, "Trabajo o cursor inválido.")).handler(async ({ data, context }) => {
    const { HttpError } = await import("@/lib/server/adminGuards.server");
    const input = fiscalJobDetailInputSchema.safeParse(data);
    if (!input.success) throw new HttpError(400, "Trabajo o cursor inválido.");
    const { fiscalJobsRpc } = await import("../server/platformFiscalJobs.server");
    const result = await fiscalJobsRpc(context, "platform_get_fiscal_job", { p_job: input.data.jobId, p_before: input.data.before });
    const parsed = fiscalJobDetailSchema.safeParse(result);
    if (!parsed.success) throw new HttpError(503, "No se pudo cargar el historial fiscal. Reintenta.");
    return parsed.data;
  });
