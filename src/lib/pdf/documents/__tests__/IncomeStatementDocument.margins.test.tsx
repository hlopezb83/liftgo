import { createElement, type ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLORS } from "@/lib/pdf/theme/tokens";
import { IncomeStatementDocument, type IncomeStatementDocumentProps } from "../IncomeStatementDocument";

vi.mock("@react-pdf/renderer", () => {
  const tag = (name: string) => ({ children }: { children?: ReactNode }) => createElement(name, null, children);
  return {
    Document: tag("section"), Page: tag("article"), View: tag("div"),
    Text: ({ children, style }: { children?: ReactNode; style?: { color?: string; fontFamily?: string } }) =>
      <span data-color={style?.color} data-font={style?.fontFamily}>{children}</span>,
    StyleSheet: { create: <T,>(styles: T) => styles },
  };
});

afterEach(cleanup);
const props: IncomeStatementDocumentProps = {
  company: null, logoBase64: null, filteredData: [{ month: "Ene" }],
  statementRows: [{ label: "Margen Neto", values: [null], total: null, isPercent: true }],
  comparisonRows: [{ label: "Margen Neto", yearValues: [null, 25], delta: null, deltaPct: null, isPercent: true }],
  yearTotals: [{ year: "2025" }, { year: "2026" }],
  isComparison: false, selectedYear: "all", availableYears: ["2025", "2026"],
  startDate: new Date("2025-01-01"), endDate: new Date("2026-12-31"),
};

describe("N2: texto de márgenes en el componente PDF (renderer simulado)", () => {
  it("separa seis meses por página y repite el total completo en negritas", () => {
    const filteredData = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul"].map(month => ({ month }));
    render(<IncomeStatementDocument {...props} filteredData={filteredData}
      statementRows={[{ label: "Utilidad", values: [1, 2, 3, 4, 5, -6, 7], total: 16, isSubtotal: true }]} />);
    const pages = screen.getAllByRole("article");
    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveTextContent("-$6.00");
    expect(pages[1]).toHaveTextContent("$7.00");
    expect(screen.getByText("-$6.00")).toHaveAttribute("data-color", COLORS.costRed);
    expect(screen.getByText("$7.00")).toHaveAttribute("data-font", "Helvetica-Bold");
    for (const page of pages) expect(page).toHaveTextContent("$16.00");
    for (const total of screen.getAllByText("$16.00")) expect(total).toHaveAttribute("data-font", "Helvetica-Bold");
  });

  it("conserva los costos positivos en rojo y una reducción favorable en verde", () => {
    render(<IncomeStatementDocument {...props} isComparison comparisonRows={[
      { label: "Costos", yearValues: [200, 150], isCost: true, delta: -50, deltaPct: -25 },
      { label: "Margen", yearValues: [50, 55], isPercent: true, delta: 5, deltaPct: null },
    ]} />);
    expect(screen.getByText("$150.00")).toHaveAttribute("data-color", COLORS.costRed);
    expect(screen.getByText("-$50.00")).toHaveAttribute("data-color", COLORS.positiveGreen);
    expect(screen.getByText("-25.0%")).toHaveAttribute("data-color", COLORS.positiveGreen);
    expect(screen.getByText("+5.0 pp")).toBeInTheDocument();
  });

  it("muestra No aplica en mes y total sin lanzar", () => {
    render(<IncomeStatementDocument {...props} />);
    expect(screen.getAllByText("No aplica")).toHaveLength(2);
    expect(screen.queryByText("0.0%")).not.toBeInTheDocument();
  });

  it("conserva margen válido y no inventa variación cuando un año no aplica", () => {
    render(<IncomeStatementDocument {...props} isComparison selectedYear="compare" />);
    expect(screen.getAllByText("No aplica")).toHaveLength(2);
    expect(screen.getByText("25.0%")).toBeInTheDocument();
    expect(screen.queryByText("+25.0 pp")).not.toBeInTheDocument();
  });
});
