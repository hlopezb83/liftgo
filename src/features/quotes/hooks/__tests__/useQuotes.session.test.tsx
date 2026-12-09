import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useQuotes } from "../useQuotes";

const db = vi.hoisted(() => ({
  organizationId: "org-1" as string | undefined,
  getSession: vi.fn(),
  from: vi.fn(),
  result: vi.fn(),
}));
vi.mock("@/features/auth/lib/recoveryCapture", () => ({ startRecoveryCapture: vi.fn() }));
vi.mock("@/contexts/OrganizationContext", () => ({
  useVerifiedOrganizationId: () => db.organizationId,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: db.getSession }, from: db.from,
} }));

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useQuotes(), { wrapper: ({ children }: { children: ReactNode }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> });
}

beforeEach(() => {
  vi.clearAllMocks();
  db.organizationId = "org-1";
  const chain = { select: vi.fn(), or: vi.fn(), order: vi.fn(), limit: vi.fn(), returns: db.result };
  chain.select.mockReturnValue(chain); chain.or.mockReturnValue(chain);
  chain.order.mockReturnValue(chain); chain.limit.mockReturnValue(chain);
  db.from.mockReturnValue(chain);
  db.result.mockResolvedValue({ data: [{ id: "quote", quote_number: "COT-0009" }], error: null });
});

describe("cotizaciones requieren una organización verificada", () => {
  it("sin organización verificada no consulta como anónimo", () => {
    db.organizationId = undefined;
    const { result } = mount();
    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.data).toBeUndefined();
    expect(db.from).not.toHaveBeenCalled();
    expect(db.getSession).not.toHaveBeenCalled();
  });

  it("con organización verificada conserva el listado sin consultar getSession", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ id: "quote", quote_number: "COT-0009" }]);
    expect(db.from).toHaveBeenCalledWith("quotes");
    expect(db.getSession).not.toHaveBeenCalled();
  });
});
