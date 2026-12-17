// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../hooks/useMaintenanceKanban", () => ({
  useMaintenanceKanban: () => ({
    onDragEnd: vi.fn(),
    pendingCloseId: null,
    clearPendingClose: vi.fn(),
  }),
}));

vi.mock("../../hooks/useMaintenanceLogs", () => ({
  useUpdateMaintenanceLog: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("../CloseWorkOrderDialog", () => ({
  CloseWorkOrderDialog: () => null,
}));

vi.mock("../kanban/KanbanMaintenanceDetailSheet", () => ({
  KanbanMaintenanceDetailSheet: () => null,
}));

import { MaintenanceKanban } from "../MaintenanceKanban";
import { MaintenanceStatusBadge } from "../MaintenanceStatusBadge";

describe("Maintenance scheduled status", () => {
  it("muestra 'Programado' en MaintenanceStatusBadge", () => {
    render(<MaintenanceStatusBadge status="scheduled" />);
    expect(screen.getByText("Programado")).toBeInTheDocument();
  });

  it("incluye órdenes con work_status 'scheduled' en el Kanban", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MaintenanceKanban
          canWrite
          logs={[
            {
              id: "log-sched-1",
              forklift_id: "fl-1",
              forklift_name: "MTY-LG-99",
              service_type: "preventivo",
              performed_at: "2026-12-20",
              work_status: "scheduled",
              deleted_at: null,
              cost: 0,
            } as never,
          ]}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText("MTY-LG-99")).toBeInTheDocument();
  });
});
