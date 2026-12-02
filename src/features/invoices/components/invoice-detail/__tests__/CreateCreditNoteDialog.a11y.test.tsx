import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Tables } from "@/integrations/supabase/types";
import { CreateCreditNoteDialog } from "../CreateCreditNoteDialog";

vi.mock("../../../hooks/creditNotes/useCreditNoteForm", () => ({
  useCreditNoteForm: () => ({
    motive: "01",
    setMotive: vi.fn(),
    reason: "",
    setReason: vi.fn(),
    lines: [],
    updateLine: vi.fn(),
    lineMax: () => 0,
    subtotal: 0,
    taxRate: 16,
    taxAmount: 0,
    total: 0,
    exceedsMax: false,
    isDirty: false,
    isPending: false,
    canSubmit: false,
    submit: vi.fn(),
    reset: vi.fn(),
  }),
}));

vi.mock("../CreditNoteLinesTable", () => ({
  CreditNoteLinesTable: () => null,
}));

const mockInvoice = {
  id: "inv-1",
  invoice_number: "F-001",
  moneda: "MXN",
} as unknown as Tables<"invoices">;

describe("CreateCreditNoteDialog accessibility", () => {
  it("vincula Motivo y Referencia interna con sus controles mediante htmlFor/id", () => {
    render(
      <CreateCreditNoteDialog
        open
        onOpenChange={vi.fn()}
        invoice={mockInvoice}
        maxCreditable={1000}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Motivo *" })).toBeInTheDocument();
    expect(screen.getByLabelText("Referencia interna *")).toBeInTheDocument();
  });
});
