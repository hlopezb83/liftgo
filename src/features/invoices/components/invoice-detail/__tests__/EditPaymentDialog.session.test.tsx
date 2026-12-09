import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Payment } from "../../../hooks/usePayments";
import { EditPaymentDialog } from "../EditPaymentDialog";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), validation: vi.fn() }));
vi.mock("../../../hooks/usePayments", () => ({
  useUpdatePayment: () => ({ mutate: mocks.mutate, isPending: false }),
}));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  notifyValidation: mocks.validation,
}));
vi.mock("@/hooks/useNavigateTransition", () => ({ useNavigateTransition: () => vi.fn() }));

const basePayment = {
  id: "pay-1",
  invoice_id: "inv-1",
  amount: 250,
  currency: "MXN",
  exchange_rate: 1,
  payment_date: "2026-09-01",
  payment_method: "transfer",
  payment_form_sat: "03",
  rep_cfdi_status: "none",
  reference_number: "REF-001",
  notes: "Nota inicial",
} as Payment;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("EditPaymentDialog session stability", () => {
  it("preserves unsaved user edits when re-rendered with a new payment object reference while open", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <EditPaymentDialog
        open
        onOpenChange={onOpenChange}
        payment={basePayment}
        balance={0}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );

    const refInput = screen.getByRole("textbox", { name: "Referencia" });
    const notesInput = screen.getByRole("textbox", { name: "Notas" });

    fireEvent.change(refInput, { target: { value: "REF-EDITADA" } });
    fireEvent.change(notesInput, { target: { value: "Borrador sin guardar" } });

    rerender(
      <EditPaymentDialog
        open
        onOpenChange={onOpenChange}
        payment={{ ...basePayment, reference_number: "REF-REFETCH", notes: "Nota refetch" }}
        balance={0}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );

    expect(screen.getByRole("textbox", { name: "Referencia" })).toHaveValue("REF-EDITADA");
    expect(screen.getByRole("textbox", { name: "Notas" })).toHaveValue("Borrador sin guardar");
  });

  it("resets form state when closed and reopened for the same payment and asks discard confirmation when dirty", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <EditPaymentDialog
        open
        onOpenChange={onOpenChange}
        payment={basePayment}
        balance={0}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Notas" }), { target: { value: "Cambio temporal" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("¿Descartar cambios?")).toBeInTheDocument();

    rerender(
      <EditPaymentDialog
        open={false}
        onOpenChange={onOpenChange}
        payment={basePayment}
        balance={0}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );
    rerender(
      <EditPaymentDialog
        open
        onOpenChange={onOpenChange}
        payment={{ ...basePayment, notes: "Nota fresca" }}
        balance={0}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );

    expect(screen.getByRole("textbox", { name: "Notas" })).toHaveValue("Nota fresca");
  });
});
