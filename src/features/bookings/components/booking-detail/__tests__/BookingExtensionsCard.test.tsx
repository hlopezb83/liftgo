import { render, screen } from "@testing-library/react";
import { TestRouter } from "@/test/router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ financial: true }));
vi.mock("@/features/users", () => ({ useHasModuleAccess: () => true, useHasFinancialAccess: () => access.financial }));
beforeEach(() => { access.financial = true; });
const release = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("../../../hooks/bookingActions/useBookingExtensions", () => ({
  useReleaseExtensionBilling: () => ({ mutate: release.mutate, isPending: false }),
}));

import { BookingExtensionsCard } from "../BookingExtensionsCard";

const base = {
  id: "ext-1",
  original_end_date: "2026-01-10",
  new_end_date: "2026-01-20",
  created_at: "2026-01-05T00:00:00Z",
};

function renderCard(ext: Record<string, unknown>) {
  return render(
    <TestRouter>
      <BookingExtensionsCard extensions={[{ ...base, ...ext }] as never} />
    </TestRouter>,
  );
}

describe("BookingExtensionsCard · extensión ya facturada", () => {
  it("dispatcher conserva motivo y fechas, sin badge ni enlace de facturación", async () => {
    access.financial = false;
    renderCard({ invoice_id: "inv-9", reason: "Extensión operativa de prueba" });
    expect(await screen.findByText("Extensión operativa de prueba")).toBeInTheDocument();
    expect(screen.getByText("Extensiones")).toBeInTheDocument();
    expect(screen.queryByText("Facturada")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /ver factura/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /facturar extensión/i })).not.toBeInTheDocument();
  });

  it("mantiene visible el botón de facturar pero deshabilitado, junto a Ver factura", async () => {
    renderCard({ invoice_id: "inv-9" });
    expect(await screen.findByRole("button", { name: /facturar extensión/i })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: /ver factura/i })).toBeInTheDocument();
    expect(screen.getByText("Facturada")).toBeInTheDocument();
  });

  it("permite facturar cuando la extensión aún no tiene factura", async () => {
    renderCard({});
    expect(await screen.findByRole("link", { name: /facturar extensión/i })).toHaveAttribute("href", expect.stringContaining("/invoices/new?extension_id="));
  });

  it("muestra pendiente de emisión cuando la factura sigue en borrador", async () => {
    renderCard({ pending_invoice_id: "inv-draft" });
    expect(await screen.findByText("Pendiente de emisión")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /facturar extensión/i })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: /ver factura/i })).toBeInTheDocument();
  });

  it("factura cancelada en definitiva: ofrece liberar y ya no dice Facturada", async () => {
    renderCard({
      invoice_id: "inv-9", booking_id: "bk-1",
      invoice: { status: "cancelled", cfdi_status: "cancelled", cancellation_status: "accepted", cfdi_uuid: "uuid" },
    });
    expect(await screen.findByText("Factura cancelada")).toBeInTheDocument();
    expect(screen.queryByText("Facturada")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /liberar para refacturar/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /ver factura/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /facturar extensión/i })).not.toBeInTheDocument();
  });

  it("cancelación aún pendiente ante el SAT: sigue facturada y sin liberación", async () => {
    renderCard({
      invoice_id: "inv-9", booking_id: "bk-1",
      invoice: { status: "cancelled", cfdi_status: "cancelled", cancellation_status: "pending", cfdi_uuid: "uuid" },
    });
    expect(await screen.findByText("Facturada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /liberar para refacturar/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /facturar extensión/i })).toHaveAttribute("aria-disabled", "true");
  });
});
