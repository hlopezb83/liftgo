import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedbackReport } from "../../hooks/useFeedbackReports";

const state = vi.hoisted(() => ({
  canManage: false,
  role: "admin" as string,
  classifyMutate: vi.fn(),
  classifyPending: false,
  statusApply: vi.fn(),
}));

vi.mock("@/features/users", () => ({
  useHasModuleAccess: (module: string, access: string) =>
    module === "Feedback" && access === "full" && state.canManage,
  useUserRole: () => ({ data: state.role }),
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div>{children}</div> : null),
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
}));

vi.mock("../../hooks/useClassifyFeedback", () => ({
  useClassifyFeedback: () => ({ mutate: state.classifyMutate, isPending: state.classifyPending }),
}));

vi.mock("../../hooks/useFeedbackReports", () => ({
  useFeedbackHistory: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("../../hooks/useFeedbackScreenshotUrl", () => ({
  useFeedbackScreenshotUrl: () => ({ data: null, isError: false, refetch: vi.fn() }),
}));

vi.mock("../../hooks/useFeedbackStatusUpdate", () => ({
  useFeedbackStatusUpdate: (report: FeedbackReport | null) => ({
    optimisticStatus: report?.status ?? "new",
    newStatus: "",
    setNewStatus: vi.fn(),
    comment: "",
    setComment: vi.fn(),
    apply: state.statusApply,
    pending: false,
  }),
}));

import { FeedbackDetailSheet } from "../FeedbackDetailSheet";

function makeReport(overrides: Partial<FeedbackReport> = {}): FeedbackReport {
  return {
    id: "fb-1",
    folio: "FB-0001",
    type: "bug",
    module: "Sin clasificar",
    severity: null,
    status: "new",
    title: "Error en cotización",
    description: "No guarda la fecha",
    reporter_name: "Ana",
    reporter_type: "user",
    points_awarded: 10,
    screenshot_url: null,
    context_json: {},
    created_at: "2026-04-01T12:00:00Z",
    ...overrides,
  } as FeedbackReport;
}

describe("FeedbackDetailSheet — gateo de escritura por Feedback full", () => {
  beforeEach(() => {
    state.canManage = false;
    state.role = "admin";
    state.classifyMutate.mockReset();
    state.classifyPending = false;
    state.statusApply.mockReset();
  });

  it("FEED-02: oculta controles de escritura para roles no admin aunque tengan Feedback full", () => {
    state.canManage = true;
    state.role = "operador";
    render(<FeedbackDetailSheet report={makeReport()} onClose={vi.fn()} />);
    expect(state.classifyMutate).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Aplicar/i })).not.toBeInTheDocument();
  });

  it("oculta cambio de estado, reclasificación y autoclasificación sin acceso full", () => {
    const report = makeReport({
      context_json: {
        ai_classification: {
          severity: "high",
          module: "Cotizaciones",
          reasoning: "Falla en formulario",
          classified_at: "2026-04-01T12:01:00Z",
          model: "gpt",
        },
      },
    });
    render(<FeedbackDetailSheet report={report} onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Reclasificar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Aplicar/i })).not.toBeInTheDocument();
  });

  it("no dispara autoclasificación automática cuando falta acceso full", () => {
    render(<FeedbackDetailSheet report={makeReport()} onClose={vi.fn()} />);
    expect(state.classifyMutate).not.toHaveBeenCalled();
  });

  it("habilita autoclasificación, reclasificación y cambio de estado con acceso full", () => {
    state.canManage = true;
    const { rerender } = render(<FeedbackDetailSheet report={makeReport()} onClose={vi.fn()} />);
    expect(state.classifyMutate).toHaveBeenCalledWith({ reportId: "fb-1" });

    rerender(
      <FeedbackDetailSheet
        report={makeReport({
          id: "fb-2",
          module: "Cotizaciones",
          severity: "high",
          context_json: {
            ai_classification: {
              severity: "high",
              module: "Cotizaciones",
              reasoning: "Falla en formulario",
              classified_at: "2026-04-01T12:01:00Z",
              model: "gpt",
            },
          },
        })}
        onClose={vi.fn()}
      />,
    );

    const reclassifyBtn = screen.getByRole("button", { name: /Reclasificar/i });
    fireEvent.click(reclassifyBtn);
    expect(state.classifyMutate).toHaveBeenCalledWith({ reportId: "fb-2", force: true });
    expect(screen.getByRole("button", { name: /Aplicar/i })).toBeInTheDocument();
  });
});
