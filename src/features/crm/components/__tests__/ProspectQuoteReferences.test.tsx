import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TestRouter } from "@/test/router";
import type { Prospect } from "../../lib/prospectTypes";
import { ProspectCardExpanded } from "../ProspectCardParts";
import { ProspectQuoteLink } from "../prospectDetail/ProspectInfoBlocks";

const navigateMock = vi.fn();
vi.mock("@/hooks/useNavigateTransition", () => ({ useNavigateTransition: () => navigateMock }));

afterEach(cleanup);
const prospect = { quoteId: "old-quote-id", companyName: "CRM company", dealValueLabel: "$100" } as Prospect;

describe("CRM relation labels independent of a retrieved quote number", () => {
  it("keeps a generic stored-reference label until hydration, without inventing a folio", () => {
    const { rerender } = render(<ProspectCardExpanded prospect={prospect} />);
    expect(screen.getByText("Cotización vinculada")).toBeInTheDocument();
    expect(screen.queryByText(/COT-/)).toBeNull();
    rerender(<ProspectCardExpanded prospect={prospect} quoteNumber="COT-1102" />);
    expect(screen.getByText("COT-1102")).toBeInTheDocument();
  });

  it("keeps the detail reference navigable through the ordinary authorized detail route", async () => {
    const onNavigate = vi.fn();
    render(<TestRouter><ProspectQuoteLink prospect={prospect} onNavigate={onNavigate} /></TestRouter>);
    const link = await screen.findByRole("link", { name: "Ver cotización vinculada" });
    expect(link).toHaveAttribute("href", "/quotes/old-quote-id");
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it("renders linked quote trigger as an accessible button with focus-visible ring and stopPropagation", () => {
    navigateMock.mockReset();
    const onParentClick = vi.fn();
    render(
      <div role="presentation" onClick={onParentClick}>
        <ProspectCardExpanded prospect={prospect} quoteNumber="COT-1102" />
      </div>,
    );
    const quoteBtn = screen.getByRole("button", { name: "COT-1102" });
    expect(quoteBtn).toHaveAttribute("type", "button");
    expect(quoteBtn.className).toContain("focus-visible:ring-2");
    fireEvent.click(quoteBtn);
    expect(onParentClick).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith("/quotes/old-quote-id");
  });
});
