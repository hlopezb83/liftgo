// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/rbac", () => ({
  useUserRole: () => ({ data: "admin" }),
}));

vi.mock("../../hooks/useBillApprovalHistory", () => ({
  useSupplierBillApprovals: () => ({ data: [], isLoading: false }),
}));

vi.mock("../../hooks/useBillApprovalMutations", () => ({
  useRequestBillReapproval: () => ({ mutate: vi.fn(), isPending: false }),
  useApproveSupplierBill: () => ({ mutate: vi.fn(), isPending: false }),
  useRejectSupplierBill: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { BillApprovalSection } from "../BillApprovalSection";

function renderSection(billStatus: string, approvalStatus: "pending" | "rejected" = "pending") {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <BillApprovalSection
        billId="bill-1"
        billNumber="FP-001"
        billStatus={billStatus}
        approvalStatus={approvalStatus}
        approvalNotes={null}
        approvedAt={null}
      />
    </QueryClientProvider>,
  );
}

describe("BillApprovalSection", () => {
  it("muestra acciones cuando la factura está pendiente de pago", () => {
    renderSection("pending", "pending");
    expect(screen.getByRole("button", { name: /Aprobar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rechazar/i })).toBeInTheDocument();
  });

  it("oculta aprobar, rechazar y solicitar reaprobación si la factura está cancelada o pagada", () => {
    const { rerender } = renderSection("cancelled", "pending");
    expect(screen.queryByRole("button", { name: /Aprobar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rechazar/i })).not.toBeInTheDocument();

    const qc = new QueryClient();
    rerender(
      <QueryClientProvider client={qc}>
        <BillApprovalSection
          billId="bill-1"
          billNumber="FP-001"
          billStatus="paid"
          approvalStatus="rejected"
          approvalNotes={null}
          approvedAt={null}
        />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("button", { name: /Solicitar reaprobación/i })).not.toBeInTheDocument();
  });
});
