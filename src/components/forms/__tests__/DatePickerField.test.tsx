import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DatePickerField } from "../DatePickerField";

function Field({ initialDate = new Date(2026, 9, 28) }: { initialDate?: Date }) {
  const [date, setDate] = useState<Date | undefined>(initialDate);
  return <DatePickerField label="Nueva fecha de fin" date={date} onSelect={setDate} />;
}

function OptionalField() {
  const [date, setDate] = useState<Date | undefined>(new Date(2026, 9, 28));
  return <>
    <DatePickerField label="Fecha opcional" date={date} onSelect={setDate} />
    <output data-testid="optional-date">{date?.toDateString() ?? "sin fecha"}</output>
    <button onClick={() => setDate(new Date(2026, 9, 28))}>Restablecer</button>
  </>;
}

async function openCalendar() {
  fireEvent.click(screen.getByRole("button", { name: "Abrir calendario de Nueva fecha de fin" }));
  const dialog = await screen.findByRole("dialog");
  // El diálogo puede estar visible mientras Suspense todavía carga el calendario.
  await act(() => vi.dynamicImportSettled());
  return within(dialog);
}

describe("DatePickerField: mes de la fecha vigente", () => {
  it("abre el mes seleccionado, deja navegar y vuelve a la selección al reabrir", async () => {
    render(<Field />);
    const dialog = await openCalendar();
    expect(await dialog.findByRole("grid", { name: "octubre 2026" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Ir al mes siguiente" }));
    expect(await dialog.findByRole("grid", { name: "noviembre 2026" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    const reopened = await openCalendar();
    expect(await reopened.findByRole("grid", { name: "octubre 2026" })).toBeInTheDocument();
  });

  it("usa el mes de una fecha capturada por teclado al abrir", async () => {
    render(<Field />);
    fireEvent.change(screen.getByLabelText("Nueva fecha de fin"), { target: { value: "14022027" } });
    const dialog = await openCalendar();
    expect(await dialog.findByRole("grid", { name: "febrero 2027" })).toBeInTheDocument();
  });

  it("permite vaciar fechas opcionales y restablecerlas desde el formulario", () => {
    render(<OptionalField />);
    const input = screen.getByLabelText("Fecha opcional");
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("optional-date")).toHaveTextContent("sin fecha");
    expect(input).toHaveValue("");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
    fireEvent.click(screen.getByRole("button", { name: "Restablecer" }));
    expect(input).toHaveValue("28/10/2026");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
  });
});
