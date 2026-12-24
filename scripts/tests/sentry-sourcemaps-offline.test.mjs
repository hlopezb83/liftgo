import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { build } from 'vite';
import { configureSentryBuild } from '../sentry-build.ts';

test('the local map build preserves published chunk names, bytes and Debug IDs without uploads', async () => {
  // Never inherit credentials, DSNs or release settings from a developer shell.
  const sentryEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => /^SENTRY_/i.test(name)));
  for (const name of Object.keys(sentryEnv)) delete process.env[name];
  const nodeEnv = process.env.NODE_ENV;
  const root = await mkdtemp(path.join(os.tmpdir(), 'liftgo-sentry-offline-'));
  try {
    process.env.NODE_ENV = 'production';
    await writeFile(path.join(root, 'index.html'), '<script type="module" src="/entry.js"></script>');
    await writeFile(path.join(root, 'entry.js'), 'globalThis.__syntheticSentryQa = () => import("./lazy.js");\n');
    await writeFile(path.join(root, 'lazy.js'), 'export const text = "offline-demo";\n');

    async function buildFixture(outDir, env) {
      const sentry = configureSentryBuild(env, () => assert.fail('Offline builds must not manage a release'));
      await build({
        configFile: false,
        root,
        logLevel: 'warn',
        plugins: sentry.plugins,
        build: { outDir, sourcemap: sentry.sourcemap },
        environments: { client: { build: { sourcemap: sentry.browserSourcemap } } },
      });
      return path.join(root, outDir, 'assets');
    }

    const hosted = await buildFixture('hosted', {});
    const local = await buildFixture('local', { SENTRY_LOCAL_SOURCEMAPS: '1', SENTRY_AUTH_TOKEN: 'fixture-never-upload' });
    const hostedChunks = (await readdir(hosted)).sort();
    const localFiles = (await readdir(local)).sort();
    assert.equal(hostedChunks.length, 2, 'Expected an entry chunk and a lazy chunk');
    assert.ok(hostedChunks.every(name => name.endsWith('.js')), 'Hosted build must not contain maps');
    assert.deepEqual(localFiles, hostedChunks.flatMap(name => [name, `${name}.map`]).sort());
    for (const name of hostedChunks) {
      const js = await readFile(path.join(hosted, name), 'utf8');
      assert.equal(await readFile(path.join(local, name), 'utf8'), js);
      const map = JSON.parse(await readFile(path.join(local, `${name}.map`), 'utf8'));
      assert.match(map.debug_id, /^[0-9a-f-]{36}$/);
      assert.ok(js.includes(`sentry-dbid-${map.debug_id}`));
      assert.ok(js.includes(`//# debugId=${map.debug_id}`));
      assert.ok(map.sourcesContent.length > 0);
      assert.ok(!js.includes('sourceMappingURL='));
    }
  } finally {
    try {
      await rm(root, { recursive: true, force: true });
    } finally {
      if (nodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = nodeEnv;
      Object.assign(process.env, sentryEnv);
    }
  }
});

test('Sentry sourcemaps, environment separation, and Edge release contracts stay wired', async () => {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..');
  const viteConfig = await readFile(path.join(repoRoot, 'vite.config.ts'), 'utf8');
  assert.match(viteConfig, /sourcemap:\s*sentryBuild\.browserSourcemap/);
  assert.match(viteConfig, /\.\.\.sentryBuild\.plugins/);

  const clientSentry = await readFile(path.join(repoRoot, 'src/lib/observability/sentry.ts'), 'utf8');
  assert.match(clientSentry, /VITE_SENTRY_ENVIRONMENT/);
  assert.match(clientSentry, /\/api\/sentry-tunnel/);

  const serverSentry = await readFile(path.join(repoRoot, 'src/lib/observability/serverSentry.server.ts'), 'utf8');
  assert.match(serverSentry, /SENTRY_ENVIRONMENT/);

  const edgeSentry = await readFile(path.join(repoRoot, 'supabase/functions/_shared/edgeSentry.ts'), 'utf8');
  assert.match(edgeSentry, /SENTRY_ENVIRONMENT/);
  assert.match(edgeSentry, /SENTRY_RELEASE/);
  assert.doesNotMatch(edgeSentry, /liftgo-cloud@2026-10-03/);
});
