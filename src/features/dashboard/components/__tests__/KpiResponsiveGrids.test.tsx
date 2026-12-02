import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RevenueIcon } from "@/components/icons";
import { MrrKpiCluster } from "../MrrKpiCluster";
import { StatCards } from "../StatCards";

describe("KPI responsive grids (@container, 200% zoom / 375px)", () => {
  it("StatCards usa @container con 1 columna base y breakpoints de contenedor", () => {
    const cards = [
      { label: "Activas", value: 4, icon: RevenueIcon, color: "text-primary" },
      { label: "Total", value: "$10,000", icon: RevenueIcon, color: "text-success" },
    ];
    const { container, rerender } = render(<StatCards cards={cards} columns={4} />);

    const wrapper = container.firstElementChild as HTMLElement;
    const grid = wrapper.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("@container");
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.className).toContain("@min-[20rem]:grid-cols-2");
    expect(grid.className).toContain("@min-[60rem]:grid-cols-4");

    rerender(<StatCards cards={cards} columns={5} />);
    expect((wrapper.firstElementChild as HTMLElement).className).toContain("@min-[64rem]:grid-cols-5");
  });

  it("MrrKpiCluster usa @container con 1 columna base para evitar desborde a 375px", () => {
    const { container } = render(
      <MrrKpiCluster
        items={[{ id: "1" } as never]}
        totalMrr={125000}
        isLoading={false}
      />,
    );

    const wrapper = container.firstElementChild as HTMLElement;
    const grid = wrapper.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("@container");
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.className).toContain("@min-[28rem]:grid-cols-2");
    expect(grid.className).toContain("@min-[60rem]:grid-cols-4");
    expect(screen.getByText("MRR")).toBeInTheDocument();
  });
});
