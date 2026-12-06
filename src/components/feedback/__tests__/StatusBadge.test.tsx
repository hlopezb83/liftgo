import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "../StatusBadge";

describe("StatusBadge", () => {
  it("renderiza etiqueta conocida desde STATUS_LABELS", () => {
    render(<StatusBadge status="pending" />);
    expect(screen.getByText("Pendiente")).toBeTruthy();
  });

  it("formatea estados desconocidos en snake_case", () => {
    render(<StatusBadge status="custom_state" />);
    expect(screen.getByText("Custom State")).toBeTruthy();
  });

  it("prioriza labelOverride sobre status", () => {
    render(<StatusBadge status="pending" label="En revisión" />);
    expect(screen.getByText("En revisión")).toBeTruthy();
  });

  it("no lanza error cuando status es null, undefined o vacío", () => {
    const { rerender } = render(<StatusBadge status={undefined} />);
    expect(screen.getByText("—")).toBeTruthy();

    rerender(<StatusBadge status={null} />);
    expect(screen.getByText("—")).toBeTruthy();

    rerender(<StatusBadge status="   " />);
    expect(screen.getByText("—")).toBeTruthy();
  });
});
