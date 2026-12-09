import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { history, mutate } = vi.hoisted(() => ({
  history: { data: false, isSuccess: true, isFetching: false, isError: false, refetch: vi.fn() },
  mutate: vi.fn(),
}));
vi.mock("../../hooks/useBankStatementLines", () => ({ useBankAccountHasLines: () => history }));
vi.mock("../../hooks/useBankAccounts", () => ({
  useUpsertBankAccount: () => ({ mutate, isPending: false }),
}));

import { BankAccountFormDialog } from "../BankAccountFormDialog";

const account = {
  id: "bank-1",
  name: "BBVA Operación",
  bank: "BBVA",
  last4: "0001",
  currency: "MXN",
  initial_balance: 1000,
  is_active: true,
  notes: "Nota original",
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("BankAccountFormDialog session stability", () => {
  it("preserves unsaved user edits when re-rendered with a new initial object reference while open", async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <BankAccountFormDialog open initial={account} onOpenChange={onOpenChange} />,
    );

    const nameInput = screen.getByRole("textbox", { name: /Nombre interno/i });
    const notesInput = screen.getByRole("textbox", { name: "Notas" });

    await act(async () => {
      fireEvent.change(nameInput, { target: { value: "Cuenta editada" } });
      fireEvent.change(notesInput, { target: { value: "Nota en progreso" } });
    });

    rerender(
      <BankAccountFormDialog
        open
        initial={{ ...account, name: "Nombre refetch", notes: "Nota refetch" }}
        onOpenChange={onOpenChange}
      />,
    );

    expect(screen.getByRole("textbox", { name: /Nombre interno/i })).toHaveValue("Cuenta editada");
    expect(screen.getByRole("textbox", { name: "Notas" })).toHaveValue("Nota en progreso");
  });

  it("resets when switching between new and existing accounts while open", async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <BankAccountFormDialog open initial={null} onOpenChange={onOpenChange} />,
    );

    await act(async () => {
      fireEvent.change(screen.getByRole("textbox", { name: /Nombre interno/i }), {
        target: { value: "Borrador nueva cuenta" },
      });
    });

    rerender(
      <BankAccountFormDialog open initial={undefined} onOpenChange={onOpenChange} />,
    );
    expect(screen.getByRole("textbox", { name: /Nombre interno/i })).toHaveValue("Borrador nueva cuenta");

    rerender(
      <BankAccountFormDialog open initial={account} onOpenChange={onOpenChange} />,
    );
    expect(screen.getByRole("textbox", { name: /Nombre interno/i })).toHaveValue("BBVA Operación");
  });
});
