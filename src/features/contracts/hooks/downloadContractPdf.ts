import type { ContractData } from "@/lib/pdf/contract/data";
import { buildPlaceholderVars, resolvePagareAmount } from "@/lib/pdf/contract/placeholders";
import type { PDFMode } from "@/lib/pdf/documents/ContractDocument";
import { renderAndSave } from "@/lib/pdf/renderAndSave";
import { notifyWarning } from "@/lib/ui/appFeedback";
import { contractForPdf, fetchRelatedData, fetchTemplate } from "./contractPdfData";

export async function buildContractPdf(contract: ContractData, mode: PDFMode): Promise<void> {
  const printableContract = contractForPdf(contract);
  const [related, tpl] = await Promise.all([fetchRelatedData(contract), fetchTemplate(contract)]);
  const { company, customer, forklift, logoBase64 } = related;
  const vars = buildPlaceholderVars(printableContract, company, customer, forklift, tpl.local_overrides);

  const warnings: string[] = [];
  if (!customer?.representante_legal) {
    warnings.push("El cliente no tiene Representante Legal capturado (la línea saldrá en blanco).");
  }

  // G-A2: sin costo de adquisición ni depósito el Anexo B sale "Bueno por $0.00".
  if ((mode === "full" || mode === "pagare") && resolvePagareAmount(printableContract, forklift) <= 0) {
    warnings.push(
      "El pagaré saldrá por $0.00 (el equipo no tiene costo de adquisición ni depósito en garantía).",
    );
  }

  if (warnings.length === 1) {
    notifyWarning(
      !customer?.representante_legal
        ? "El cliente no tiene Representante Legal capturado"
        : "El pagaré saldrá por $0.00",
      {
        description:
          !customer?.representante_legal
            ? "El contrato y el pagaré saldrán con la línea en blanco para llenarse a mano."
            : "El equipo no tiene costo de adquisición y el contrato no tiene depósito en garantía. Captura alguno de los dos antes de recabar la firma.",
        durationMs: 7_000,
      },
    );
  } else if (warnings.length > 1) {
    notifyWarning("Revisa el contrato antes de recabar la firma", {
      description: warnings.join(" "),
      durationMs: 8_000,
    });
  }



  const suffix = mode === "full" ? "" : `-${mode}`;
  await renderAndSave(
    { kind: "contract", props: { mode, contract: printableContract, tpl, vars, logoBase64, company, customer, forklift } },
    `${printableContract.contract_number}${suffix}.pdf`,
  );
}

