import { basename } from "node:path";
import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

// Playwright can pass with an empty project when another project has tests.
// Count successful cases once, even if retries are enabled in CI.
export default class RequiredSmokeReporter implements Reporter {
  private readonly passed = new Map<string, Set<string>>();

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status !== "passed") return;
    const key = `${test.parent.project()?.name}/${basename(test.location.file)}`;
    const ids = this.passed.get(key) ?? new Set<string>();
    ids.add(test.id);
    this.passed.set(key, ids);
  }

  async onEnd(result: FullResult) {
    if (result.status !== "passed") return;
    const minimum = {
      "chromium/app-boot.spec.ts": 2,
      "chromium/password-recovery.spec.ts": 4,
      "desktop/pdf-download.spec.ts": 2,
    };
    const missing = Object.entries(minimum).filter(([key, count]) => (this.passed.get(key)?.size ?? 0) < count);
    if (missing.length) {
      console.error("Missing required browser checks:", missing.map(([key]) => key).join(", "));
      return { status: "failed" as const };
    }
  }
}
