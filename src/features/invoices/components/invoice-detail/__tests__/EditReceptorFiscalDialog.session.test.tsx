import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "@/integrations/supabase/types";
import { EditReceptorFiscalDialog } from "../EditReceptorFiscalDialog";

const mocks = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("../../../hooks/invoiceDetail/useReceptorTaxInfo", () => ({
  useUpdateReceptorFiscalInfo: () => ({ mutate: mocks.mutate, isPending: false }),
}));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

const baseInvoice = {
  id: "inv-1",
  customer_id: "cust-1",
  customer_name: "Cliente Demo",
  receptor_rfc: "XAXX010101000",
  receptor_razon_social: "CLIENTE DEMO",
  receptor_regimen_fiscal: "601",
  receptor_domicilio_fiscal_cp: "64000",
} as Tables<"invoices">;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("EditReceptorFiscalDialog session stability", () => {
  it("preserves unsaved user edits when re-rendered with a new invoice object reference while open", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <EditReceptorFiscalDialog open onOpenChange={onOpenChange} invoice={baseInvoice} />,
    );

    const razonSocialInput = screen.getByRole("textbox", { name: /Razón social/i });
    const cpInput = screen.getByRole("textbox", { name: /CP fiscal/i });

    fireEvent.change(razonSocialInput, { target: { value: "MI RAZON EDITADA" } });
    fireEvent.change(cpInput, { target: { value: "66220" } });

    rerender(
      <EditReceptorFiscalDialog
        open
        onOpenChange={onOpenChange}
        invoice={{
          ...baseInvoice,
          receptor_razon_social: "REFETCHED RAZON",
          receptor_domicilio_fiscal_cp: "01000",
        }}
      />,
    );

    expect(screen.getByRole("textbox", { name: /Razón social/i })).toHaveValue("MI RAZON EDITADA");
    expect(screen.getByRole("textbox", { name: /CP fiscal/i })).toHaveValue("66220");
  });

  it("remounts fresh values when switching to a different invoice id while open", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <EditReceptorFiscalDialog open onOpenChange={onOpenChange} invoice={baseInvoice} />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: /Razón social/i }), {
      target: { value: "MI RAZON EDITADA" },
    });

    rerender(
      <EditReceptorFiscalDialog
        open
        onOpenChange={onOpenChange}
        invoice={{
          ...baseInvoice,
          id: "inv-2",
          receptor_razon_social: "SEGUNDA FACTURA",
          receptor_domicilio_fiscal_cp: "44100",
        }}
      />,
    );

    expect(screen.getByRole("textbox", { name: /Razón social/i })).toHaveValue("SEGUNDA FACTURA");
    expect(screen.getByRole("textbox", { name: /CP fiscal/i })).toHaveValue("44100");
  });
});
