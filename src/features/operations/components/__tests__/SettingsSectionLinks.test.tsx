import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsSectionLinks } from "../SettingsSectionLinks";

it("moves focus and scrolls to the section without navigating the app", () => {
  const location = window.location.href;
  render(
    <>
      <SettingsSectionLinks
        label="Secciones de datos fiscales"
        sections={[{ id: "fiscal-settings", label: "Datos de la empresa" }]}
      />
      <h3 id="fiscal-settings" tabIndex={-1}>Información fiscal</h3>
    </>,
  );

  const heading = screen.getByRole("heading", { name: "Información fiscal" });
  const scrollIntoView = vi.fn();
  Object.defineProperty(heading, "scrollIntoView", { value: scrollIntoView });

  const link = screen.getByRole("link", { name: "Datos de la empresa" });
  expect(link).toHaveAttribute("href", "#fiscal-settings");
  fireEvent.click(link);

  expect(heading).toHaveFocus();
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  expect(window.location.href).toBe(location);
});