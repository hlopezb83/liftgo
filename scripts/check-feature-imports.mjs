import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const SOURCE = /\.[cm]?[jt]sx?$/;
const TEST_DIR = /(?:^|\/)(?:__tests__|__fixtures__|test)\//;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const GENERATED = new Set([
  'src/integrations/supabase/types.ts',
  'src/routeTree.gen.ts',
]);

// These checks cover static module specifiers, not computed runtime strings.
export function moduleReferences(source, filename = 'module.tsx') {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true);
  const references = [];
  function visit(node) {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier;
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) specifier = node.moduleReference.expression;
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal;
    else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) specifier = node.arguments[0];
    if (specifier && (ts.isStringLiteral(specifier) || ts.isNoSubstitutionTemplateLiteral(specifier))) {
      const { line } = file.getLineAndCharacterOfPosition(specifier.getStart(file));
      references.push({ specifier: specifier.text, line: line + 1 });
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return references;
}

function toRelative(root, filename) {
  return path.relative(root, filename).split(path.sep).join('/');
}

function isScannedSource(relative) {
  return relative.startsWith('src/') && !GENERATED.has(relative) && !TEST_DIR.test(relative) && !TEST_FILE.test(relative);
}

function resolveTarget(specifier, filename, root) {
  const target = specifier.startsWith('@/') ? path.resolve(root, 'src', specifier.slice(2))
    : specifier.startsWith('.') ? path.resolve(path.dirname(filename), specifier) : undefined;
  return target && toRelative(root, target).replace(/\.[cm]?[jt]sx?$/, '');
}

// G6 graph input: every literal reference (barrel or deep, value or type) from
// one feature's production source to another feature. Type-only edges count
// as well, so a cycle cannot hide behind `import type` until it turns runtime.
export function featureDependencyEdges(filename, source, root = process.cwd()) {
  const relative = toRelative(root, filename);
  if (!isScannedSource(relative)) return [];
  const from = /^src\/features\/([^/]+)\//.exec(relative)?.[1];
  if (!from) return [];
  const edges = [];
  for (const reference of moduleReferences(source, filename)) {
    const targetRelative = resolveTarget(reference.specifier, filename, root);
    const to = targetRelative && /^src\/features\/([^/]+)(?:\/|$)/.exec(targetRelative)?.[1];
    if (to && to !== from) edges.push({ from, to, file: relative, ...reference });
  }
  return edges;
}

// Tarjan's strongly connected components over the feature graph. Any component
// with more than one feature is a multi-feature import cycle (G6).
export function findFeatureCycles(edges) {
  const adjacency = new Map();
  for (const { from, to } of edges) {
    if (!adjacency.has(from)) adjacency.set(from, new Set());
    if (!adjacency.has(to)) adjacency.set(to, new Set());
    adjacency.get(from).add(to);
  }
  let nextIndex = 0;
  const index = new Map();
  const lowLink = new Map();
  const stack = [];
  const onStack = new Set();
  const components = [];

  // Iterative DFS keeps deep graphs safe from call-stack limits.
  for (const start of [...adjacency.keys()].sort()) {
    if (index.has(start)) continue;
    const frames = [{ node: start, neighbors: [...adjacency.get(start)].sort(), next: 0 }];
    index.set(start, nextIndex); lowLink.set(start, nextIndex); nextIndex += 1;
    stack.push(start); onStack.add(start);
    while (frames.length) {
      const frame = frames[frames.length - 1];
      if (frame.next < frame.neighbors.length) {
        const neighbor = frame.neighbors[frame.next++];
        if (!index.has(neighbor)) {
          index.set(neighbor, nextIndex); lowLink.set(neighbor, nextIndex); nextIndex += 1;
          stack.push(neighbor); onStack.add(neighbor);
          frames.push({ node: neighbor, neighbors: [...adjacency.get(neighbor)].sort(), next: 0 });
        } else if (onStack.has(neighbor)) {
          lowLink.set(frame.node, Math.min(lowLink.get(frame.node), index.get(neighbor)));
        }
        continue;
      }
      frames.pop();
      if (frames.length) {
        const parent = frames[frames.length - 1].node;
        lowLink.set(parent, Math.min(lowLink.get(parent), lowLink.get(frame.node)));
      }
      if (lowLink.get(frame.node) === index.get(frame.node)) {
        const component = [];
        let member;
        do {
          member = stack.pop();
          onStack.delete(member);
          component.push(member);
        } while (member !== frame.node);
        if (component.length > 1) components.push(component.sort());
      }
    }
  }
  return components.sort((a, b) => a[0].localeCompare(b[0]));
}

export function featureCycleViolations(edges) {
  return findFeatureCycles(edges).map((features) => {
    const members = new Set(features);
    const internal = edges.filter(({ from, to }) => members.has(from) && members.has(to));
    const pairs = new Map();
    for (const edge of internal) {
      const key = `${edge.from}->${edge.to}`;
      if (!pairs.has(key)) pairs.set(key, edge);
    }
    const first = [...pairs.values()][0];
    return {
      rule: 'G6',
      file: first.file,
      line: first.line,
      specifier: first.specifier,
      features,
      edges: [...pairs.values()].map(({ from, to, file, line, specifier }) => ({ from, to, file, line, specifier })),
    };
  });
}

export function checkFeatureSource(filename, source, root = process.cwd()) {
  const relative = toRelative(root, filename);
  if (!isScannedSource(relative)) return [];

  const sourceFeature = /^src\/features\/([^/]+)\//.exec(relative)?.[1];
  const inLowerSharedLayer =
    relative.startsWith('src/lib/') ||
    relative.startsWith('src/integrations/') ||
    relative.startsWith('src/components/') ||
    relative.startsWith('src/hooks/') ||
    relative.startsWith('src/types/');
  const inRouteTable = relative.startsWith('src/routes/') || relative.startsWith('src/app-routes/');
  const isUiSurface =
    /^src\/features\/[^/]+\/(?:pages|components)\//.test(relative) ||
    relative.startsWith('src/components/') ||
    relative.startsWith('src/contexts/') ||
    relative.startsWith('src/layouts/') ||
    inRouteTable;

  const violations = [];
  for (const reference of moduleReferences(source, filename)) {
    const specifier = reference.specifier;
    const targetRelative = resolveTarget(specifier, filename, root);
    if (!targetRelative) continue;
    const destination = /^src\/features\/([^/]+)(?:\/(.*))?$/.exec(targetRelative);

    if (destination) {
      const [, targetFeature, subpath] = destination;
      const isBarrel = !subpath || subpath === 'index';
      const isSameFeature = Boolean(sourceFeature && targetFeature === sourceFeature);
      const isRelativeSameFeature = isSameFeature && specifier.startsWith('.');
      const isRoutePageSplit = inRouteTable && Boolean(subpath && /^pages\/[^/]+$/.test(subpath));
      const isEarlyRecoveryBootstrap =
        relative === 'src/instrument-client.ts' && targetRelative === 'src/features/auth/lib/recoverySession';

      if (inLowerSharedLayer || (!isRelativeSameFeature && !isBarrel && !isRoutePageSplit && !isEarlyRecoveryBootstrap)) {
        violations.push({ rule: 'G5', file: relative, ...reference, target: targetRelative });
      }
    }

    if (isUiSurface && targetRelative === 'src/integrations/supabase/client') {
      violations.push({ rule: 'G4', file: relative, ...reference, target: targetRelative });
    }
  }
  return violations;
}

export function checkFeatureImports(root = process.cwd()) {
  const violations = [];
  const edges = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Unexpected symlink in sources: ${filename}`);
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === '__fixtures__') continue;
        walk(filename);
      } else if (SOURCE.test(entry.name)) {
        if (!isScannedSource(toRelative(root, filename))) continue;
        const source = fs.readFileSync(filename, 'utf8');
        violations.push(...checkFeatureSource(filename, source, root));
        edges.push(...featureDependencyEdges(filename, source, root));
      }
    }
  }
  walk(path.join(root, 'src'));
  violations.push(...featureCycleViolations(edges));
  return violations;
}

function formatViolation(finding) {
  if (finding.rule !== 'G6') return `${finding.rule} ${finding.file}:${finding.line}: ${finding.specifier}`;
  const edges = finding.edges.map(({ from, to, file, line, specifier }) => `  ${from} -> ${to} (${file}:${line}: ${specifier})`);
  return [`G6 feature import cycle: ${finding.features.join(', ')}`, ...edges].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const violations = checkFeatureImports();
  for (const finding of violations) console.error(formatViolation(finding));
  if (violations.length) {
    console.error(`FAIL — ${violations.length} module boundary violation(s). Use public feature barrels (and relative imports within a feature), keep src/lib, src/integrations, src/components, src/hooks and src/types independent of features, keep Supabase I/O outside UI, and keep the feature dependency graph acyclic (move shared contracts to the lower layer or the owning feature).`);
    process.exitCode = 1;
  } else console.log('OK — UI transport, full src/ feature boundaries, shared-layer independence and zero multi-feature cycles (AST, literal specifiers).');
}
