import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { getCorsHeaders } from "./cors.ts";

const PROJECT_ID = "e25ace4a-172e-4082-a037-00473dacf2f2";

function allowOrigin(origin: string): string {
  const req = new Request("https://example.com/fn", {
    headers: { origin },
  });
  return getCorsHeaders(req)["Access-Control-Allow-Origin"];
}

Deno.test("cors: permite orígenes oficiales y previews exactos del proyecto", () => {
  const prod = "https://liftgo.lovable.app";
  const preview = `https://id-preview--${PROJECT_ID}.lovable.app`;
  const branchPreview = `https://pr-42--${PROJECT_ID}.lovableproject.com`;
  assertEquals(allowOrigin(prod), prod);
  assertEquals(allowOrigin(preview), preview);
  assertEquals(allowOrigin(branchPreview), branchPreview);
});

Deno.test("cors: rechaza subdominios con sufijo o etiquetas extra alrededor de PROJECT_ID", () => {
  assertEquals(allowOrigin(`https://${PROJECT_ID}-evil.lovable.app`), "");
  assertEquals(allowOrigin(`https://${PROJECT_ID}.evil.lovable.app`), "");
  assertEquals(allowOrigin("https://evil.lovable.app"), "");
});
