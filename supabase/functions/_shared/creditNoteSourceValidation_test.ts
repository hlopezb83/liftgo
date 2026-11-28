import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { validateCreditNoteSourceLines } from "./creditNoteSourceValidation.ts";

const line = { description: "Renta", quantity: 1, unit_price: 100, total: 100 };
const note = {
  subtotal: 100,
  tax_amount: 16,
  total: 116,
  line_items: [{ ...line, source_line_index: 0 }],
};

Deno.test("credit note line without source SAT key falls back to forklift rental 78121604", () => {
  const result = validateCreditNoteSourceLines(note, {
    tax_rate: 16,
    line_items: [line],
  });
  assertEquals(result.ok && result.lines[0]?.productKey, "78121604");
});

Deno.test("credit note keeps the source invoice SAT key when present", () => {
  const source = { ...line, clave_prod_serv: "81141601" };
  const result = validateCreditNoteSourceLines(note, {
    tax_rate: 16,
    line_items: [source],
  });
  assertEquals(result.ok && result.lines[0]?.productKey, "81141601");
});
