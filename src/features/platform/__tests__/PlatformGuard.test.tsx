import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformAccess } from "@/lib/auth/platformAccess.types";
import { getAuthSnapshot } from "@/lib/ui/authSnapshot";

const state = vi.hoisted(() => ({
  user: { id: "operator", email: "operator@example.com" } as { id: string; email: string } | null,
  isLoading: false,
  signOut: vi.fn(),
  operator: { data: { isOperator: true, profile: "root", revision: "1", capabilities: ["organizations.read", "organizations.details"] } as PlatformAccess | undefined, isPending: false, isError: false, refetch: vi.fn() },
  recovery: "idle",
  pathname: "/platform/organizations",
  search: "",
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => state }));
vi.mock("@/features/auth", () => ({ useRecoveryStatus: () => state.recovery }));
vi.mock("../hooks/usePlatformAccess", async (original) => ({ ...await original<typeof import("../hooks/usePlatformAccess")>(), usePlatformAccessStatus: () => state.operator }));
vi.mock("@/lib/observability/identity", () => ({ syncSentryIdentity: vi.fn().mockReturnValue(1), clearSentryIdentity: vi.fn().mockReturnValue(true) }));
vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: state.pathname, searchStr: state.search }),
  Navigate: ({ to, search }: { to: string; search?: Record<string, string> }) => {
    const qs = search ? new URLSearchParams(search).toString() : "";
    return <p>Destino: {qs ? `${to}?${qs}` : to}</p>;
  },
  Link: ({ to, search, children }: { to: string; search?: Record<string, string>; children: React.ReactNode }) => {
    const qs = search ? new URLSearchParams(search).toString() : "";
    return <a href={qs ? `${to}?${qs}` : to}>{children}</a>;
  },
}));
import { PlatformGuard } from "../components/PlatformGuard";

function tree() { return <PlatformGuard><p>Datos globales protegidos</p></PlatformGuard>; }

describe("PlatformGuard", () => {
  beforeEach(() => {
    state.user = { id: "operator", email: "operator@example.com" };
    state.isLoading = false;
    state.operator = { data: { isOperator: true, profile: "root", revision: "1", capabilities: ["organizations.read", "organizations.details"] }, isPending: false, isError: false, refetch: vi.fn() };
    state.recovery = "idle";
    state.pathname = "/platform/organizations";
    state.search = "";
    state.signOut.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("acepta asignación explícita sin proveedor empresarial y retira datos al revocar", () => {
    const view = render(tree());
    expect(screen.getByText("Datos globales protegidos")).toBeInTheDocument();
    expect(getAuthSnapshot().role).toBe("platform_operator");
    state.operator.data = { isOperator: false, profile: null, revision: null, capabilities: [] };
    view.rerender(tree());
    expect(screen.queryByText("Datos globales protegidos")).not.toBeInTheDocument();
    expect(screen.getByText("Acceso restringido")).toBeInTheDocument();
    expect(getAuthSnapshot().role).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(state.signOut).toHaveBeenCalledOnce();
  });

  it("envía al login con el destino interno cuando no hay sesión", () => {
    state.user = null;
    render(tree());
    expect(screen.getByText("Destino: /platform/login?next=%2Fplatform%2Forganizations")).toBeInTheDocument();
    expect(screen.queryByText("Datos globales protegidos")).not.toBeInTheDocument();
  });

  it("preserva el query string en next al redirigir al login sin sesión", () => {
    state.user = null;
    state.pathname = "/platform/support";
    state.search = "?status=open";
    render(tree());
    expect(screen.getByText("Destino: /platform/login?next=%2Fplatform%2Fsupport%3Fstatus%3Dopen")).toBeInTheDocument();
  });

  it("un error de verificación bloquea incluso un true en caché y permite reintentar", () => {
    state.operator.isError = true;
    render(tree());
    expect(screen.queryByText("Datos globales protegidos")).not.toBeInTheDocument();
    expect(getAuthSnapshot().role).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(state.operator.refetch).toHaveBeenCalledOnce();
  });

  it("la recuperación de contraseña conserva su formulario público", () => {
    state.recovery = "active";
    render(tree());
    expect(screen.getByText("Destino: /platform/login")).toBeInTheDocument();
    expect(screen.queryByText("Datos globales protegidos")).not.toBeInTheDocument();
  });

  it("no deja una pantalla de carga infinita sin conexión", () => {
    vi.useFakeTimers();
    state.operator = { data: undefined, isPending: true, isError: false, refetch: vi.fn() };
    render(tree());
    expect(screen.getByText("Verificando acceso…")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8_000));
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.queryByText("Datos globales protegidos")).not.toBeInTheDocument();
  });
});
