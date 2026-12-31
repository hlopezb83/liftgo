import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { offlineImportMap, TSLIB_URL } from "../ci/deno-import-map.mjs";

const config = JSON.parse(fs.readFileSync("supabase/functions/deno.json", "utf8"));
const bytes = fs.readFileSync("scripts/ci/vendor/tslib-2.8.1.mjs");
const lock = JSON.parse(fs.readFileSync("supabase/functions/deno.lock", "utf8"));

test("Edge pins the Sentry runtime bundle without shipping its build tools", () => {
  const sdk = config.imports["@sentry/deno"];
  assert.match(sdk, /^https:\/\/esm\.sh\/@sentry\/deno@\d+\.\d+\.\d+\?target=denonext&bundle$/);
  const module = sdk.split("?")[0] + "/denonext/deno.bundle.mjs";
  for (const url of [sdk, module]) assert.match(lock.remote[url], /^[a-f0-9]{64}$/);
  assert.ok(!Object.keys(lock.npm).some(name => name.startsWith("@sentry/bundler-plugins@")));
});

test("native Edge and offline CI pin the same official tslib source", () => {
  const source = config.imports[TSLIB_URL];
  assert.equal(source, "https://raw.githubusercontent.com/microsoft/tslib/d72d6f70b36286bc3f94a3dda1e64dcb568b1370/tslib.es6.mjs");
  assert.equal(lock.remote[source], createHash("sha256").update(bytes).digest("hex"));
  assert.equal(lock.remote[TSLIB_URL], undefined);
});

test("offline import map preserves every SDK alias and replaces only the pinned tslib source", () => {
  const map = offlineImportMap(config, bytes);
  assert.deepEqual(map.imports, { ...config.imports, [TSLIB_URL]: map.imports[TSLIB_URL] });
  assert.equal(new URL(map.imports[TSLIB_URL]).protocol, "file:");
  assert.ok(map.imports[TSLIB_URL].endsWith("/vendor/tslib-2.8.1.mjs"));
  assert.deepEqual(offlineImportMap({ ...config, scopes: { local: { fixture: "file:///fixture.mjs" } } }, bytes).scopes,
    { local: { fixture: "file:///fixture.mjs" } });
});

test("a changed vendor file or remote override fails before an import map is written", () => {
  assert.throws(() => offlineImportMap(config, Buffer.concat([bytes, Buffer.from("\n")])), /reviewed upstream/);
  assert.throws(() => offlineImportMap(config, bytes, "https://outside.invalid/tslib.mjs"));
});
