import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const functionsRoot = fileURLToPath(new URL("../../../supabase/functions/", import.meta.url));
const shared = join(functionsRoot, "_shared");

function isInside(directory: string, file: string) {
  const difference = relative(directory, file);
  return !isAbsolute(difference) && difference !== ".." && !difference.startsWith(".." + sep);
}

for (const name of ["facturapi-webhook", "reconcile-stamping-invoices"]) {
  test(name + " bundles using only its own sources and _shared", () => {
    const packageRoot = join(functionsRoot, name);
    const visited = new Set();
    const pending = [join(packageRoot, "index.ts")];

    while (pending.length) {
      const file = pending.pop();
      if (!file) break;
      if (visited.has(file)) continue;
      visited.add(file);
      const source = readFileSync(file, "utf8");
      const { importedFiles } = ts.preProcessFile(source, true, true);
      for (const { fileName } of importedFiles) {
        if (!fileName.startsWith(".")) continue;
        const dependency = resolve(dirname(file), fileName);
        assert.ok(
          isInside(packageRoot, dependency) || isInside(shared, dependency),
          relative(functionsRoot, file) + " imports " + fileName + " outside its deployment package",
        );
        pending.push(dependency);
      }
    }
  });
}
