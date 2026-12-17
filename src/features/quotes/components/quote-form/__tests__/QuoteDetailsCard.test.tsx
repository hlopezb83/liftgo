// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { Form } from "@/components/ui/form";
import type { QuoteFormInput, QuoteFormValues } from "../../../lib/quoteFormSchema";
import { QuoteDetailsCard } from "../QuoteDetailsCard";

vi.mock("@/hooks/useEffectiveExchangeRate", () => ({
  useEffectiveExchangeRate: ({ enabled }: { enabled: boolean }) => ({
    rate: enabled ? 20.15 : null,
    rateDate: enabled ? "2026-12-17" : null,
  }),
  formatDofRateDate: (d: string | null) => (d ? "17 dic" : null),
}));

function Harness() {
  const form = useForm<QuoteFormInput, unknown, QuoteFormValues>({
    defaultValues: {
      customerId: "",
      quoteType: "rental",
      currency: "MXN",
      tipoCambio: 1,
      taxRate: "16",
      notes: "",
    },
  });

  return (
    <Form {...form}>
      <button type="button" onClick={() => form.setValue("currency", "USD")}>
        Cambiar a USD
      </button>
      <QuoteDetailsCard form={form} isRental={false} />
    </Form>
  );
}

describe("QuoteDetailsCard", () => {
  it("muestra el campo Tipo de Cambio al cambiar moneda de MXN a USD", async () => {
    render(<Harness />);
    expect(screen.queryByLabelText(/Tipo de Cambio/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cambiar a USD" }));

    expect(await screen.findByLabelText(/Tipo de Cambio \(MXN por USD\)/i)).toBeInTheDocument();
  });
});
