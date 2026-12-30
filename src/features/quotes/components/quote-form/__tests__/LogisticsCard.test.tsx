import { fireEvent, render, screen } from "@testing-library/react";
import { useForm, useWatch } from "react-hook-form";
import { expect, it } from "vitest";
import { Form } from "@/components/ui/form";
import type { QuoteFormInput, QuoteFormValues } from "../../../lib/quoteFormSchema";
import { LogisticsCard } from "../LogisticsCard";

function Harness() {
  const form = useForm<QuoteFormInput, unknown, QuoteFormValues>({
    defaultValues: { includeLogistics: true, logisticsCost: 25.5, includeInsurance: true, insuranceCost: 17.25 },
  });
  const fields = useWatch({ control: form.control });
  const { dirtyFields } = form.formState;
  return (
    <Form {...form}>
      <LogisticsCard form={form} includeLogistics={!!fields.includeLogistics} includeInsurance={!!fields.includeInsurance} />
      <output>{JSON.stringify({ fields, dirtyFields })}</output>
    </Form>
  );
}

it.each([
  ["include-logistics", "Incluir Servicio de Logística", "Monto del Servicio", "logisticsCost", "insuranceCost", 17.25],
  ["include-insurance", "Incluir Seguro", "Monto del Seguro", "insuranceCost", "logisticsCost", 25.5],
] as const)("limpia solo el costo desactivado de %s", (id, label, amount, cost, other, retained) => {
  render(<Harness />);
  const checkbox = screen.getByRole("checkbox", { name: label });
  expect(checkbox).toHaveAttribute("id", id);
  fireEvent.click(checkbox);
  expect(screen.queryByLabelText(amount)).toBeNull();
  const state = () => JSON.parse(screen.getByRole("status").textContent!);
  expect(state()).toMatchObject({ fields: { [cost]: 0, [other]: retained }, dirtyFields: { [cost]: true } });
  fireEvent.click(checkbox);
  const input = screen.getByLabelText(amount);
  expect(input).toHaveValue(null);
  expect(input).toHaveAttribute("step", "0.01");
  fireEvent.change(input, { target: { value: "12.34" } });
  expect(state().fields[cost]).toBe(12.34);
});
