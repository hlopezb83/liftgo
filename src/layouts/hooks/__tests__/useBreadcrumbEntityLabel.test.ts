import { renderHook, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createQueryWrapper } from "@/test/helpers/queryClient";

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn((_table: string) => ({ select }));
const useUserRoleMock = vi.fn();
const useRolePermissionsMock = vi.fn();

const DEFAULT_PERMS = {
  admin: {
    Facturas: "full",
    Flota: "full",
    Clientes: "full",
    Cotizaciones: "full",
    Contratos: "full",
    Reservas: "full",
    Entregas: "full",
    Proveedores: "full",
  },
  dispatcher: {
    Facturas: "full",
    Flota: "full",
  },
  mechanic: {
    Facturas: "none",
    Flota: "read",
  },
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (table: string) => from(table) },
}));

vi.mock("@/features/users", async () => {
  const actual = await vi.importActual<typeof import("@/features/users")>("@/features/users");
  return {
    ...actual,
    useUserRole: () => useUserRoleMock(),
    useRolePermissions: () => useRolePermissionsMock(),
  };
});

import { useBreadcrumbEntityLabel } from "../useBreadcrumbEntityLabel";

const UUID = "11111111-2222-3333-4444-555555555555";

describe("useBreadcrumbEntityLabel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserRoleMock.mockReturnValue({ data: "admin", isLoading: false, isError: false });
    useRolePermissionsMock.mockReturnValue({ data: DEFAULT_PERMS, isLoading: false, isError: false });
  });

  it("no consulta cuando el segmento no tiene resolver", () => {
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useBreadcrumbEntityLabel(`/unknown/${UUID}`),
      { wrapper: Wrapper },
    );
    expect(from).not.toHaveBeenCalled();
    expect(result.current.targetSegment).toBeNull();
    expect(result.current.label).toBeNull();
  });

  it("no consulta cuando el segundo segmento no es UUID-like", () => {
    const { Wrapper } = createQueryWrapper();
    renderHook(() => useBreadcrumbEntityLabel("/invoices/new"), { wrapper: Wrapper });
    expect(from).not.toHaveBeenCalled();
  });

  it("resuelve y formatea label para una factura existente", async () => {
    maybeSingle.mockResolvedValueOnce({ data: { invoice_number: "FAC-0042" }, error: null });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useBreadcrumbEntityLabel(`/invoices/${UUID}`),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.label).toBe("FAC-0042"));
    expect(from).toHaveBeenCalledWith("invoices");
    expect(result.current.targetSegment).toBe(UUID);
  });

  it("combina manufacturer + model para fleet, con fallback a name", async () => {
    maybeSingle.mockResolvedValueOnce({
      data: { manufacturer: "Toyota", model: "8FGCU25", name: "MX-001" },
      error: null,
    });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useBreadcrumbEntityLabel(`/fleet/${UUID}`),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.label).toBe("Toyota 8FGCU25"));
  });

  it("no consulta ni expone label cuando el rol tiene acceso none en el módulo", () => {
    useUserRoleMock.mockReturnValue({ data: "mechanic", isLoading: false, isError: false });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useBreadcrumbEntityLabel(`/invoices/${UUID}`),
      { wrapper: Wrapper },
    );
    expect(from).not.toHaveBeenCalled();
    expect(result.current.label).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it("no consulta ni expone label para dispatcher en rutas financieras aunque permisos digan full", () => {
    useUserRoleMock.mockReturnValue({ data: "dispatcher", isLoading: false, isError: false });
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(
      () => useBreadcrumbEntityLabel(`/invoices/${UUID}`),
      { wrapper: Wrapper },
    );
    expect(from).not.toHaveBeenCalled();
    expect(result.current.label).toBeNull();
  });

  it("no consulta mientras carga el rol o si falla la carga de permisos", () => {
    useUserRoleMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const { Wrapper } = createQueryWrapper();
    const loadingResult = renderHook(
      () => useBreadcrumbEntityLabel(`/invoices/${UUID}`),
      { wrapper: Wrapper },
    );
    expect(from).not.toHaveBeenCalled();
    expect(loadingResult.result.current.label).toBeNull();

    useUserRoleMock.mockReturnValue({ data: "admin", isLoading: false, isError: false });
    useRolePermissionsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    const errorResult = renderHook(
      () => useBreadcrumbEntityLabel(`/invoices/${UUID}`),
      { wrapper: Wrapper },
    );
    expect(from).not.toHaveBeenCalled();
    expect(errorResult.result.current.label).toBeNull();
  });
});
