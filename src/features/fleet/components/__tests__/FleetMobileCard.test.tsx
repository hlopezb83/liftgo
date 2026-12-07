import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TestRouter } from "@/test/router";
import type { Forklift } from "../../hooks/forklifts/useForklifts";
import { FleetMobileCard } from "../FleetRowAndCard";

const forklift = { id: "f-1", name: "MTY-LG-2602", model: "FD50", status: "available", serial_number: "LG-AUD-260926-02", fuel_type: "diesel" } as Forklift;

describe("FleetMobileCard", () => {
  it("incluye la ubicación registrada sin perder la identidad y el estado", async () => {
    render(
      <TestRouter>
        <FleetMobileCard forklift={forklift} hasActivePolicy={false} location="Av. Industria 428 · Andén 3" to="/fleet/f-1" />
      </TestRouter>,
    );
    expect(await screen.findByText("Av. Industria 428 · Andén 3")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/fleet/f-1");
    expect(link).toHaveAccessibleName(/Ubicación registrada.*Av. Industria/);
    expect(screen.getByText("MTY-LG-2602")).toBeInTheDocument();
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("no presume una ubicación cuando no hay dato", async () => {
    render(
      <TestRouter>
        <FleetMobileCard forklift={forklift} hasActivePolicy={false} to="/fleet/f-1" />
      </TestRouter>,
    );
    await screen.findByText("MTY-LG-2602");
    expect(screen.queryByText("Ubicación registrada")).not.toBeInTheDocument();
  });
});
