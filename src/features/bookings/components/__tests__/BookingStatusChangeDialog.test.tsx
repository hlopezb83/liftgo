import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingStatusChangeDialog } from "../BookingActionDialogs";

vi.mock("@/features/users", () => ({ useHasFinancialAccess: () => true }));

describe("BookingStatusChangeDialog", () => {
  it("vincula la etiqueta Nuevo estatus al selector mediante htmlFor/id", () => {
    render(
      <BookingStatusChangeDialog
        open
        onOpenChange={vi.fn()}
        currentStatus="confirmed"
        newStatus=""
        setNewStatus={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Nuevo estatus" })).toBeInTheDocument();
  });

  it("deshabilita Cancelar y Confirmar Cambio y bloquea cierre por Escape mientras isPending es true", () => {
    const onOpenChange = vi.fn();
    render(
      <BookingStatusChangeDialog
        open
        onOpenChange={onOpenChange}
        currentStatus="confirmed"
        newStatus="cancelled"
        setNewStatus={vi.fn()}
        isPending
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Confirmar Cambio" })).toBeDisabled();

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
