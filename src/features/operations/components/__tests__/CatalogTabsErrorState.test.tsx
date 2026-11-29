import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { DriversTab } from "../DriversTab";
import { EquipmentModelsTab } from "../EquipmentModelsTab";
import { MaintenancePoliciesTab } from "../MaintenancePoliciesTab";
import { MechanicsTab } from "../MechanicsTab";

/**
 * Ronda 4 (FE4-01): en viewport móvil, las pestañas de catálogos deben mostrar
 * QueryErrorState cuando su query principal falla, en lugar de la lista vacía
 * de MobileCardList (que sugeriría "no hay registros" cuando en realidad el
 * fetch nunca llegó a responder).
 */

const useDriversMock = vi.fn();
const useMechanicsMock = vi.fn();
const useEquipmentModelsMock = vi.fn();
const useEquipmentModelCatalogMock = vi.fn();
const useMaintenancePoliciesMock = vi.fn();
const useForkliftsMock = vi.fn();
const access = vi.hoisted(() => ({ full: false, mobile: true }));
vi.mock("@/features/users", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/features/users")>(),
  useHasModuleAccess: () => access.full,
  useUserRole: () => ({ data: "auditor", isLoading: false, isError: false }),
  useRolePermissions: () => ({ data: { auditor: { Configuración: access.full ? "full" : "read" } }, isLoading: false, isError: false }),
}));

function idleMutation() {
  return { mutate: vi.fn(), isPending: false };
}

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => access.mobile,
  useIsTabletOrBelow: () => access.mobile,
}));

vi.mock("@/features/fleet", () => ({
  useDrivers: () => useDriversMock(),
  useCreateDriver: idleMutation,
  useUpdateDriver: idleMutation,
  useDeleteDriver: idleMutation,
  useEquipmentModels: () => useEquipmentModelsMock(),
  useEquipmentModelCatalog: () => useEquipmentModelCatalogMock(),
  useActivateEquipmentModel: idleMutation,
  useUpdateEquipmentModel: idleMutation,
  useDeleteEquipmentModel: idleMutation,
  useForklifts: () => useForkliftsMock(),
}));

vi.mock("@/features/maintenance", () => ({
  useMechanics: () => useMechanicsMock(),
  useCreateMechanic: idleMutation,
  useUpdateMechanic: idleMutation,
  useDeleteMechanic: idleMutation,
  useMaintenancePolicies: () => useMaintenancePoliciesMock(),
  useMaintenancePolicyOptions: () => ({ ...idleQueryResult, isReady: true }),
  useCreateMaintenancePolicy: idleMutation,
  useUpdateMaintenancePolicy: idleMutation,
  useDeleteMaintenancePolicy: idleMutation,
}));

// Dependencias auxiliares de MaintenancePoliciesTab, ajenas al escenario de
// error de la query principal: sin estos mocks harían fetch real (la barrera
// de red del setup las bloquearía). No mockean el componente bajo prueba.
vi.mock("@/features/bookings", () => ({
  useBookings: () => idleQueryResult,
}));

vi.mock("@/features/availability", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/availability")>();
  return { ...actual, useServerTodayMty: () => "2026-09-08" };
});

// MaintenanceBufferCard consulta company-settings; no forma parte del
// comportamiento evaluado (error/reintento de la lista de pólizas).
vi.mock("../MaintenanceBufferCard", () => ({
  MaintenanceBufferCard: () => null,
}));

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>{ui}</QueryClientProvider>,
  );
}

const errorQueryResult = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() };
const idleQueryResult = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() };

beforeEach(() => {
  access.full = false;
  access.mobile = true;
  useDriversMock.mockReset();
  useMechanicsMock.mockReset();
  useEquipmentModelsMock.mockReset();
  useEquipmentModelCatalogMock.mockReset();
  useMaintenancePoliciesMock.mockReset();
  useForkliftsMock.mockReset();
  useForkliftsMock.mockReturnValue(idleQueryResult);
  useEquipmentModelCatalogMock.mockReturnValue(idleQueryResult);
});

describe.each([
  { Component: DriversTab, mock: useDriversMock, label: "Agregar conductor", edit: "Editar conductor", row: { id: "d1", name: "Operador visible", is_active: true } },
  { Component: MechanicsTab, mock: useMechanicsMock, label: "Agregar mecánico", edit: "Editar mecánico", row: { id: "m1", name: "Mecánico visible", is_active: true } },
  { Component: EquipmentModelsTab, mock: useEquipmentModelsMock, label: "Habilitar modelo", edit: "Editar tarifas y alias", row: { id: "e1", manufacturer: "Toyota", model: "8FG", default_fuel_type: "gas" } },
])("$label: permisos de configuración", ({ Component, mock, label, edit, row }) => {
  it.each([true, false])("con read conserva datos y oculta escritura (mobile=%s)", (mobile) => {
    access.mobile = mobile;
    mock.mockReturnValue({ ...idleQueryResult, data: [row] });
    renderWithProviders(<Component />);
    expect(screen.getByText(row.name ?? /Toyota/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: label })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Eliminar|Desactivar/ })).not.toBeInTheDocument();
  });

  it("full puede abrir captura; perder el permiso cierra la captura", () => {
    access.full = true;
    mock.mockReturnValue({ ...idleQueryResult, data: [row] });
    const client = createTestQueryClient();
    const view = render(<QueryClientProvider client={client}><Component /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    access.full = false;
    view.rerender(<QueryClientProvider client={client}><Component /></QueryClientProvider>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe.each([
  { Component: DriversTab, mock: useDriversMock, add: "Agregar conductor", edit: "Editar conductor", extra: "Número de Licencia" },
  { Component: MechanicsTab, mock: useMechanicsMock, add: "Agregar mecánico", edit: "Editar mecánico", extra: "Especialización" },
])("$add: accesibilidad del formulario", ({ Component, mock, add, edit, extra }) => {
  const rows = [
    { id: "first", name: "Primera persona", is_active: true },
    { id: "second", name: "Segunda persona", is_active: true },
  ];

  function setup() {
    access.full = true;
    mock.mockReturnValue({ ...idleQueryResult, data: rows });
    const client = createTestQueryClient();
    const view = () => <QueryClientProvider client={client}><Component /></QueryClientProvider>;
    const result = render(view());
    return () => result.rerender(view());
  }

  function markVisible(target: HTMLElement) {
    // happy-dom no calcula la geometría del destino de foco.
    vi.spyOn(target, "getClientRects").mockReturnValue([new DOMRect(0, 0, 120, 40)] as unknown as DOMRectList);
  }

  async function expectRestored(target: HTMLElement) {
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(target).toHaveFocus());
  }

  it.each(["Cancelar", "Cerrar"])("asocia todas las etiquetas y devuelve el foco tras %s", async (close) => {
    setup();
    const opener = screen.getByRole("button", { name: add });
    markVisible(opener);
    fireEvent.click(opener);
    const dialog = within(screen.getByRole("dialog"));

    for (const name of ["Nombre", "Teléfono", "Correo", extra, "Notas"]) {
      expect(dialog.getByRole("textbox", { name })).toBeInTheDocument();
    }
    expect(dialog.getByRole("switch", { name: "Activo" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: close }));
    await expectRestored(opener);
  });

  it.each([false, true])("Escape devuelve el foco al botón de la fila correcta (mobile=%s)", async (mobile) => {
    access.mobile = mobile;
    setup();
    const opener = screen.getAllByRole("button", { name: edit })[1];
    markVisible(opener);
    fireEvent.click(opener);
    expect(within(screen.getByRole("dialog")).getByRole("textbox", { name: "Nombre" })).toHaveValue("Segunda persona");

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await expectRestored(opener);
  });

  it("devuelve el foco a Agregar si el disparador de edición se desmonta", async () => {
    const rerender = setup();
    const addButton = screen.getByRole("button", { name: add });
    const opener = screen.getAllByRole("button", { name: edit })[1];
    markVisible(addButton);
    fireEvent.click(opener);
    access.mobile = false;
    rerender();
    expect(opener).not.toBeInTheDocument();

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    await expectRestored(addButton);
  });
});

const cases: Array<{
  name: string;
  Component: () => React.JSX.Element;
  mock: ReturnType<typeof vi.fn>;
  emptyMessage: string;
}> = [
  { name: "DriversTab", Component: DriversTab, mock: useDriversMock, emptyMessage: "No hay operadores registrados" },
  { name: "MechanicsTab", Component: MechanicsTab, mock: useMechanicsMock, emptyMessage: "No hay mecánicos registrados" },
  { name: "EquipmentModelsTab", Component: EquipmentModelsTab, mock: useEquipmentModelsMock, emptyMessage: "No hay modelos de equipo configurados" },
  { name: "MaintenancePoliciesTab", Component: MaintenancePoliciesTab, mock: useMaintenancePoliciesMock, emptyMessage: "No hay pólizas de mantenimiento configuradas" },
];

describe.each(cases)("$name en móvil (FE4-01)", ({ Component, mock, emptyMessage }) => {
  it("muestra QueryErrorState con botón de reintentar cuando la query falla, no la lista vacía", () => {
    mock.mockReturnValue(errorQueryResult);

    renderWithProviders(<Component />);

    expect(screen.getByText(/No se pudo cargar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reintentar/i })).toBeInTheDocument();
    expect(screen.queryByText(emptyMessage)).not.toBeInTheDocument();
  });
});
