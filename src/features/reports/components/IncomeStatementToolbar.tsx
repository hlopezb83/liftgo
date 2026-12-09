import { DownloadIcon, FileDown } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportToCsv } from "@/lib/exportCsv";
import { notifyError } from "@/lib/ui/appFeedback";

type CsvRow = Record<string, unknown>;

interface Props {
  availableYears: string[];
  selectedYear: string;
  setSelectedYear: (v: string) => void;
  csvRows: CsvRow[];
  csvFilename?: string;
  onExportPdf: () => void;
  pdfLoading: boolean;
  onExportCsv?: () => void;
  csvLoading?: boolean;
  exportDisabled?: boolean;
}

export function IncomeStatementToolbar({
  availableYears, selectedYear, setSelectedYear, csvRows,
  csvFilename = "estado-resultados.csv", onExportPdf, pdfLoading, onExportCsv, csvLoading = false, exportDisabled = false,
}: Props) {
  const handleFallbackCsv = () => {
    void (async () => {
      try {
        await exportToCsv(csvFilename, csvRows);
      } catch (error) {
        notifyError({ title: "No se pudo exportar el CSV", error });
      }
    })();
  };

  return (
    <div className="flex items-center justify-end gap-2 flex-wrap">
      {availableYears.length > 1 && (
        <Select value={selectedYear} onValueChange={setSelectedYear}>
          <SelectTrigger aria-label="Año del estado de resultados" className="w-[140px] h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {availableYears.map((y) => (
              <SelectItem key={y} value={y}>{y}</SelectItem>
            ))}
            <SelectItem value="compare">Comparativo</SelectItem>
          </SelectContent>
        </Select>
      )}
      <Button variant="outline" size="sm" disabled={exportDisabled || csvLoading || csvRows.length === 0} onClick={onExportCsv ?? handleFallbackCsv}>
        <DownloadIcon className="h-4 w-4 mr-1" />CSV
      </Button>
      <Button variant="outline" size="sm" onClick={onExportPdf} disabled={exportDisabled || pdfLoading}>
        <FileDown className="h-4 w-4 mr-1" />{pdfLoading ? "Generando…" : "PDF"}
      </Button>
    </div>
  );
}
