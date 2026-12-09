import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RecurringInvoicesResultDialog } from "../RecurringInvoicesResultDialog";

const { copy } = vi.hoisted(() => ({ copy: vi.fn().mockResolvedValue(true) }));

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="#invoice">{children}</a>,
}));
vi.mock("@/lib/ui/copyWithFeedback", () => ({ copyWithFeedback: copy }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("separa las facturas existentes de las creadas y no ofrece reintentar el grupo obsoleto", () => {
  render(
    <RecurringInvoicesResultDialog
      open
      onOpenChange={() => {}}
      onRetry={() => {}}
      isRetrying={false}
      result={{
        invoicesCreated: 1,
        created: [{ bookingIds: ["a"], invoiceId: "new", invoiceNumber: "FAC-0002" }],
        alreadyExisting: [{ bookingIds: ["b"], invoiceId: "old", invoiceNumber: "FAC-0001" }],
        failed: [{ bookingIds: ["a", "b"], error: "El grupo de reservas cambió: actualiza la vista previa." }],
      }}
    />,
  );

  expect(screen.getByText("Creadas (1)")).toBeInTheDocument();
  expect(screen.getByText("Ya existentes (1)")).toBeInTheDocument();
  expect(screen.getByText("FAC-0001")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
});


it("éxito parcial de una reserva ofrece revisión nueva, no reintento directo", () => {
  const onReview = vi.fn();
  render(<RecurringInvoicesResultDialog open onOpenChange={() => {}} onRetry={onReview}
    isRetrying={false} retryRequiresReview result={{
      created: [{ bookingIds: ["same-booking"], invoiceId: "november", invoiceNumber: "FAC-NOV" }],
      failed: [{ bookingIds: ["same-booking"], error: "El grupo de reservas cambió: actualiza la vista previa." }],
    }} />);
  expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  expect(screen.getByText(/vuelve a activar/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Revisar períodos fallidos" }));
  expect(onReview).toHaveBeenCalledWith(["same-booking"]);
});

it("identifica un grupo por folio y cliente, copia el detalle y conserva los UUID al revisar", () => {
  const firstId = "11111111-1111-4111-8111-111111111111";
  const secondId = "22222222-2222-4222-8222-222222222222";
  const onReview = vi.fn();
  const reason = "Los datos fiscales cambiaron; actualiza la vista previa";

  render(<RecurringInvoicesResultDialog open onOpenChange={() => {}} onRetry={onReview}
    isRetrying={false} retryRequiresReview
    bookingDetails={[
      { bookingId: secondId, bookingCode: " RSV-0102 ", customerName: " Cliente Beta " },
      { bookingId: firstId, bookingCode: " RSV-0101 ", customerName: " Cliente Alfa " },
      { bookingId: firstId, bookingCode: " RSV-0101 ", customerName: " Cliente Alfa " },
    ]}
    result={{ failed: [{ bookingIds: [firstId, secondId], error: reason }] }}
  />);

  expect(screen.getAllByText("RSV-0101 · Cliente Alfa")).toHaveLength(1);
  expect(screen.getAllByText("RSV-0102 · Cliente Beta")).toHaveLength(1);
  expect(screen.queryByText(firstId)).not.toBeInTheDocument();
  expect(screen.queryByText(secondId)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Copiar detalle" }));
  expect(copy).toHaveBeenCalledTimes(1);
  const copied = copy.mock.calls[0][0] as string;
  for (const value of [reason, "RSV-0101 · Cliente Alfa", "RSV-0102 · Cliente Beta", firstId, secondId]) {
    expect(copied).toContain(value);
  }

  fireEvent.click(screen.getByRole("button", { name: "Revisar períodos fallidos" }));
  expect(onReview).toHaveBeenCalledExactlyOnceWith([firstId, secondId]);
});

it("mantiene identificables las reservas sin folio o sin datos y omite clientes vacíos", () => {
  const nullCodeId = "33333333-3333-4333-8333-333333333333";
  const blankCodeId = "44444444-4444-4444-8444-444444444444";
  const missingCustomerId = "55555555-5555-4555-8555-555555555555";
  const missingDetailsId = "66666666-6666-4666-8666-666666666666";

  render(<RecurringInvoicesResultDialog open onOpenChange={() => {}} onRetry={() => {}}
    isRetrying={false}
    bookingDetails={[
      { bookingId: nullCodeId, bookingCode: null, customerName: " Cliente sin folio " },
      { bookingId: blankCodeId, bookingCode: "   ", customerName: "   " },
      { bookingId: missingCustomerId, bookingCode: " RSV-0042 ", customerName: null },
    ]}
    result={{ failed: [{
      bookingIds: [nullCodeId, blankCodeId, missingCustomerId, missingDetailsId],
      error: "No se pudo generar la factura",
    }] }}
  />);

  expect(screen.getByText(`Reserva sin folio (${nullCodeId}) · Cliente sin folio`)).toBeInTheDocument();
  expect(screen.getByText(`Reserva sin folio (${blankCodeId})`)).toBeInTheDocument();
  expect(screen.getByText("RSV-0042")).toBeInTheDocument();
  expect(screen.getByText(`Reserva sin folio (${missingDetailsId})`)).toBeInTheDocument();
});
