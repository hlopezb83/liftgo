import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CustomersPage from "../CustomersPage";

const state = vi.hoisted(() => ({ search: "", canWrite: true, create: vi.fn(), link: vi.fn(),
  navigate: vi.fn((to: unknown) => {
    if (typeof to === "object" && to !== null && "search" in to) state.search = String(to.search ?? "").replace(/^\?/, "");
  }) }));
vi.mock("@/components/dataTable/v2", () => ({ useLiftgoTable: () => ({}) }));
vi.mock("@/components/layout/ListPageLayout", () => ({
  ListPageLayout: ({ actions, onRowClick, mobileCardRender }: {
    actions: ReactNode; onRowClick: (customer: { id: string }) => void;
    mobileCardRender: (customer: { id: string }) => ReactNode;
  }) => <>{actions}<button onClick={() => onRowClick({ id: "customer-1" })}>Abrir fila</button>{mobileCardRender({ id: "customer-1" })}</>,
}));
vi.mock("@/contexts/pageActions", () => ({ usePageActions: vi.fn() }));
vi.mock("@/hooks/rbac", () => ({ useHasModuleAccess: () => state.canWrite }));
vi.mock("@/hooks/filters/useTableFilters", () => ({
  useTableFilters: () => ({ values: { q: "" }, set: vi.fn(), reset: vi.fn(), hasActive: false, filtered: [] }),
}));
vi.mock("@/hooks/useNavigateTransition", () => ({ useNavigateTransition: () => state.navigate }));
vi.mock("@/layouts/RoleGuard", () => ({ RoleGuard: () => null }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const location = () => ({ pathname: "/customers", searchStr: state.search ? `?${state.search}` : "", hash: "results" });
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    useLocation: (opts?: { select?: (loc: ReturnType<typeof location>) => unknown }) => opts?.select ? opts.select(location()) : location(),
    useRouter: () => ({ state: { location: { pathname: "/customers" } } }),
  };
});
vi.mock("@/lib/ui/appFeedback", () => ({ notifySuccess: vi.fn() }));
vi.mock("../../hooks/useCustomersColumns", () => ({ useCustomersColumns: () => [] }));
vi.mock("../../hooks/customerQueries", () => ({
  useCustomersIncremental: () => ({ data: { pages: [[]] }, isLoading: false, isError: false,
    refetch: vi.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn() }),
}));
vi.mock("../../hooks/useCustomers", () => ({
  useCustomers: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateCustomerWithProspectLink: () => ({ mutate: state.create, isPending: false }),
  useUpdateCustomer: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("../../components/CustomerMobileCard", () => ({
  CustomerMobileCard: ({ customer, onOpen }: { customer: { id: string }; onOpen: (id: string) => void }) => <button onClick={() => onOpen(customer.id)}>Abrir tarjeta</button>,
}));
vi.mock("../../components/CustomersToolbar", () => ({
  CustomersActions: ({ onCreate }: { onCreate: () => void }) => <button onClick={onCreate}>Nuevo cliente</button>,
  CustomersSecondaryActions: () => null,
  CustomersFilters: () => null,
}));
vi.mock("../../components/CustomerFormDialog", () => ({
  CustomerFormDialog: ({ open, onOpenChange, onSubmit, initialData }: {
    open: boolean; onOpenChange: (open: boolean) => void;
    onSubmit: (data: { name: string }) => void; initialData?: { name?: string };
  }) => open ? (
    <div role="dialog" aria-label="Alta de cliente">
      <p>{initialData?.name ?? "Alta independiente"}</p>
      <button onClick={() => onOpenChange(false)}>Cancelar</button>
      <button onClick={() => onSubmit({ name: initialData?.name ?? "Cliente independiente" })}>Guardar cliente</button>
    </div>
  ) : null,
}));

beforeEach(() => {
  vi.clearAllMocks();
  state.search = "";
  state.canWrite = true;
});
afterEach(cleanup);

async function finishCreate() {
  fireEvent.click(screen.getByRole("button", { name: "Guardar cliente" }));
  await act(async () => { state.create.mock.calls[0][1].onSuccess({ id: "customer-new" }); });
}

describe("CustomersPage — origen del alta", () => {
  it("cancelar una conversión no vincula el siguiente cliente independiente al prospecto anterior", async () => {
    state.search = "from_prospect=true&prospect_id=prospect-1&company=Origen";
    render(<CustomersPage />);
    expect(screen.getByText("Origen")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Nuevo cliente" }));
    expect(screen.getByText("Alta independiente")).toBeInTheDocument();
    await finishCreate();
    expect(state.create).toHaveBeenCalledWith(
      expect.objectContaining({ prospectId: null }),
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("una conversión guardada conserva la vinculación al prospecto correcto", async () => {
    state.search = "from_prospect=true&prospect_id=prospect-1&company=Origen";
    render(<CustomersPage />);
    await finishCreate();
    expect(state.create).toHaveBeenCalledWith(
      expect.objectContaining({ prospectId: "prospect-1" }),
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("el acceso rápido abre un alta limpia aunque la página ya estuviera montada", () => {
    const { rerender } = render(<CustomersPage />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    state.search = "new=1";
    rerender(<CustomersPage />);
    expect(screen.getByRole("dialog", { name: "Alta de cliente" })).toBeInTheDocument();
    expect(screen.getByText("Alta independiente")).toBeInTheDocument();
    expect(state.search).toBe("");
  });

  it("una URL de alta no abre el formulario para un rol sin permiso de escritura", () => {
    state.canWrite = false;
    state.search = "new=1";
    render(<CustomersPage />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.create).not.toHaveBeenCalled();
  });
});

describe("CustomersPage - origen de la ficha", () => {
  it.each(["Abrir fila", "Abrir tarjeta"])("preserva la URL exacta al usar %s", (label) => {
    state.search = "q=aceros&page=3&status=active";
    render(<CustomersPage />);
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(state.navigate).toHaveBeenCalledWith("/customers/customer-1", {
      state: { customerListBackTo: "/customers?q=aceros&page=3&status=active#results" },
    });
  });
});
