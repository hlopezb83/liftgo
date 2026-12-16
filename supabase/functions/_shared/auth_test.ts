// Tests unitarios para los helpers de auth compartidos.
// Nota: requireRole hace network calls a Supabase, así que sólo
// cubrimos las ramas de guard estático (sin Authorization header) que no
// requieren mockear el SDK. La rama con token válido se cubre indirectamente
// via los tests smoke de cada edge function que usa el helper.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { requireRole, requireServiceOrRole } from "./auth.ts";

function makeReq(headers: Record<string, string> = {}) {
  return new Request("http://localhost/test", { method: "POST", headers });
}

Deno.test("requireRole: sin Authorization → 401", async () => {
  const res = await requireRole(makeReq(), ["admin"]);
  assertEquals(res.ok, false);
  if (!res.ok) assertEquals(res.response.status, 401);
});

Deno.test("requireRole: Authorization sin 'Bearer ' → 401", async () => {
  const res = await requireRole(
    makeReq({ Authorization: "Basic abc" }),
    ["admin"],
  );
  assertEquals(res.ok, false);
  if (!res.ok) assertEquals(res.response.status, 401);
});

Deno.test("requireServiceOrRole: sin Authorization → 401", async () => {
  const res = await requireServiceOrRole(makeReq(), ["admin"]);
  assertEquals(res.ok, false);
  if (!res.ok) assertEquals(res.response.status, 401);
});

Deno.test("requireServiceOrRole: Authorization sin 'Bearer ' → 401", async () => {
  const res = await requireServiceOrRole(
    makeReq({ Authorization: "Basic abc" }),
    [
      "admin",
    ],
  );
  assertEquals(res.ok, false);
  if (!res.ok) assertEquals(res.response.status, 401);
});
