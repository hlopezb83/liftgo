import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LIST_FETCH_LIMIT } from "@/lib/supabase/constants";
import { createQueryWrapper } from "@/test/helpers/queryClient";
import { bankImportKeys, bankLineKeys } from "../../lib/queryKeys";

const mockFrom = vi.fn();
const mockNotifySuccess = vi.fn();
const mockNotifyError = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

vi.mock("@/lib/ui/appFeedback", () => ({
  notifySuccess: (...args: unknown[]) => mockNotifySuccess(...args),
  notifyError: (...args: unknown[]) => mockNotifyError(...args),
}));

import { useBankStatementImports, useDeleteBankImport } from "../useBankStatementImports";

function makeChain(result: { data?: unknown; error?: unknown }) {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const chain: Record<string, unknown> = {
    select: (...args: unknown[]) => {
      calls.push({ method: "select", args });
      return chain;
    },
    order: (...args: unknown[]) => {
      calls.push({ method: "order", args });
      return chain;
    },
    limit: (...args: unknown[]) => {
      calls.push({ method: "limit", args });
      return chain;
    },
    in: (...args: unknown[]) => {
      calls.push({ method: "in", args });
      return chain;
    },
    delete: (...args: unknown[]) => {
      calls.push({ method: "delete", args });
      return chain;
    },
    eq: (...args: unknown[]) => {
      calls.push({ method: "eq", args });
      return chain;
    },
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return { chain, calls };
}

describe("useBankStatementImports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns empty array and skips lines query when there are no imports", async () => {
    const importsChain = makeChain({ data: [], error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === "bank_statement_imports") return importsChain.chain;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useBankStatementImports(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
    expect(mockFrom).toHaveBeenCalledTimes(1);
    expect(mockFrom).toHaveBeenCalledWith("bank_statement_imports");
  });

  it("aggregates matched_count and total_count with R4-24 limit and account fallbacks", async () => {
    const importsChain = makeChain({
      data: [
        {
          id: "imp-1",
          bank_account_id: "acc-1",
          file_name: "bbva-oct.csv",
          period_start: "2026-10-01",
          period_end: "2026-10-31",
          lines_count: 3,
          imported_by: "user-1",
          created_at: "2026-11-01T10:00:00Z",
          bank_accounts: { name: "BBVA Operativa", last4: "4321" },
        },
        {
          id: "imp-2",
          bank_account_id: "acc-2",
          file_name: "santander-oct.csv",
          period_start: null,
          period_end: null,
          lines_count: 0,
          imported_by: null,
          created_at: "2026-10-15T10:00:00Z",
          bank_accounts: null,
        },
      ],
      error: null,
    });

    const linesChain = makeChain({
      data: [
        { import_id: "imp-1", status: "matched" },
        { import_id: "imp-1", status: "unmatched" },
        { import_id: "imp-1", status: "matched" },
      ],
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "bank_statement_imports") return importsChain.chain;
      if (table === "bank_statement_lines") return linesChain.chain;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useBankStatementImports(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(linesChain.calls).toContainEqual({
      method: "in",
      args: ["import_id", ["imp-1", "imp-2"]],
    });
    expect(linesChain.calls).toContainEqual({
      method: "limit",
      args: [LIST_FETCH_LIMIT * LIST_FETCH_LIMIT],
    });

    expect(result.current.data).toEqual([
      {
        id: "imp-1",
        bank_account_id: "acc-1",
        file_name: "bbva-oct.csv",
        period_start: "2026-10-01",
        period_end: "2026-10-31",
        lines_count: 3,
        imported_by: "user-1",
        created_at: "2026-11-01T10:00:00Z",
        bank_account_name: "BBVA Operativa",
        bank_account_last4: "4321",
        matched_count: 2,
        total_count: 3,
      },
      {
        id: "imp-2",
        bank_account_id: "acc-2",
        file_name: "santander-oct.csv",
        period_start: null,
        period_end: null,
        lines_count: 0,
        imported_by: null,
        created_at: "2026-10-15T10:00:00Z",
        bank_account_name: "—",
        bank_account_last4: null,
        matched_count: 0,
        total_count: 0,
      },
    ]);
  });

  it("surfaces error when imports or lines query fails", async () => {
    const importsChain = makeChain({
      data: [{ id: "imp-1" }],
      error: null,
    });
    const linesChain = makeChain({
      data: null,
      error: new Error("lines query failed"),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "bank_statement_imports") return importsChain.chain;
      if (table === "bank_statement_lines") return linesChain.chain;
      throw new Error(`Unexpected table: ${table}`);
    });

    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useBankStatementImports(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe("lines query failed");
  });
});

describe("useDeleteBankImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes import by id and invalidates bank import and line keys", async () => {
    const deleteChain = makeChain({ data: null, error: null });
    mockFrom.mockReturnValue(deleteChain.chain);

    const { Wrapper, queryClient } = createQueryWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useDeleteBankImport(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync("imp-42");
    });

    expect(mockFrom).toHaveBeenCalledWith("bank_statement_imports");
    expect(deleteChain.calls).toContainEqual({ method: "delete", args: [] });
    expect(deleteChain.calls).toContainEqual({ method: "eq", args: ["id", "imp-42"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bankImportKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bankLineKeys.all });
    expect(mockNotifySuccess).toHaveBeenCalledWith("Importación eliminada");
  });
});
