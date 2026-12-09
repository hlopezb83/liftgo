import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: { data: "admin" as string | null, isLoading: false, isError: false },
  perms: { data: {} as Record<string, unknown> | undefined, isLoading: false, isError: false },
  access: {} as Record<string, "none" | "read" | "full">,
}));

vi.mock("@/hooks/rbac", () => ({
  useUserRole: () => state.role,
  useRolePermissions: () => state.perms,
}));
vi.mock("@/lib/rbac", () => ({
  getAccessLevel: (_perms: unknown, _role: unknown, module: string) => state.access[module] ?? "none",
}));
vi.mock("@tanstack/react-router", () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid="navigate">{to}</div>,
}));
vi.mock("@/app-routes/RouteSkeletons", () => ({ PageFallback: () => <div data-testid="fallback" /> }));
vi.mock("@/layouts/NoAccess", () => ({
  NoAccess: ({ reason }: { reason: string }) => <div data-testid="no-access">{reason}</div>,
}));
vi.mock("@/layouts/RoleGuard", () => ({
  RoleGuard: ({ module, children }: { module: string; children: ReactNode }) => (
    <div data-testid="role-guard" data-module={module}>{children}</div>
  ),
}));

import { HomeRedirect } from "../HomeRedirect";

const Dashboard = () => <div data-testid="dashboard" />;

beforeEach(() => {
  state.role = { data: "admin", isLoading: false, isError: false };
  state.perms = { data: {}, isLoading: false, isError: false };
  state.access = {};
});

describe("HomeRedirect", () => {
  it("muestra el fallback mientras rol o permisos cargan", () => {
    state.perms = { ...state.perms, isLoading: true };
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
  });

  it("falla cerrado si rol o permisos no se pudieron verificar", () => {
    state.role = { ...state.role, isError: true };
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("no-access")).toHaveTextContent("error");
  });

  it("sin rol no renderiza el Dashboard", () => {
    state.role = { ...state.role, data: null };
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("no-access")).toHaveTextContent("no-role");
  });

  it("renderiza el Dashboard protegido cuando el rol tiene acceso", () => {
    state.access = { Dashboard: "read" };
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("role-guard")).toHaveAttribute("data-module", "Dashboard");
    expect(screen.getByTestId("role-guard")).toContainElement(screen.getByTestId("dashboard"));
  });

  it("redirige al primer módulo operativo permitido si el Dashboard es none", () => {
    state.access = { Dashboard: "none", Reservas: "none", Entregas: "read", Flota: "full" };
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("navigate")).toHaveTextContent("/deliveries");
  });

  it("aterriza en /help si ningún módulo candidato está permitido", () => {
    render(<HomeRedirect Dashboard={Dashboard} />);
    expect(screen.getByTestId("navigate")).toHaveTextContent("/help");
  });
});
