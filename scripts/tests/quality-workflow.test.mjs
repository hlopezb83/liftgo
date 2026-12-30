import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';
const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8').replaceAll('\r\n', '\n');
const manual = fs.readFileSync('.github/workflows/validaciones-manuales.yml', 'utf8').replaceAll('\r\n', '\n');
function job(name) {
  const body = ci.split(`\n  ${name}:\n`)[1]?.split(/^  [\w-]+:/m)[0];
  assert.ok(body, `missing job ${name}`);
  return body;
}

test('quality checks start independently and keep their own validation steps', () => {
  for (const name of ['quality', 'postgres', 'deno']) {
    assert.doesNotMatch(job(name), /^    (needs|if):/m);
  }
  assert.match(job('quality'), /bun run test:dependencies/);
  assert.match(job('postgres'), /python3 -m unittest discover -s scripts\/tests/);
  assert.match(job('postgres'), /steps\.changes\.outputs\.migrations_files/);
  assert.match(job('postgres'), /node scripts\/tests\/quotes\/run-local-postgres\.mjs/);
  assert.match(job('deno'), /functions:\n\s+- supabase\/functions\/\*\*/);
  assert.match(job('deno'), /bash scripts\/deno-tests-offline\.sh/);
});

test('required CI fails closed for every parallel job', () => {
  const required = job('required');
  assert.match(required, /name: CI requerida\n/);
  assert.match(required, /if: \$\{\{ always\(\) \}\}/);
  const needs = required.match(/needs: \[([^\]]+)\]/)[1].split(', ');
  assert.deepEqual(needs.sort(), ['build-smoke', 'deno', 'postgres', 'quality', 'tests']);
  for (const name of needs) {
    const variable = name.toUpperCase().replaceAll('-', '_') + '_RESULT';
    assert.ok(required.includes(`${variable}: \${{ needs.${name}.result }}`), name);
    assert.ok(required.includes(`[ "$${variable}" != success ]`), name);
  }
  assert.match(required, /exit 1/);
});

test('overdue transport changes run the PostgreSQL contract before required CI passes', () => {
  const filters = job('postgres').split('            sql_contracts:\n')[1].split('            quote_paging:')[0];
  for (const path of ['scripts/tests/overdue-deliveries.postgres.mjs', 'src/features/deliveries/lib/overdueDeliveriesPageRpc.ts',
    'src/features/deliveries/hooks/useOverdueDeliveriesPage.ts', 'src/features/deliveries/pages/OverdueDeliveriesPage.tsx',
    'src/features/deliveries/pages/DeliveriesPage.tsx', 'src/features/dashboard/components/AlertsRow.tsx', '.github/workflows/ci.yml']) {
    assert.ok(filters.includes(`- ${path}`), path);
  }
  assert.match(ci, /node scripts\/tests\/dashboard-search.postgres.mjs\n\s+node scripts\/tests\/overdue-deliveries.postgres.mjs/);
});
test('automatic CI cannot silently skip unit tests or accept their failures', () => {
  const unit = job('tests');
  assert.match(unit, /node node_modules\/vitest\/vitest.mjs run --shard=/);
  assert.ok(unit.includes('NODE_COMPILE_CACHE: ${{ runner.temp }}/vitest-compile'));
  assert.doesNotMatch(manual, /NODE_COMPILE_CACHE/);
  assert.doesNotMatch(ci, /--changed|--passWithNoTests|continue-on-error: true|paths-ignore:/);
  assert.doesNotMatch(ci, /VITEST_SHARD_BLOB|--coverage/);
});
test('manual validations cannot run on a repository event or select databases by default', () => {
  const events = manual.split('\non:\n')[1].split('\npermissions:')[0];
  assert.match(events, /workflow_dispatch:/);
  assert.match(events, /schedule:/);
  assert.match(events, /default: browser/);
  assert.doesNotMatch(events, /pull_request:|push:|workflow_run:/);
});
test('CI uses no production secrets and keeps its real isolated Worker smoke', () => {
  assert.doesNotMatch(ci, /secrets\.(?!GITHUB_TOKEN)|pull_request_target|contents: write/);
  const smoke = job('build-smoke');
  assert.ok(smoke.includes('node node_modules/@playwright/test/cli.js install chromium'));
  assert.ok(smoke.includes('node --test scripts/tests/browser-test-*.test.mjs'));
  assert.ok(smoke.includes('node scripts/browser-test-server.mjs --build-only'));
  assert.ok(smoke.includes('playwright.smoke.config.ts'));
  assert.ok(smoke.includes('SMOKE_REUSE_BUILD: "1"'));
  assert.ok(smoke.includes('SMOKE_INCLUDE_INVOICE_PDF: "1"'));
  assert.ok(smoke.includes('./tests/smoke/requiredSmokeReporter.ts'));
  for (const source of [ci, manual]) {
    assert.doesNotMatch(source, /uses: \.\/\.github\/actions\//);
    for (const use of source.matchAll(/uses: (\S+)/g)) assert.match(use[1], /@[0-9a-f]{40}$/);
  }
});
test('build and browser isolation must both succeed before Playwright', () => {
  const smoke = job('build-smoke').split('SMOKE_INCLUDE_INVOICE_PDF:')[0];
  const step = smoke.match(/^        run: \|\n((?:          .*\n)+)/m)?.[1];
  assert.ok(step, 'missing parallel build step');
  const stub = `
    node() {
      case "$1" in
        scripts/browser-test-server.mjs) task=build ;;
        --test) task=isolation ;;
        node_modules/@playwright/test/cli.js) task=install ;;
        *) exit 99 ;;
      esac
      echo "$task"
      [ "$task" != "$FAIL" ]
    }
  `;
  for (const hit of ['true', '']) {
    for (const fail of ['', 'install', 'build', 'isolation']) {
      const result = spawnSync('sh', ['-ec', stub + step], {
        env: { ...process.env, CHROMIUM_CACHE_HIT: hit, FAIL: fail }, encoding: 'utf8',
      });
      assert.ifError(result.error);
      const needsInstall = hit !== 'true';
      assert.equal(result.stdout.includes('install'), needsInstall);
      assert.equal(result.stdout.includes('isolation'), !(needsInstall && fail === 'install'));
      assert.ok(result.stdout.includes('build'));
      assert.equal(result.status === 0, !fail || (!needsInstall && fail === 'install'), `cache=${hit} fail=${fail}`);
    }
  }
});

test('CI preserves main runs, enforces knip/changelog, uses resilient caches, and balances manual coverage', () => {
  assert.match(ci, /cancel-in-progress:\s*\$\{\{\s*github\.ref != 'refs\/heads\/main'\s*\}\}/);
  assert.match(ci, /--concurrency auto/);
  assert.match(ci, /bun run knip/);
  assert.match(ci, /bun run changelog:check/);
  assert.match(ci, /Caché de Deno/);
  assert.match(manual, /VITEST_CI_BALANCED:\s*"1"/);
  assert.doesNotMatch(manual, /Excluir archivos de entorno locales/);
  assert.doesNotMatch(manual, /apt-get install -y postgresql-16/);
  for (const source of [ci, manual]) {
    assert.doesNotMatch(source, /chromium-v2-\$\{\{\s*hashFiles\('bun\.lock'\)\s*\}\}/);
    const bunCaches = source.match(/path: ~\/\.bun\/install\/cache/g) ?? [];
    const bunRestores = source.match(/\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-bun-v2-\n/g) ?? [];
    assert.equal(bunRestores.length, bunCaches.length, 'every Bun package cache must declare restore-keys');
  }
});
