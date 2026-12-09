import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ allowed: true, hook: vi.fn(), refresh: vi.fn() }));
vi.mock("@/hooks/rbac", () => ({ useHasModuleAccess: () => mocks.allowed }));
vi.mock("../../hooks/forklifts/useAvailabilityReasons", () => ({ useAvailabilityReasons: mocks.hook }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ to, params, children, ...props }: { to: string; params?: { id?: string }; children: React.ReactNode }) => <a href={params?.id ? to.replace("$id", params.id) : to} {...props}>{children}</a> }));
import { EquipmentAvailabilityLookup } from "../EquipmentAvailabilityLookup";

const equipment = [{ id: "f1", name: "Unidad A" }];
const dates = { from: new Date(2026, 10, 10), to: new Date(2026, 10, 12) };
const unit = { ...equipment[0], model: "FD50", status: "rented", organization_id: "org-a" };
const ready = { allowed: true, isFetching: false, isPending: false, isError: false, refresh: mocks.refresh,
  data: { unavailable: [], availableUnits: [unit], reservableWhileRented: [unit], evidenceIncomplete: false } };

beforeEach(() => { mocks.allowed = true; mocks.hook.mockReset().mockReturnValue(ready); mocks.refresh.mockReset(); });

describe("EquipmentAvailabilityLookup", () => {
  it("does not mount the lookup until opened, and returns focus to its trigger", async () => {
    render(<EquipmentAvailabilityLookup equipment={equipment} initialRange={dates} />);
    const trigger = screen.getByRole("button", { name: "Consultar disponibilidad por fechas" });
    expect(mocks.hook).not.toHaveBeenCalled();
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Disponibilidad por fechas" })).toBeInTheDocument();
    expect(mocks.hook).toHaveBeenLastCalledWith(dates, true, "f1");
    expect(screen.getByText("Estado operativo: Rentado")).toBeInTheDocument();
    expect(screen.getByText("Disponible para reservar en las fechas seleccionadas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("requires dates and does not present a cached result before they are selected", () => {
    render(<EquipmentAvailabilityLookup equipment={equipment} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar disponibilidad por fechas" }));
    expect(mocks.hook).toHaveBeenLastCalledWith(undefined, false, "f1");
    expect(screen.getByText("Selecciona equipo y ambas fechas para consultar.")).toBeInTheDocument();
    expect(screen.queryByText(/Disponible para reservar/)).not.toBeInTheDocument();
  });

  it("associates an inverted period only with the end field and queries again after a same-day correction", () => {
    render(<EquipmentAvailabilityLookup equipment={equipment} initialRange={dates} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar disponibilidad por fechas" }));
    const from = screen.getByRole("textbox", { name: "Fechas de consulta — inicio" });
    const to = screen.getByRole("textbox", { name: "Fechas de consulta — fin" });
    to.focus();
    fireEvent.change(to, { target: { value: "09/11/2026" } });
    expect(to).toHaveFocus();
    expect(to).toHaveAttribute("aria-invalid", "true");
    expect(to).toHaveAccessibleDescription("La fecha de fin debe ser igual o posterior a la de inicio");
    expect(from).not.toHaveAttribute("aria-invalid", "true");
    expect(from).not.toHaveAccessibleDescription(/posterior/);
    expect(screen.queryByText("Selecciona equipo y ambas fechas para consultar.")).not.toBeInTheDocument();
    expect(screen.queryByText(/Disponible para reservar/)).not.toBeInTheDocument();
    expect(mocks.hook).toHaveBeenLastCalledWith({ from: dates.from, to: new Date(2026, 10, 9) }, false, "f1");
    fireEvent.change(to, { target: { value: "10/11/2026" } });
    expect(to).toHaveFocus();
    expect(to).not.toHaveAttribute("aria-invalid", "true");
    expect(to).not.toHaveAccessibleDescription(/posterior/);
    expect(mocks.hook).toHaveBeenLastCalledWith({ from: dates.from, to: dates.from }, true, "f1");
    expect(screen.getByText("Disponible para reservar en las fechas seleccionadas")).toBeVisible();
  });

  it("shows only a verified cause link, and preserves error/retry feedback", () => {
    const unavailable = [{ unit, bookingId: "b1", reason: { code: "reservation", label: "Reserva en las fechas seleccionadas", detail: "Reserva confirmada.", nextAction: "Elige otras fechas." } }];
    mocks.hook.mockReturnValue({ ...ready, data: { ...ready.data, availableUnits: [], unavailable } });
    const { rerender } = render(<EquipmentAvailabilityLookup equipment={equipment} initialRange={dates} />);
    fireEvent.click(screen.getByRole("button", { name: "Consultar disponibilidad por fechas" }));
    expect(screen.getByRole("link", { name: "Ver reserva que explica el bloqueo" })).toHaveAttribute("href", "/bookings/b1");
    mocks.hook.mockReturnValue({ ...ready, isError: true });
    rerender(<EquipmentAvailabilityLookup equipment={equipment} initialRange={dates} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudieron verificar");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar motivos" }));
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("hides the lookup without fleet read permission", () => {
    mocks.allowed = false;
    render(<EquipmentAvailabilityLookup equipment={equipment} initialRange={dates} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(mocks.hook).not.toHaveBeenCalled();
  });
});
