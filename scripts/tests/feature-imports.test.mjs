import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { checkFeatureImports, checkFeatureSource, moduleReferences } from '../check-feature-imports.mjs';

const root = process.cwd();
const file = path.join(root, 'src/features/fleet/pages/Detail.tsx');
const check = (source, filename = file) => checkFeatureSource(filename, source, root);

for (const [name, source] of Object.entries({
  utils: 'import { value } from "@/features/availability/utils/fleetAvailability";',
  multiline: 'import {\n  value,\n} from\n"@/features/availability/internal/value";',
  reexport: 'export { value } from "@/features/availability/state/value";',
  exportAll: 'export * from "@/features/availability/models";',
  dynamic: 'const load = () => import("@/features/availability/utils/value");',
  template: 'const load = () => import(`@/features/availability/utils/value`);',
  relative: 'import { value } from "../../availability/utils/value";',
  traversal: 'import { value } from "@/features/fleet/../availability/utils/value";',
  typeImport: 'type Value = import("../../availability/types/value").Value;',
  require: 'const value = require("@/features/availability/utils/value");',
  importEquals: 'import value = require("@/features/availability/utils/value");',
  sameFeatureDeepAlias: 'import { value } from "@/features/fleet/utils/value";',
  sameFeatureDynamicAlias: 'const load = () => import("@/features/fleet/lib/pdf/build");',
  sameFeatureTraversalAlias: 'import { value } from "@/features/availability/../fleet/utils/value";',
})) test(`rejects cross-feature or deep-alias ${name}`, () => assert.equal(check(source).filter(v => v.rule === 'G5').length, 1));

for (const specifier of ['@/features/availability', '@/features/availability/index', '@/features/availability/index.ts', '../../availability', '../../availability/index.js', '../utils/value', './nested']) {
  test(`allows public barrel or relative same-feature ${specifier}`, () => assert.deepEqual(check(`import { value } from "${specifier}";`), []));
}
test('does not treat comments or ordinary strings as imports', () => {
  assert.deepEqual(moduleReferences('// import x from "@/features/other/lib/x";\nconst example = "import x from other";'), []);
});
test('reports correct multiline source location', () => {
  assert.equal(check('import {\n value\n} from "../../availability/utils/value";')[0].line, 3);
});
for (const filename of ['src/features/fleet/__tests__/fixture.ts', 'src/features/fleet/pages/Detail.test.tsx', 'src/features/fleet/pages/Detail.spec.tsx']) {
  test(`explicit test-source exception ${filename}`, () => assert.deepEqual(check('import { value } from "@/features/availability/utils/value";', path.join(root, filename)), []));
}
for (const source of ['import { supabase } from "@/integrations/supabase/client";', 'const load = () => import("../../../integrations/supabase/client");', 'export * from "@/integrations/supabase/client";']) {
  test(`rejects Supabase UI boundary ${source}`, () => {
    const filename = path.join(root, 'src/features/fleet/pages/Detail.tsx');
    assert.equal(check(source, filename).filter(v => v.rule === 'G4').length, 1);
  });
}
test('auth page, contexts, layouts and routes enforce Supabase UI boundary', () => {
  const source = 'import { supabase } from "@/integrations/supabase/client";';
  assert.equal(check(source, path.join(root, 'src/features/auth/pages/AuthPage.tsx'))[0].rule, 'G4');
  assert.equal(check(source, path.join(root, 'src/features/auth/pages/Other.tsx'))[0].rule, 'G4');
  assert.equal(check(source, path.join(root, 'src/contexts/AuthContext.tsx'))[0].rule, 'G4');
  assert.equal(check(source, path.join(root, 'src/layouts/MainLayout.tsx'))[0].rule, 'G4');
  assert.equal(check(source, path.join(root, 'src/routes/_main/quotes.index.tsx'))[0].rule, 'G4');
  assert.equal(check(source, path.join(root, 'src/components/layout/TableContent.tsx'))[0].rule, 'G4');
  assert.deepEqual(check(source, path.join(root, 'src/features/fleet/hooks/useFleet.ts')), []);
  assert.deepEqual(check(source, path.join(root, 'src/lib/auth/authSessionService.ts')), []);
});
test('shared lower layers (lib, integrations, components, hooks, types) never depend on feature modules', () => {
  const pdf = path.join(root, 'src/lib/pdf/documents/ContractDocument.tsx');
  const libUtil = path.join(root, 'src/lib/format/dateFormats.ts');
  const supabaseClient = path.join(root, 'src/integrations/supabase/client.ts');
  const sharedComponent = path.join(root, 'src/components/layout/PageHeader.tsx');
  const sharedHook = path.join(root, 'src/hooks/useDocuments.ts');
  const sharedType = path.join(root, 'src/types/shared.ts');
  assert.equal(check('import { value } from "@/features/contracts";', pdf)[0].rule, 'G5');
  assert.equal(check('import { value } from "@/features/invoices";', libUtil)[0].rule, 'G5');
  assert.equal(check('import { init } from "@/features/auth/lib/recoverySession";', supabaseClient)[0].rule, 'G5');
  assert.equal(check('import { value } from "@/features/users";', sharedComponent)[0].rule, 'G5');
  assert.equal(check('import { value } from "@/features/users";', sharedHook)[0].rule, 'G5');
  assert.equal(check('import type { Value } from "@/features/quotes";', sharedType)[0].rule, 'G5');
  assert.deepEqual(check('import type { ContractData } from "../contract/data";', pdf), []);
});
test('layouts and contexts use public feature barrels while routes allow page code-splitting', () => {
  assert.equal(check('import { X } from "@/features/system/components/GlobalSearch";', path.join(root, 'src/layouts/MainLayout.tsx'))[0].rule, 'G5');
  assert.deepEqual(check('import { GlobalSearch } from "@/features/system";', path.join(root, 'src/layouts/MainLayout.tsx')), []);
  assert.equal(check('import { start } from "@/features/auth/lib/recoveryCapture";', path.join(root, 'src/contexts/AuthContext.tsx'))[0].rule, 'G5');
  assert.deepEqual(check('import { startRecoveryCapture } from "@/features/auth";', path.join(root, 'src/contexts/AuthContext.tsx')), []);
  assert.deepEqual(check('const Page = lazy(() => import("@/features/quotes/pages/QuotesPage"));', path.join(root, 'src/routes/_main/quotes.index.tsx')), []);
});
test('repository feature graph respects G4/G5', () => assert.deepEqual(checkFeatureImports(root), []));
