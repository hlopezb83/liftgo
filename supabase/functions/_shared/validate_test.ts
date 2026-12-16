// Tests unitarios para validate.ts (Lote 9).
import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isNonEmptyString, isUUID } from "./validate.ts";

Deno.test("isUUID acepta v4 válido", () => {
  assert(isUUID("550e8400-e29b-41d4-a716-446655440000"));
});

Deno.test("isUUID rechaza no-strings y formatos inválidos", () => {
  assertEquals(isUUID(null), false);
  assertEquals(isUUID(123), false);
  assertEquals(isUUID("no-uuid"), false);
  assertEquals(isUUID("550e8400-e29b-41d4-a716-44665544000"), false); // 1 char menos
});

Deno.test("isNonEmptyString respeta whitespace y maxLen", () => {
  assert(isNonEmptyString("hola"));
  assertEquals(isNonEmptyString("   "), false);
  assertEquals(isNonEmptyString(""), false);
  assertEquals(isNonEmptyString(null), false);
  assertEquals(isNonEmptyString("a".repeat(501)), false);
  assert(isNonEmptyString("a".repeat(10), 10));
});
