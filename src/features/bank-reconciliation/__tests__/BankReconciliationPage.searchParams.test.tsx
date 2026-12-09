import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TestRouter } from "@/test/router";

const mocks = vi.hoisted(() => ({
  useBankStatementLines: vi.fn(),
  workspaceProps: null as null | {
    status: string;
    search: string;
    onStatusChange: (next: "all" | "unmatched" | "suggested" | "matched" | "ignored") => void;
    onSearchChange: (next: string) => void;
  },
}));

vi.mock("@/layouts/RoleGuard", () => ({
  RoleGuard: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/lib/router-compat-ui", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("../hooks/useBankWriteAccess", () => ({ useBankWriteAccess: () => false }));
vi.mock("../hooks/useBankAccounts", () => ({
  useBankAccounts: () => ({
    data: [
      { id: "acc-1", name: "BBVA", last4: "1234", currency: "MXN", is_active: true },
      { id: "acc-2", name: "Santander", last4: "5678", currency: "USD", is_active: false },
    ],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("../hooks/useBankStatementLines", () => ({
  useBankStatementLines: (accountId: string, opts: unknown) => {
    mocks.useBankStatementLines(accountId, opts);
    return { data: [], totalCount: 120, isLoading: false, isError: false, refetch: vi.fn() };
  },
  useBankReconciliationKpis: () => ({
    data: { unmatched: 0, suggested: 0, matched: 0, ignored: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("../components/ReconciliationKpiCards", () => ({
  ReconciliationKpiCards: () => null,
}));
vi.mock("../components/BankReconciliationWorkspace", () => ({
  BankReconciliationWorkspace: (props: NonNullable<typeof mocks.workspaceProps>) => {
    mocks.workspaceProps = props;
    return (
      <div>
        <span data-testid="ws-state">{`${props.status}|${props.search}`}</span>
        <button type="button" onClick={() => props.onStatusChange("matched")}>Filtrar conciliados</button>
        <button type="button" onClick={() => props.onSearchChange("renta")}>Buscar renta</button>
      </div>
    );
  },
}));

import BankReconciliationPage from "../pages/BankReconciliationPage";

beforeEach(() => {
  mocks.useBankStatementLines.mockClear();
  mocks.workspaceProps = null;
});
afterEach(cleanup);

describe("BankReconciliationPage URL search state", () => {
  it("lee cuenta, estatus, búsqueda y página desde la URL", async () => {
    render(
      <TestRouter initialEntries={["/?account=acc-2&status=matched&search=cfdi&page=2"]}>
        <BankReconciliationPage />
      </TestRouter>,
    );

    expect(await screen.findByTestId("ws-state")).toHaveTextContent("matched|cfdi");
    expect(mocks.useBankStatementLines).toHaveBeenCalledWith("acc-2", {
      status: "matched",
      search: "cfdi",
      page: 2,
      pageSize: 50,
    });
  });

  it("actualiza los filtros en URL y reinicia la página a 1", async () => {
    render(
      <TestRouter initialEntries={["/?page=3"]}>
        <BankReconciliationPage />
      </TestRouter>,
    );

    await waitFor(() =>
      expect(mocks.useBankStatementLines).toHaveBeenLastCalledWith("acc-1", expect.objectContaining({ page: 3 })),
    );

    fireEvent.click(screen.getByRole("button", { name: "Filtrar conciliados" }));
    await waitFor(() =>
      expect(mocks.useBankStatementLines).toHaveBeenLastCalledWith(
        "acc-1",
        expect.objectContaining({ status: "matched", page: 1 }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Buscar renta" }));
    await waitFor(() => expect(screen.getByTestId("ws-state")).toHaveTextContent("matched|renta"));
  });
});
