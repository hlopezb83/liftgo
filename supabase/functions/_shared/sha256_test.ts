import { assertEquals } from "@std/assert";
import { sha256, sha256Bytes } from "./sha256.ts";

Deno.test("sha256: vector estándar UTF-8", async () => {
  assertEquals(
    await sha256("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});

Deno.test("sha256Bytes: respeta subarreglos con byteOffset no cero", async () => {
  const backing = new TextEncoder().encode("xxabcxx");
  const view = backing.subarray(2, 5);
  assertEquals(await sha256Bytes(view), await sha256("abc"));
});
