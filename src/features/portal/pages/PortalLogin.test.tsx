import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ signIn: vi.fn(), resetPassword: vi.fn(), notifyAuthError: vi.fn(), dismissAuthError: vi.fn(), notifySuccess: vi.fn(), navigate: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, signIn: mocks.signIn, resetPassword: mocks.resetPassword }) }));
vi.mock("@/hooks/useNavigateTransition", () => ({ useNavigateTransition: () => mocks.navigate }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode } & Record<string, unknown>) => (
    <a href={to} {...props}>{children}</a>
  ),
}));
vi.mock("@/lib/ui/appFeedback", () => ({ notifyAuthError: mocks.notifyAuthError, dismissAuthError: mocks.dismissAuthError, notifySuccess: mocks.notifySuccess }));

import PortalLogin from "./PortalLogin";

describe("PortalLogin: fallos de conexión recuperables", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("mantiene la contraseña oculta y editable al volver de recuperación, sin enviar formularios", () => {
    const { unmount } = render(<PortalLogin />);
    const email = screen.getByLabelText("Correo electrónico");
    const password = screen.getByLabelText("Contraseña");
    expect(screen.getByRole("heading", { level: 1, name: "Portal de clientes" })).toBeVisible();
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAttribute("name", "email");
    expect(email).toHaveAttribute("spellcheck", "false");
    expect(email).toHaveAttribute("autocomplete", "username");
    expect(screen.getByRole("link", { name: "Acceso empleados" })).toHaveAttribute("href", "/");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.change(email, { target: { value: "qa-movil@example.invalid" } });
    fireEvent.change(password, { target: { value: "clave-ficticia-sin-enviar" } });
    expect(password).toHaveValue("clave-ficticia-sin-enviar");
    expect(password).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(password).toHaveAttribute("type", "text");
    expect(password).toHaveValue("clave-ficticia-sin-enviar");
    fireEvent.click(screen.getByRole("button", { name: "¿Olvidaste tu contraseña?" }));
    expect(screen.getByRole("heading", { level: 1, name: "Restablecer contraseña" })).toBeVisible();
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(screen.queryByLabelText("Contraseña")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue("qa-movil@example.invalid");
    expect(screen.getByRole("button", { name: "Enviar Enlace" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Volver a iniciar sesión" }));
    expect(email).toHaveFocus();
    expect(email).toHaveValue("qa-movil@example.invalid");
    const returned = screen.getByLabelText("Contraseña");
    expect(returned).toHaveValue("clave-ficticia-sin-enviar");
    expect(returned).toHaveAttribute("type", "password");
    fireEvent.change(returned, { target: { value: "clave-ficticia-de-regreso" } });
    expect(returned).toHaveValue("clave-ficticia-de-regreso");
    expect(returned).toHaveAttribute("type", "password");
    expect(mocks.signIn).not.toHaveBeenCalled();
    expect(mocks.resetPassword).not.toHaveBeenCalled();

    unmount();
    render(<PortalLogin />);
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "password");
  });

  it("desbloquea acceso tras excepción y permite reintentar sin aviso duplicado", async () => {
    const error = new Error("Failed to fetch");
    mocks.signIn.mockRejectedValueOnce(error).mockResolvedValueOnce({ error: null });
    render(<PortalLogin />);
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "demo@example.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "password-demo" } });
    fireEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Iniciar Sesión" })).toBeEnabled());
    expect(mocks.notifyAuthError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ error, title: expect.stringMatching(/conexión/i) }));
    fireEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledTimes(2));
    expect(mocks.signIn).toHaveBeenLastCalledWith("demo@example.test", "password-demo");
    expect(mocks.notifyAuthError).toHaveBeenCalledTimes(1);
    expect(mocks.dismissAuthError).toHaveBeenCalled();
  });

  it("desbloquea recuperación cuando arroja un fallo sin anunciar envío", async () => {
    const error = new Error("Failed to fetch");
    mocks.resetPassword.mockRejectedValueOnce(error).mockResolvedValueOnce({ error: null });
    render(<PortalLogin />);
    fireEvent.click(screen.getByRole("button", { name: "¿Olvidaste tu contraseña?" }));
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "demo@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar Enlace" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar Enlace" })).toBeEnabled());
    expect(mocks.notifyAuthError).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ error }));
    expect(mocks.notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enviar Enlace" }));
    await waitFor(() => expect(mocks.notifySuccess).toHaveBeenCalledOnce());
    expect(mocks.resetPassword).toHaveBeenLastCalledWith("demo@example.test");
  });

  it("conserva manejo de errores devueltos por el servicio", async () => {
    const error = new Error("Invalid login credentials");
    mocks.signIn.mockResolvedValueOnce({ error });
    render(<PortalLogin />);
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "demo@example.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "password-demo" } });
    fireEvent.click(screen.getByRole("button", { name: "Iniciar Sesión" }));
    await waitFor(() => expect(mocks.notifyAuthError).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Iniciar Sesión" })).toBeEnabled();
  });
});