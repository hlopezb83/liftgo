// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";

const useReconciliationStatusMock = vi.fn((_params: unknown) => ({ data: undefined }));

vi.mock("../../hooks/useReconciliationStatus", () => ({
  useReconciliationStatus: (params: unknown) => useReconciliationStatusMock(params),
}));

import { ReconciliationBadge } from "../ReconciliationBadge";

describe("ReconciliationBadge", () => {
  it("desactiva la consulta individual cuando skipQuery es true aunque status sea undefined", () => {
    useReconciliationStatusMock.mockClear();
    render(
      <TooltipProvider>
        <ReconciliationBadge paymentId="pay-1" status={undefined} skipQuery />
      </TooltipProvider>,
    );

    expect(useReconciliationStatusMock).toHaveBeenCalledWith({
      paymentId: "pay-1",
      supplierPaymentId: undefined,
      enabled: false,
    });
  });

  it("muestra el badge cuando recibe status del batch", () => {
    render(
      <TooltipProvider>
        <ReconciliationBadge
          paymentId="pay-1"
          skipQuery
          status={{
            matched_at: "2026-12-10T12:00:00Z",
            bank_account_name: "BBVA",
            bank_last4: "1234",
          }}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText(/Conciliado/i)).toBeInTheDocument();
  });
});
