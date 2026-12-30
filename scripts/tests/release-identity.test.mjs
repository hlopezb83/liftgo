import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  stat,
  symlink,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  validatedBuildIdentity,
  sourceIdentity,
  SOURCE_DIRECTORIES,
  SOURCE_FILES,
  assertReleaseIdentity,
} from "../release-identity.mjs";
import { generateVersion, prepareBuildIdentity } from "../gen-version.mjs";

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "liftgo-identity-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const directory of SOURCE_DIRECTORIES)
    await mkdir(path.join(root, directory), { recursive: true });
  for (const file of SOURCE_FILES)
    await writeFile(path.join(root, file), "source");
  return root;
}

test("parallel reads preserve the sequential v1 identity across batches", async (t) => {
  const root = await fixture(t);
  const paths = [...SOURCE_FILES];
  for (let i = 10; i >= 0; i--) {
    const file = `src/file-${i}.ts`;
    await writeFile(path.join(root, file), Buffer.alloc(i * 8192, i));
    paths.push(file);
  }
  const expected = createHash("sha256").update("liftgo-source-v1\n");
  for (const file of paths.sort()) {
    const bytes = await readFile(path.join(root, file));
    const digest = createHash("sha256").update(bytes).digest("hex");
    expected.update(`${file}\0${digest}\n`);
  }
  assert.equal(await sourceIdentity(root), expected.digest("hex"));
});

test("deterministic without .git; ignores timestamps, secrets and caches", async (t) => {
  const root = await fixture(t);
  const before = await sourceIdentity(root);
  await writeFile(
    path.join(root, "public/version.json"),
    '{"generatedAt":"later"}',
  );
  await writeFile(path.join(root, ".env"), "SECRET=never-read");
  await writeFile(path.join(root, "src/.env.local"), "SECRET=never-read");
  await writeFile(path.join(root, "public/private.pem"), "SECRET=never-read");
  await mkdir(path.join(root, "src/.aws"));
  await writeFile(path.join(root, "src/.aws/credentials"), "SECRET=never-read");
  await mkdir(path.join(root, "src/node_modules"));
  await writeFile(path.join(root, "src/node_modules/cache"), "ignored");
  assert.equal(await sourceIdentity(root), before);
});

test("Python bytecode does not change identity but Python source still does", async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, "scripts/check.py"), "print('source')\n");
  const before = await sourceIdentity(root);
  await mkdir(path.join(root, "scripts/tests/__pycache__"), { recursive: true });
  await writeFile(path.join(root, "scripts/tests/__pycache__/check.cpython-313.pyc"), "local cache");
  await writeFile(path.join(root, "scripts/check.pyc"), "legacy cache");
  await writeFile(path.join(root, "scripts/check.pyo"), "optimized cache");
  assert.equal(await sourceIdentity(root), before);
  await writeFile(path.join(root, "scripts/check.py"), "print('changed source')\n");
  assert.notEqual(await sourceIdentity(root), before);
});

for (const file of [
  "src/money.ts",
  "supabase/functions/handler.ts",
  "drizzle/migrations/0119.sql",
  "vite.config.ts",
  "public/changelog.json",
  "bun.lock",
]) {
  test(`identity changes for ${file}`, async (t) => {
    const root = await fixture(t);
    const before = await sourceIdentity(root);
    await writeFile(path.join(root, file), "changed");
    assert.notEqual(await sourceIdentity(root), before);
  });
}

test("symlinks and missing required roots fail closed", async (t) => {
  const root = await fixture(t);
  const target = path.join(root, "outside-source");
  const link = path.join(root, "src/linked");
  await mkdir(target);
  // Windows junctions exercise the same lstat guard without symlink privileges.
  await symlink(target, link, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(sourceIdentity(root), /symlink/);
  await rm(link);
  await rm(path.join(root, "bun.lock"));
  await assert.rejects(sourceIdentity(root), /ENOENT/);
});

const current = { version: "8.44.24", sourceSha256: "a".repeat(64) };
const old = { version: "8.44.23", sourceSha256: "b".repeat(64) };
test("approved exact bundle/manifest passes", () =>
  assertReleaseIdentity(current, current.sourceSha256, current));
test("coherent old release fails explicit approved baseline", () =>
  assert.throws(
    () => assertReleaseIdentity(old, old.sourceSha256, current),
    /approved/,
  ));
test("cached or mixed manifest and bundle fails", () =>
  assert.throws(
    () => assertReleaseIdentity(current, old.sourceSha256, current),
    /differ/,
  ));
test("missing manifest/bundle fails", () => {
  for (const manifest of [null, {}, { version: "8.44.24" }])
    assert.throws(() => assertReleaseIdentity(manifest, undefined));
  assert.throws(() => assertReleaseIdentity(current, undefined));
});
test("partial or invalid approved baseline fails", () => {
  for (const expected of [
    { version: current.version },
    { sourceSha256: current.sourceSha256 },
    { ...current, sourceSha256: "bad" },
  ]) {
    assert.throws(
      () => assertReleaseIdentity(current, current.sourceSha256, expected),
      /explicit/,
    );
  }
});
test("cron coherence alone is not approval of current main", () =>
  assertReleaseIdentity(old, old.sourceSha256));

test("build refuses stale manifest after a source edit, independent of prebuild hooks", async (t) => {
  const root = await fixture(t);
  await writeFile(
    path.join(root, "public/changelog.json"),
    JSON.stringify([{ version: "8.44.24" }]),
  );
  const manifest = {
    version: "8.44.24",
    sourceSha256: await sourceIdentity(root),
  };
  await writeFile(
    path.join(root, "public/version.json"),
    JSON.stringify(manifest),
  );
  assert.deepEqual(await validatedBuildIdentity(root), manifest);
  await writeFile(path.join(root, "src/money.ts"), "changed after prebuild");
  await assert.rejects(validatedBuildIdentity(root), /identities differ/);
});

for (const directory of ["reports", "dist", "test-results"]) {
  test(`legitimate nested ${directory} source participates in identity`, async (t) => {
    const root = await fixture(t);
    const file = path.join(root, "src/features", directory, "finance.ts");
    const before = await sourceIdentity(root);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, "first");
    const added = await sourceIdentity(root);
    assert.notEqual(added, before);
    await writeFile(file, "second");
    assert.notEqual(await sourceIdentity(root), added);
    await rm(file);
    assert.equal(await sourceIdentity(root), before);
    await mkdir(path.join(root, directory), { recursive: true });
    await writeFile(
      path.join(root, directory, "artifact.json"),
      "ignored artifact",
    );
    assert.equal(await sourceIdentity(root), before);
  });
}

test("reports edits invalidate a previously generated manifest", async (t) => {
  const root = await fixture(t);
  await writeFile(
    path.join(root, "public/changelog.json"),
    JSON.stringify([{ version: "8.44.31" }]),
  );
  const manifest = {
    version: "8.44.31",
    sourceSha256: await sourceIdentity(root),
  };
  await writeFile(
    path.join(root, "public/version.json"),
    JSON.stringify(manifest),
  );
  await mkdir(path.join(root, "src/features/reports"), { recursive: true });
  await writeFile(
    path.join(root, "src/features/reports/report.ts"),
    "new report",
  );
  await assert.rejects(validatedBuildIdentity(root), /identities differ/);
});

async function buildFixture(t) {
  const root = await fixture(t);
  await writeFile(
    path.join(root, "public/changelog.json"),
    JSON.stringify([{ version: "8.48.1", date: "2026-11-10", title: "Build" }]),
  );
  await mkdir(path.join(root, "public/changelog"));
  await writeFile(
    path.join(root, "public/changelog/v8.48.1.json"),
    JSON.stringify({ description: "Build", changes: [] }),
  );
  return root;
}

test("direct build regenerates stale metadata and validates the current source", async (t) => {
  const root = await buildFixture(t);
  await writeFile(path.join(root, "public/version.json"), JSON.stringify(old));
  const identity = await prepareBuildIdentity(root);
  assert.equal(identity.version, "8.48.1");
  assert.equal(identity.sourceSha256, await sourceIdentity(root));
  assert.deepEqual(
    JSON.parse(await readFile(path.join(root, "public/version.json"), "utf8")),
    identity,
  );
  await writeFile(path.join(root, "src/money.ts"), "new source");
  const next = await prepareBuildIdentity(root);
  assert.notEqual(next.sourceSha256, identity.sourceSha256);
  assert.equal(next.sourceSha256, await sourceIdentity(root));
});

test("direct build generates missing metadata without requiring a lifecycle hook", async (t) => {
  const root = await buildFixture(t);
  const identity = await prepareBuildIdentity(root);
  assert.equal(identity.sourceSha256, await sourceIdentity(root));
  assert.deepEqual(await validatedBuildIdentity(root), identity);
});

test("direct build fails closed for an invalid changelog or missing detail", async (t) => {
  const root = await buildFixture(t);
  await rm(path.join(root, "public/changelog/v8.48.1.json"));
  await assert.rejects(prepareBuildIdentity(root), /ENOENT/);
  await writeFile(path.join(root, "public/changelog.json"), "[]");
  await assert.rejects(prepareBuildIdentity(root), /changelog inválido/);
});

test("generateVersion is idempotent when inputs are unchanged and rewrites on source edit", async (t) => {
  const root = await buildFixture(t);
  const versionPath = path.join(root, "public/version.json");
  const recentPath = path.join(root, "public/changelog-recent.json");

  const first = await generateVersion(root);
  const firstVersionStat = await stat(versionPath);
  const firstRecentStat = await stat(recentPath);

  await new Promise((r) => setTimeout(r, 25));

  const second = await generateVersion(root);
  const secondVersionStat = await stat(versionPath);
  const secondRecentStat = await stat(recentPath);

  assert.equal(second.generatedAt, first.generatedAt);
  assert.equal(second.sourceSha256, first.sourceSha256);
  assert.equal(secondVersionStat.mtimeMs, firstVersionStat.mtimeMs);
  assert.equal(secondRecentStat.mtimeMs, firstRecentStat.mtimeMs);

  await writeFile(path.join(root, "src/money.ts"), "updated source");
  const third = await generateVersion(root);
  const written = JSON.parse(await readFile(versionPath, "utf8"));
  assert.notEqual(third.sourceSha256, first.sourceSha256);
  assert.equal(written.sourceSha256, third.sourceSha256);
  assert.equal(written.generatedAt, third.generatedAt);
});
