import { z } from "zod";

export const bookingFormSchema = z
  .object({
    forklift_id: z.string().min(1, "Montacargas es requerido"),
    date_range: z.object({
      from: z.date().optional(),
      to: z.date().optional(),
    }).refine((r) => !!r.from, { message: "Fecha de inicio es requerida", path: ["from"] })
      .refine((r) => !!r.to, { message: "Fecha de fin es requerida", path: ["to"] }),
    customer_id: z.string().default(""),
    customer_name: z.string().default(""),
    customer_contact: z.string().default(""),
    recurring_billing: z.boolean().default(false),
  })
  .refine((d) => {
    // N-04b: refine único por día calendario (permite rentas del mismo día =
    // 1 día de cobro). Antes había un segundo refine inalcanzable (éste
    // dispara primero) con copy "renta mínima 1 día" que confundía.
    if (!d.date_range.from || !d.date_range.to) return true;
    const from = new Date(d.date_range.from); from.setHours(0, 0, 0, 0);
    const to = new Date(d.date_range.to); to.setHours(0, 0, 0, 0);
    return to.getTime() >= from.getTime();
  }, {
    message: "La fecha de fin debe ser igual o posterior a la de inicio",
    path: ["date_range", "to"],
  });

export type BookingFormInput = z.input<typeof bookingFormSchema>;
export type BookingFormData = z.infer<typeof bookingFormSchema>;
