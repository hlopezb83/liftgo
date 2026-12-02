import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Payment } from "../../../hooks/usePayments";
import { EditPaymentDialog } from "../EditPaymentDialog";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), validation: vi.fn(), rpc: vi.fn() }));
vi.mock("../../../hooks/usePayments", () => ({
  useUpdatePayment: () => ({ mutate: mocks.mutate, isPending: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => mocks.rpc(...args) },
}));
vi.mock("@/lib/ui/appFeedback", () => ({
  notifyError: vi.fn(), notifySuccess: vi.fn(), notifyValidation: mocks.validation,
}));
vi.mock("@/hooks/useNavigateTransition", () => ({ useNavigateTransition: () => vi.fn() }));

const payment = {
  id: "synthetic-payment", invoice_id: "synthetic-invoice", amount: 175,
  currency: "MXN", exchange_rate: 1, payment_date: "2026-09-01",
  payment_method: "transfer", rep_cfdi_status: "none",
} as Payment;

function setup(overrides: Partial<Payment> = {}, rate: number | null = 17.5) {
  render(<EditPaymentDialog open onOpenChange={vi.fn()} payment={{ ...payment, ...overrides }}
    balance={90} invoiceCurrency="USD" invoiceExchangeRate={rate} />);
}

function submitAmount(amount: string) {
  const input = screen.getByRole("textbox", { name: /Monto/ });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: amount } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: [], error: null });
});
afterEach(cleanup);

describe("EditPaymentDialog currency wiring", () => {
  it("N8: submits synthetic MXN 350 for USD 90 balance and original MXN 175", async () => {
    setup();
    submitAmount("350");
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith(expect.objectContaining({
      id: payment.id, amount: 350,
    }), expect.any(Object)));
    expect(mocks.validation).not.toHaveBeenCalled();
  });

  it("N8: blocks excess with maximum and currency in the validation message", async () => {
    setup();
    submitAmount("1751");
    await waitFor(() => expect(mocks.validation).toHaveBeenCalledWith({
      message: expect.stringMatching(/1,750\.00.*MXN/),
    }));
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("does not submit when FX needed for validation is missing", async () => {
    setup({}, null);
    submitAmount("350");
    await waitFor(() => expect(mocks.validation).toHaveBeenCalledWith({
      message: expect.stringMatching(/tipo de cambio/i),
    }));
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("keeps stamped REP amount disabled and submits original fiscal fields", async () => {
    setup({ rep_cfdi_status: "stamped" });
    expect(screen.getByRole("textbox", { name: /Monto/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith(expect.objectContaining({
      amount: 175, payment_date: "2026-09-01",
    }), expect.any(Object)));
    expect(mocks.validation).not.toHaveBeenCalled();
  });

  it("FIN-01: disables exchange_rate for MXN or stamped REP, enables and validates != 1 for non-MXN", async () => {
    setup({ currency: "MXN", exchange_rate: 1 });
    expect(screen.getByRole("spinbutton", { name: /Tipo de cambio/i })).toBeDisabled();
    cleanup();

    setup({ currency: "USD", exchange_rate: 18.5, rep_cfdi_status: "stamped" });
    expect(screen.getByRole("spinbutton", { name: /Tipo de cambio/i })).toBeDisabled();
    cleanup();

    mocks.rpc.mockResolvedValue({
      data: [{ series_id: "SF60653", currency: "USD", rate_date: "2026-09-01", rate: 19.85, source: "banxico", fetched_at: "2026-09-01T12:00:00Z" }],
      error: null,
    });
    setup({ currency: "USD", exchange_rate: 1, amount: 50 }, 19.85);
    const fxInput = screen.getByRole("spinbutton", { name: /Tipo de cambio/i });
    expect(fxInput).toBeEnabled();
    expect(await screen.findByText(/DOF Banxico · 01\/09\/2026/)).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: "Guardar cambios" });
    fireEvent.submit(submitBtn.closest("form")!);
    await waitFor(() => expect(mocks.validation).toHaveBeenCalledWith({
      message: "El tipo de cambio no puede ser 1 para moneda extranjera.",
    }));
    expect(mocks.mutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Usar sugerido" }));
    fireEvent.submit(submitBtn.closest("form")!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledWith(expect.objectContaining({
      exchange_rate: 19.85,
    }), expect.any(Object)));
  });

  it("FIN-A2: validates cross-currency edit using original rate for original contribution and new rate for new amount", async () => {
    // Invoice in MXN (balance 200 MXN). Original payment: 10 USD at 20 MXN/USD (= 200 MXN). Max allowed in MXN = 400.
    // Editing FX up to 40 MXN/USD means max new USD amount is 400 / 40 = 10 USD (NOT 600 / 40 = 15 USD).
    render(
      <EditPaymentDialog
        open
        onOpenChange={vi.fn()}
        payment={{ ...payment, currency: "USD", exchange_rate: 20, amount: 10 }}
        balance={200}
        invoiceCurrency="MXN"
        invoiceExchangeRate={1}
      />,
    );
    const fxInput = screen.getByRole("spinbutton", { name: /Tipo de cambio/i });
    fireEvent.change(fxInput, { target: { value: "40" } });
    submitAmount("11");
    await waitFor(() => expect(mocks.validation).toHaveBeenCalledWith({
      message: expect.stringMatching(/10\.00.*USD/),
    }));
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});
