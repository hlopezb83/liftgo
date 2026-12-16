import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Form } from "@/components/ui/form";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { DateField } from "../DateField";

const schema = z.object({ date: z.date({ error: "Selecciona una fecha válida" }) });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-09-30T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());
function Field({ disabledDateMessage }: { disabledDateMessage?: (date: Date) => string | null }) {
  const form = useForm<z.infer<typeof schema>>({
    resolver: typedZodResolver(schema),
    defaultValues: { date: new Date(2026, 8, 30) },
  });
  return <Form {...form}><form onSubmit={form.handleSubmit(() => {})}>
    <DateField control={form.control} name="date" label="Fecha de inspección" required disabledMatcher={{ after: new Date(2026, 8, 30) }} disabledDateMessage={disabledDateMessage} />
    <button type="submit">Guardar</button>
  </form></Form>;
}

describe("DateField: error de fecha único", () => {
  it("prioriza el motivo del campo sin duplicar el error de schema", async () => {
    render(<Field />);
    const input = screen.getByRole("textbox", { name: "Fecha de inspección" });
    fireEvent.change(input, { target: { value: "01102026" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(input).toHaveAttribute("aria-invalid", "true"));
    expect(screen.getAllByText("Esta fecha no está permitida")).toHaveLength(1);
    expect(screen.queryByText("Selecciona una fecha válida")).not.toBeInTheDocument();
    expect(screen.queryByText(/Invalid input/)).not.toBeInTheDocument();
  });

  it("muestra el motivo de negocio al teclear una fecha bloqueada", async () => {
    render(<Field disabledDateMessage={() => "La entrega debe caer dentro del periodo de la reserva"} />);
    const input = screen.getByRole("textbox", { name: "Fecha de inspección" });
    fireEvent.change(input, { target: { value: "01102026" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(input).toHaveAccessibleDescription(/La entrega debe caer dentro del periodo de la reserva/));
    expect(screen.queryByText("Esta fecha no está permitida")).not.toBeInTheDocument();
  });

  it("explica en español una fecha vacía y la vincula al campo", async () => {
    render(<Field />);
    const input = screen.getByRole("textbox", { name: "Fecha de inspección" });
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    const error = await screen.findByText("Selecciona una fecha válida");
    expect(input).toHaveAttribute("aria-describedby", expect.stringContaining(error.id));
    expect(screen.getAllByText("Selecciona una fecha válida")).toHaveLength(1);
  });

  it("resuelve la captura rechazada al seleccionar un día válido en el calendario", async () => {
    render(<Field />);
    const input = screen.getByRole("textbox", { name: "Fecha de inspección" });
    fireEvent.change(input, { target: { value: "01102026" } });
    expect(screen.getByText("Esta fecha no está permitida")).toBeInTheDocument();
    expect(input).toHaveValue("01/10/2026");
    fireEvent.click(screen.getByRole("button", { name: "Abrir calendario de Fecha de inspección" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Aplicar" })).toBeDisabled();
    fireEvent.click(await within(dialog).findByRole("button", { name: /30 de septiembre/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Fecha de inspección" })).toHaveValue("30/09/2026"));
    expect(screen.queryByText("Esta fecha no está permitida")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Fecha de inspección" })).not.toHaveAttribute("aria-invalid", "true");
  });
});
