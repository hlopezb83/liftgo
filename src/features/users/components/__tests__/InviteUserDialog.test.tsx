import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InviteUserDialog } from "../InviteUserDialog";

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  onCreated: vi.fn(),
  onOpenChange: vi.fn(),
}));

vi.mock("../../hooks/useUserManagement", () => ({
  useInviteUser: () => ({
    mutateAsync: mocks.mutateAsync,
    isPending: false,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mutateAsync.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("InviteUserDialog", () => {
  it("valida correo y contraseña opcional antes de enviar y resetea al completar", async () => {
    render(<InviteUserDialog open onOpenChange={mocks.onOpenChange} onCreated={mocks.onCreated} />);

    fireEvent.change(screen.getByLabelText("Nombre Completo"), { target: { value: "Ana López" } });
    fireEvent.change(screen.getByLabelText("Correo Electrónico"), { target: { value: "correo-invalido" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText("Ingresa un correo válido")).toBeInTheDocument();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Correo Electrónico"), { target: { value: "ana@liftgo.mx" } });
    fireEvent.change(screen.getByLabelText("Contraseña inicial (opcional)"), { target: { value: "corta" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    expect(await screen.findByText(/La contraseña debe tener 12-72 caracteres/)).toBeInTheDocument();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Contraseña inicial (opcional)"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear usuario" }));

    await waitFor(() =>
      expect(mocks.mutateAsync).toHaveBeenCalledWith({
        email: "ana@liftgo.mx",
        full_name: "Ana López",
        role: "dispatcher",
      }),
    );
    expect(mocks.onCreated).toHaveBeenCalledOnce();
    expect(mocks.onOpenChange).toHaveBeenCalledWith(false);
  });
});
