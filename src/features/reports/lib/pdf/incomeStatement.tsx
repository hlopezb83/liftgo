import type { IncomeStatementDocumentProps } from "@/lib/pdf/documents/IncomeStatementDocument";
import { renderAndSave } from "@/lib/pdf/renderAndSave";
import { fetchCompanyDataAndLogo } from "@/lib/pdf/shared";

type ExportPdfParams = Omit<IncomeStatementDocumentProps, "company" | "logoBase64"> & {
  shouldSave?: () => boolean;
};

export async function exportIncomeStatementPdf(params: ExportPdfParams): Promise<void> {
  const { company, logoBase64 } = await fetchCompanyDataAndLogo();
  const { shouldSave, ...report } = params;
  if (shouldSave && !shouldSave()) throw new Error("El reporte cambió. Vuelve a exportar.");
  await renderAndSave(
    { kind: "incomeStatement", props: { company, logoBase64, ...report } },
    `estado-resultados${params.selectedYear !== "all" ? `-${params.selectedYear}` : ""}.pdf`,
    shouldSave,
  );
}
