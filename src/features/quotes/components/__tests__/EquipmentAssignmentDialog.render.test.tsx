import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EquipmentAssignmentDialog } from "../EquipmentAssignmentDialog";

const availability = vi.hoisted(() => ({
  dateRangeError: undefined as string | undefined,
  availableForklifts: [], datesSelected: false, isLoading: false,
  isSuccess: false, isError: false, refetch: vi.fn(),
  useBookings: vi.fn(() => ({ data: [] })),
}));

vi.mock("@/features/availability", () => ({
  computeFleetAvailability: () => ({ rentedForkliftIds: new Set() }),
}));
vi.mock("@/hooks/useServerTodayMty", () => ({
  useServerTodayMty: () => "2026-09-23",
}));
vi.mock("@/features/bookings", () => ({ useBookings: () => availability.useBookings() }));
vi.mock("@/features/fleet", () => ({
  useAvailableForklifts: () => availability,
}));

describe("EquipmentAssignmentDialog", () => {
  beforeEach(() => {
    availability.useBookings.mockClear();
    Object.assign(availability, {
      dateRangeError: undefined, datesSelected: false, isLoading: false, isSuccess: false, isError: false,
    });
  });

  it("no consulta useBookings mientras el diálogo está cerrado", () => {
    const props = {
      open: false,
      onOpenChange: vi.fn(),
      startDate: null,
      endDate: null,
      rentalMeta: [],
      models: [],
      forklifts: [],
      onConfirm: vi.fn(),
    };
    const { rerender } = render(<EquipmentAssignmentDialog {...props} />);
    expect(availability.useBookings).not.toHaveBeenCalled();
    rerender(<EquipmentAssignmentDialog {...props} open />);
    expect(availability.useBookings).toHaveBeenCalled();
  });

  it("mantiene abierto el formulario al actualizarse sin reiniciar sus campos", () => {
    const props = {
      open: true,
      onOpenChange: vi.fn(),
      startDate: null,
      endDate: null,
      rentalMeta: [],
      models: [],
      forklifts: [],
      onConfirm: vi.fn(),
    };
    const { rerender } = render(<EquipmentAssignmentDialog {...props} />);
    rerender(<EquipmentAssignmentDialog {...props} />);
    expect(screen.getByRole("heading", { name: "Asignar equipos" })).toBeInTheDocument();
  });

  it("no anuncia falta de unidades mientras consulta disponibilidad", () => {
    Object.assign(availability, { datesSelected: true, isLoading: true });
    render(<EquipmentAssignmentDialog
      open onOpenChange={vi.fn()} startDate="2026-09-25" endDate="2026-09-29"
      rentalMeta={[{ modelId: "m1", quantity: 1 }]} models={[]} forklifts={[]}
      onConfirm={vi.fn()}
    />);
    expect(screen.getByText("Comprobando disponibilidad…")).toBeInTheDocument();
    expect(screen.queryByText(/Sin unidades disponibles para:/)).not.toBeInTheDocument();
  });
  it("shows a local date error instead of stock or network errors and blocks confirmation", () => {
    Object.assign(availability, { dateRangeError: "La fecha de fin debe ser posterior a la de inicio" });
    render(<EquipmentAssignmentDialog
      open onOpenChange={vi.fn()} startDate="2026-09-29" endDate="2026-09-25"
      rentalMeta={[{ modelId: "m1", quantity: 1 }]} models={[]} forklifts={[]}
      onConfirm={vi.fn()}
    />);
    expect(screen.getByText(/Corrige las fechas de la cotización/)).toBeInTheDocument();
    expect(screen.queryByText(/Sin unidades disponibles para:/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar y Crear reservas" })).toBeDisabled();
  });

});
