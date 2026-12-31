# Inventario de Suites de Prueba

Este documento describe todas las suites de prueba del repositorio, dónde se ejecutan (CI automático, validación nocturna/manual o ejecución local opt-in) y sus requisitos de entorno.

## 1. CI Automático (`.github/workflows/ci.yml`)

Se ejecuta en cada `pull_request` hacia `main`, `push` a `main` y `workflow_dispatch`:

- **Calidad (`quality`)**:
  - Secretos (`gitleaks`), ESLint (`--max-warnings=0`, incluyendo `eslint.group-c-design.config.mjs`), TypeScript (`tsc --noEmit` app + `tsconfig.browser-tests.json`).
  - Arquitectura y dependencias: `scripts/arch-check.sh`, `bun run test:dependencies`, `bun run knip`, `bun run changelog:check`.
  - Contratos de calidad (`node --test`): `release-identity.test.mjs`, `eslint-guardrails.test.mjs`, `feature-imports.test.mjs`, `browser-typecheck.test.mjs`, `lint-migrations.test.mjs`, `quality-workflow.test.mjs`, `recurring-quote-charges.test.mjs`, `tests/offlineTeardown.test.mjs`, `tests/design-group-c/artifactGuard.test.mjs`, `deno-ci-import-map.test.mjs`.
  - Validación de workflows: `reviewdog/action-actionlint`.
- **Calidad · PostgreSQL (`postgres`)**:
  - En cada ejecución se usa PostgreSQL efímero para `python3 -m unittest discover -s scripts/tests -p 'test_*.py'`.
  - Lint de las migraciones modificadas con `scripts/lint-migrations.ts`.
  - Contratos SQL PG17 por rutas modificadas (`migrations` / `sql_contracts` / `quote_paging`): `bun run migrations:check`, `invoice-booking-reads.postgres.mjs`, `dashboard-search.postgres.mjs`, `overdue-deliveries.postgres.mjs`, `recurring-future-coverage.test.cjs`, `quotes/run-local-postgres.mjs`.
- **Calidad · Deno (`deno`)**:
  - El filtro `functions` o la ejecución manual activan `deno fmt --check`, `deno lint` y `scripts/deno-tests-offline.sh`.
- **Unitarias (`tests`, 8 shards)**:
  - `node node_modules/vitest/vitest.mjs run --shard="$SHARD/$SHARDS"` con `VITEST_CI_BALANCED=1` (sin cobertura).
- **Build y smoke (`build-smoke`)**:
  - `node scripts/browser-test-server.mjs --build-only` compila una vez mientras se prepara Chromium y se ejecuta `node --test scripts/tests/browser-test-*.test.mjs`. Un error en cualquiera de las dos tareas bloquea Playwright y falla el trabajo.
  - `SMOKE_INCLUDE_INVOICE_PDF=1` añade a `playwright.smoke.config.ts` el proyecto de escritorio para `pdf-download.spec.ts`. Los proyectos comparten el servidor local y mantienen contextos independientes.
  - `tests/smoke/requiredSmokeReporter.ts` exige que pasen al menos dos casos de arranque, cuatro de recuperación y dos de descarga. Solo el caso del token rechazado adelanta el reloj del navegador tras verificar el rechazo y la pantalla de validación.

Los cinco trabajos arrancan en paralelo y deben aprobarse para que pase `CI requerida`. Los pasos compartidos usan anclas YAML. `scripts/tests/quality-workflow.test.mjs` exige que cada `uses:` en ambos flujos apunte a un commit SHA de 40 caracteres y prohíbe `uses: ./.github/actions/`.

## 2. Validación Nocturna y Manual (`.github/workflows/validaciones-manuales.yml`)

Se ejecuta automáticamente todas las noches a las `08:00 UTC` (`02:00 AM` America/Monterrey, `cron: '0 8 * * *'`) y manualmente vía `workflow_dispatch` (`browser`, `coverage`, `rls`, `multiempresa`, `codeql`, `all`):

| Job | Suite / Cobertura | Entorno |
| :--- | :--- | :--- |
| `browser-a`, `browser-b` | 7 suites offline vía `scripts/run-browser-acceptance.py` (`playwright.mobile.config.ts`, `playwright.invoice-ui.config.ts`, `playwright.quotes-design.config.ts`, `playwright.inventory-design.config.ts`, `tests/bookings/playwright.config.ts`, `playwright.group-c-design.config.ts`, `playwright.group-c-component.config.ts`) + `playwright.historical-deliveries.config.ts` en `browser-b` | Build ficticio + Chromium |
| `coverage`, `coverage-merge` | 6 shards Vitest `--coverage` + verificación de procedencia (`vitest-blob-provenance.mjs`) | Node |
| `rls` | Replay Supabase + Drizzle (`ci-drizzle-replay.mjs`), `run_control0123_receipt.py`, `run_sql_suites.py` (`supabase/tests/rls/*.sql`, `supabase/tests/*.sql`), `fiscal/recurring-full-schema.mjs`, `fiscal/invoice-source-full-schema.mjs`, `platform_root_concurrency.py`, `test_nonrecurring_invoice_overlap.py`, `test_prepare_dispatcher_audit_release.py`, `test_global_role_permission_audit.py`, `test_historical_ledger_contract.py` | Supabase local efímero |
| `rls` (PG17 aislado) | `recurring-invoice-locking.test.cjs`, `quote-charge-legacy-reconciliation.test.cjs`, `fiscal/run-rep-postgres.mjs` (`repRecovery`, `invoiceCreditBalance`, `monetaryEquivalence`), `reports/income-statement-documents.cjs`, `reports/income-statement-calculations.cjs`, `contract-deposit/run-local-postgres.mjs`, `deliveries-page/run-local-postgres.mjs`, `operations/run-completed-recurring-lifecycle.cjs`, `operations/run-operational-corrections.mjs`, `obsolete-vat.postgres.mjs`, `sale-quote-guard-isolated.py`, `invoice-booking-reads.postgres.mjs`, `dashboard-search.postgres.mjs`, `overdue-deliveries.postgres.mjs`, `recurring-future-coverage.test.cjs`, `quotes/run-local-postgres.mjs` | PostgreSQL 17 efímero |
| `inventory` | `scripts/tests/inventory/run-local-postgres.mjs` | PostgreSQL 17 efímero |
| `multiempresa` | `playwright.quote-charge-review.config.ts` + `bun run test:multitenant-ab` (`playwright.multitenant.config.ts`, incluye 3 regresiones en `tests/e2e/`: `quote-edit-prefill.spec.ts`, `bank-reconciliation.spec.ts`, `roles-matrix.spec.ts`) | Supabase local efímero + Wrangler |
| `deno-offline` | `deno fmt --check`, `deno lint` y `scripts/deno-tests-offline.sh` (1,218 pruebas en 110 archivos offline en `supabase/functions/`) | Deno v2.9.10 |
| `analyze`, `analyze-tooling` | CodeQL (`javascript-typescript`, `actions`, `python`) | GitHub CodeQL |

## 3. Suites Opt-in / Manuales / Locales

### `scripts/tests/` no cableadas en CI/nocturno

| Archivo | Estado | Motivo / Cómo ejecutar |
| :--- | :--- | :--- |
| `maintenance/consumption-concurrency.mjs` | Módulo auxiliar | Exporta `runMaintenanceConsumptionConcurrency(sql, clusterDirectory)` para un clúster `.local/full-replay-<n>`. |
| `invoice-source-transaction.test.mjs` | Opt-in PGlite | Memoria (`RUN_LOCAL_INVOICE_SOURCE_TESTS=1`); la versión full-schema corre en `rls`. |
| `quote-charge-legacy-single-user.test.cjs` | Opt-in PG17 | `RUN_LOCAL_QUOTE_CHARGE_SINGLE_USER=1`; superada en `rls` por `quote-charge-legacy-reconciliation.test.cjs`. |
| `sale-quote-guard-model.mjs` | Modelo PGlite | En `rls` corre la versión PG17 (`sale-quote-guard-isolated.py`). |

### Configs Playwright adicionales, Deno remoto y `tests/e2e/`

- `tests/mobile/dashboard.playwright.config.ts`: viewports `320px` y `1440px` para `dashboard-priority.spec.ts` (los viewports `360`/`390` corren en `playwright.mobile.config.ts`).
- `playwright.prod-smoke.config.ts`: smoke de solo lectura contra producción (ejecución manual).
- `scripts/deno-test-selection.sh remote`: 18 tests remotos de Deno en `supabase/functions/` que importan `_shared/test-helpers.ts` (bajo demanda con entorno Supabase).
- `tests/e2e/*.spec.ts` (`playwright.config.ts`, requiere backend aislado y credenciales en `.env` según [tests/e2e/README.md](../tests/e2e/README.md); 3 de estos 17 specs ya corren en `multiempresa` y los 14 restantes son opt-in local):
  - `bank-reconciliation.spec.ts`
  - `crm-kanban.spec.ts`
  - `customer-create.spec.ts`
  - `daterange-picker.spec.ts`
  - `filters-invoices.spec.ts`
  - `filters-quotes.spec.ts`
  - `fiscal-actions.spec.ts`
  - `invoice-payment.spec.ts`
  - `maintenance-kanban.spec.ts`
  - `portal-statement.spec.ts`
  - `portal.spec.ts`
  - `quote-edit-prefill.spec.ts`
  - `quote-pdf.spec.ts`
  - `return-inspection.spec.ts`
  - `roles-matrix.spec.ts`
  - `seeded-document-navigation.spec.ts`
  - `smoke-nav.spec.ts`
