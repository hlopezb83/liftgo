import js from "@eslint/js";
import { builtinRules } from "eslint/use-at-your-own-risk";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import reactCompiler from "eslint-plugin-react-compiler";
import jsxA11y from "eslint-plugin-jsx-a11y";
import importPlugin from "eslint-plugin-import-x";
import playwright from "eslint-plugin-playwright";
import tseslint from "typescript-eslint";

// Flat config reemplaza opciones de una regla; no acumula restricciones entre
// bloques. Aliases independientes de las reglas core conservan cada ámbito,
// severidad y excepción, y permiten que todos los guardrails se ejecuten juntos.
// Los contratos de scripts/tests/eslint-guardrails.test.mjs validan la
// configuración efectiva y detectan incompatibilidades al actualizar ESLint.
const guardrails = {
  rules: {
    "no-inline-money": builtinRules.get("no-restricted-syntax"),
    "no-ui-supabase": builtinRules.get("no-restricted-imports"),
    "no-direct-ui-imports": builtinRules.get("no-restricted-imports"),
    "no-direct-sonner": builtinRules.get("no-restricted-imports"),
    "no-deep-feature-imports": builtinRules.get("no-restricted-imports"),
    "no-unlocalized-dates": builtinRules.get("no-restricted-imports"),
    "no-unwrapped-navigation": builtinRules.get("no-restricted-imports"),
    "no-raw-colors": builtinRules.get("no-restricted-syntax"),
  },
};

const UNUSED_VARS_OPTIONS = {
  argsIgnorePattern: "^_",
  varsIgnorePattern: "^_",
  caughtErrorsIgnorePattern: "^_",
  destructuredArrayIgnorePattern: "^_",
  ignoreRestSiblings: true,
};

const LEGACY_EDGE_FUNCTIONS_NO_EXPLICIT_ANY = [
  "supabase/functions/_shared/orgContext.ts",
  "supabase/functions/generate-manual/manual.ts",
];

const LEGACY_EDGE_FUNCTIONS_NO_NON_NULL = [
  "supabase/functions/_shared/edgeSentry.ts",
  "supabase/functions/_shared/edgeSentryError.ts",
  "supabase/functions/_shared/edgeSentryPrivacy.ts",
  "supabase/functions/_shared/facturapi/invoiceRecovery.ts",
  "supabase/functions/_shared/supabaseClients.ts",
  "supabase/functions/_shared/supplierRepXmlCore.ts",
  "supabase/functions/generate-recurring-invoices/coverage.ts",
  "supabase/functions/generate-recurring-invoices/invoiceHistory.ts",
  "supabase/functions/generate-recurring-invoices/performance.ts",
];

const LEGACY_EDGE_FUNCTIONS_COMPLEXITY = [
  "supabase/functions/_shared/ai.ts",
  "supabase/functions/_shared/edgeSentry.ts",
  "supabase/functions/_shared/edgeSentryPrivacy.ts",
  "supabase/functions/_shared/facturapi/reconciliation/recoverCreditNotePdf.ts",
  "supabase/functions/_shared/facturapi/validateTaxId.ts",
  "supabase/functions/_shared/orgContext.ts",
  "supabase/functions/_shared/stampOutcome.ts",
  "supabase/functions/_shared/storageMigrationPlan.ts",
  "supabase/functions/_shared/storageOrphanReconciliation.ts",
  "supabase/functions/_shared/storageQuarantine.ts",
  "supabase/functions/_shared/supplierRepXmlCore.ts",
  "supabase/functions/classify-feedback-report/handler.ts",
  "supabase/functions/generate-recurring-maintenance/logic.ts",
  "supabase/functions/validate-customers-tax-info/handler.ts",
  "supabase/functions/validate-receptor-tax-info/handler.ts",
];

const LEGACY_EDGE_FUNCTIONS_MAX_LINES_PER_FN = [
  "supabase/functions/_shared/edgeSentry.ts",
  "supabase/functions/validate-customers-tax-info/handler.ts",
  "supabase/functions/validate-receptor-tax-info/handler.ts",
];

const LEGACY_EDGE_FUNCTIONS_NO_USELESS_ASSIGNMENT = [
  "supabase/functions/_shared/facturapi/validateTaxId.ts",
];

const LEGACY_ROUTER_COMPAT_ONLY_BASELINE = [
  "src/app-routes/RouteSkeletons.tsx",
  "src/components/dataTable/v2/DataTableRowAction.tsx",
  "src/components/domain/KpiTile.tsx",
  "src/components/layout/PageHeader.tsx",
  "src/features/accounts-payable/components/AccountsPayableActions.tsx",
  "src/features/auth/pages/AuthPage.tsx",
  "src/features/bank-reconciliation/pages/BankReconciliationPage.tsx",
  "src/features/bookings/components/booking-detail/BookingCustomerCard.tsx",
  "src/features/bookings/components/booking-detail/BookingExtensionsCard.tsx",
  "src/features/bookings/components/booking-detail/BookingNextStepCard.tsx",
  "src/features/bookings/components/booking-detail/BookingSummaryCard.tsx",
  "src/features/bookings/components/booking-detail/BookingTransportsCard.tsx",
  "src/features/bookings/hooks/useBookingListView.ts",
  "src/features/bookings/pages/BookingDetail.tsx",
  "src/features/bookings/pages/BookingsPage.tsx",
  "src/features/calendar/components/CalendarPageParts.tsx",
  "src/features/calendar/components/EquipmentListView.tsx",
  "src/features/calendar/components/GanttRow.tsx",
  "src/features/calendar/hooks/useCalendarLocationState.ts",
  "src/features/contracts/components/ContractMobileCard.tsx",
  "src/features/contracts/components/MissingLegalRepAlert.tsx",
  "src/features/contracts/hooks/contractDetail/useContractDetailLogic.ts",
  "src/features/contracts/hooks/useContractFormLogic.ts",
  "src/features/crm/components/CRMHeaderKPIs.tsx",
  "src/features/crm/components/prospectDetail/ProspectInfoBlocks.tsx",
  "src/features/customers/components/customer-detail/CustomerBookingsHistory.tsx",
  "src/features/customers/components/customer-detail/CustomerInvoicesList.tsx",
  "src/features/customers/components/CustomersToolbar.tsx",
  "src/features/customers/pages/CustomerDetailPage.tsx",
  "src/features/customers/pages/CustomersPage.tsx",
  "src/features/dashboard/components/AlertCard.tsx",
  "src/features/dashboard/components/CollectionForecast.tsx",
  "src/features/dashboard/components/ExpiringContractsAlert.tsx",
  "src/features/dashboard/components/MrrMobileList.tsx",
  "src/features/dashboard/hooks/useMrrColumns.tsx",
  "src/features/deliveries/components/DeliveryInfoCards.tsx",
  "src/features/deliveries/components/DeliveryMobileCard.tsx",
  "src/features/deliveries/pages/DeliveriesPage.tsx",
  "src/features/deliveries/pages/DeliveryDetail.tsx",
  "src/features/feedback/hooks/useFeedbackContext.ts",
  "src/features/fleet/components/AvailabilityReasonsContent.tsx",
  "src/features/fleet/pages/ForkliftDetail.tsx",
  "src/features/invoices/components/invoice-detail/InvoiceDetailBody.tsx",
  "src/features/invoices/components/invoice-detail/InvoiceSourceLinks.tsx",
  "src/features/invoices/components/invoice-detail/InvoiceSummaryCards.tsx",
  "src/features/invoices/components/list/InvoiceMobileCard.tsx",
  "src/features/invoices/components/quote-charge-review/LegacyReviewList.tsx",
  "src/features/invoices/components/reconciliation/ReconciliationTable.tsx",
  "src/features/invoices/components/recurring/RecurringInvoicesResultDialog.tsx",
  "src/features/invoices/components/recurring/RecurringPreviewParts.tsx",
  "src/features/invoices/hooks/useInvoicesFilters.ts",
  "src/features/invoices/pages/InvoiceDetail.tsx",
  "src/features/invoices/pages/InvoiceForm.tsx",
  "src/features/invoices/pages/InvoicesPage.tsx",
  "src/features/maintenance/components/MaintenanceLaborSection.tsx",
  "src/features/platform/components/PlatformGuard.tsx",
  "src/features/platform/components/PlatformHealthOverview.tsx",
  "src/features/platform/components/PlatformLayout.tsx",
  "src/features/platform/components/PlatformOrganizationList.tsx",
  "src/features/platform/pages/PlatformAuditPage.tsx",
  "src/features/platform/pages/PlatformCatalogImportPage.tsx",
  "src/features/platform/pages/PlatformDashboardPage.tsx",
  "src/features/platform/pages/PlatformEquipmentCatalogPage.tsx",
  "src/features/platform/pages/PlatformFiscalJobsPage.tsx",
  "src/features/platform/pages/PlatformIntegrationsPage.tsx",
  "src/features/platform/pages/PlatformLoginPage.tsx",
  "src/features/platform/pages/PlatformOrganizationDetailPage.tsx",
  "src/features/platform/pages/PlatformSupportPage.tsx",
  "src/features/portal/components/PortalSections.tsx",
  "src/features/portal/components/PortalUpcomingDues.tsx",
  "src/features/portal/components/statement/PortalInvoicesTable.tsx",
  "src/features/portal/pages/PortalInvoiceDetail.tsx",
  "src/features/portal/pages/PortalInvoicePayment.tsx",
  "src/features/portal/pages/PortalInvoices.tsx",
  "src/features/portal/pages/PortalQuoteDetail.tsx",
  "src/features/portal/pages/PortalQuotes.tsx",
  "src/features/quotes/components/QuoteCustomerCard.tsx",
  "src/features/quotes/hooks/quoteForm/useQuoteFormLogic.ts",
  "src/features/quotes/pages/QuoteDetail.tsx",
  "src/features/quotes/pages/QuotesPage.tsx",
  "src/features/reports/components/RevenueReport.tsx",
  "src/features/reports/pages/ReportsPage.tsx",
  "src/features/returns/components/PendingReturnCard.tsx",
  "src/features/returns/components/return-inspection/ReturnInspectionMobileCard.tsx",
  "src/features/returns/pages/ReturnInspectionDetail.tsx",
  "src/features/returns/pages/ReturnInspectionPage.tsx",
  "src/features/suppliers/pages/SupplierDetailPage.tsx",
  "src/features/suppliers/pages/SuppliersPage.tsx",
  "src/features/system/pages/NotFound.tsx",
  "src/hooks/filters/useTableFilters.ts",
  "src/hooks/filters/useTableViewState.ts",
  "src/hooks/useNavigateTransition.ts",
  "src/hooks/useUnsavedChangesGuard.ts",
  "src/layouts/AuthGuard.tsx",
  "src/layouts/CustomerPortalLayout.tsx",
  "src/layouts/hooks/useMainScrollRestoration.ts",
  "src/layouts/MainLayout.tsx",
  "src/layouts/NavLink.tsx",
  "src/layouts/sidebar/SidebarNavSection.tsx",
  "src/layouts/TopbarBreadcrumbs.tsx",
  "src/layouts/WorkspaceProviders.tsx",
  "src/lib/observability/SentryNavigationSync.tsx",
];

const LEGACY_ZOD_RESOLVER_ONLY_BASELINE = [
  "src/features/accounts-payable/components/ApproveBillDialog.tsx",
  "src/features/accounts-payable/components/CancelSupplierBillDialog.tsx",
  "src/features/accounts-payable/components/RegisterSupplierPaymentDialog.tsx",
  "src/features/accounts-payable/components/RejectBillDialog.tsx",
  "src/features/accounts-payable/components/SupplierPaymentRejectDialog.tsx",
  "src/features/accounts-payable/components/UploadSupplierRepDialog.tsx",
  "src/features/accounts-payable/hooks/useSupplierBillForm.ts",
  "src/features/bank-reconciliation/components/BankAccountFormDialog.tsx",
  "src/features/bookings/components/PostBookingDeliveryDialog.tsx",
  "src/features/bookings/components/PostBookingPolicyDialog.tsx",
  "src/features/bookings/hooks/bookingForm/useBookingFormState.ts",
  "src/features/contracts/hooks/contractForm/useContractFormState.ts",
  "src/features/crm/components/CloseWonDialog.tsx",
  "src/features/customers/components/customer-detail/CustomerInviteDialog.tsx",
  "src/features/customers/components/CustomerFormDialog.tsx",
  "src/features/damage/hooks/useReportDamageForm.ts",
  "src/features/deliveries/components/DeliveryFormDialog.tsx",
  "src/features/deliveries/components/PostDeliveryPickupDialog.tsx",
  "src/features/deliveries/components/RescheduleDeliveryDialog.tsx",
  "src/features/inventory/components/PartFormDialog.tsx",
  "src/features/invoices/components/invoice-detail/CancelCfdiDialog.tsx",
  "src/features/invoices/components/invoice-detail/CancelCreditNoteDialog.tsx",
  "src/features/invoices/components/invoice-detail/CancelRepDialog.tsx",
  "src/features/invoices/components/invoice-detail/EditPaymentDialog.tsx",
  "src/features/invoices/components/invoice-detail/EditReceptorFiscalDialog.tsx",
  "src/features/invoices/components/invoice-detail/PaymentIntentsSection.tsx",
  "src/features/invoices/hooks/useInvoiceFormLogic.ts",
  "src/features/maintenance/components/CloseWorkOrderDialog.tsx",
  "src/features/maintenance/components/ReopenWorkOrderDialog.tsx",
  "src/features/maintenance/hooks/useMaintenanceForm.ts",
  "src/features/operations/components/FiscalDataTab.tsx",
  "src/features/portal/components/ReportTransferDialog.tsx",
  "src/features/quotes/components/EquipmentAssignmentDialog.tsx",
  "src/features/quotes/components/RejectQuoteDialog.tsx",
  "src/features/quotes/hooks/quoteForm/useQuoteForm.ts",
  "src/features/suppliers/components/SupplierBankAccountFormDialog.tsx",
  "src/features/suppliers/components/SupplierFormDialog.tsx",
];

const LEGACY_ROUTER_AND_ZOD_BASELINE = [
  "src/features/feedback/components/FeedbackFormDialog.tsx",
  "src/features/fleet/hooks/useForkliftFormLogic.ts",
  "src/features/returns/hooks/returnInspection/useReturnInspectionDialog.ts",
];

const ROUTER_COMPAT_RESTRICTION = {
  group: ["@/lib/router-compat*"],
  message: "Usa @tanstack/react-router (o useNavigateTransition) en lugar de @/lib/router-compat*.",
};

const UNTYPED_ZOD_RESOLVER_RESTRICTION = {
  name: "@/lib/forms/zodResolver",
  importNames: ["zodResolver"],
  message: "Usa `typedZodResolver` desde '@/lib/forms/zodResolver' en código nuevo.",
};

const SERVER_ONLY_IMPORT_RESTRICTION = {
  group: ["**/*.server", "**/*.server.ts", "**/*.server.tsx", "*.server", "*.server.ts", "*.server.tsx"],
  allowTypeImports: true,
  message: "No importes módulos `.server` estáticamente en `*.functions.ts`; usa `await import(...)` dentro de `.handler()` o `import type`.",
};

export default tseslint.config(
  {
    ignores: [
      "dist",
      // Artefactos de pruebas y cobertura; no son código del proyecto.
      "reports/**",
      // Salidas del build SSR de TanStack Start / nitro.
      ".output",
      ".vinxi",
      ".nitro",
      "src/integrations/supabase/types.ts",
      // Árbol de rutas generado por TanStack Router.
      "src/routeTree.gen.ts",
      // Archivos auto-generados por la plataforma. No se editan manualmente.
      "src/integrations/supabase/client.ts",
      "src/integrations/supabase/previewAuthStorage.ts",
      "src/integrations/supabase/client.server.ts",
      "src/integrations/supabase/auth-middleware.ts",
      "src/integrations/supabase/auth-attacher.ts",
      "scripts/**",
      // Scripts locales de auditoría visual (no forman parte del bundle).
      "audit_*.ts",
      // tests/**, src/components/ui/** y supabase/functions/** tienen sus
      // propios bloques dedicados más abajo.
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    ignores: ["tests/**", "src/components/ui/**", "supabase/functions/**"],
    languageOptions: {
      ecmaVersion: 2022,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
      "react-compiler": reactCompiler,
      "jsx-a11y": jsxA11y,
      "import-x": importPlugin,
      liftgo: guardrails,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      "jsx-a11y/no-autofocus": "error",
      "jsx-a11y/click-events-have-key-events": "error",
      "jsx-a11y/no-static-element-interactions": "error",
      "jsx-a11y/label-has-associated-control": "error",
      "import-x/order": ["warn", {
        groups: ["builtin", "external", "internal", "parent", "sibling", "index", "type"],
        "newlines-between": "never",
        alphabetize: { order: "asc", caseInsensitive: true },
        pathGroups: [
          { pattern: "@/**", group: "internal", position: "after" },
        ],
        pathGroupsExcludedImportTypes: ["builtin"],
      }],
      "react-compiler/react-compiler": "warn",
      "react-refresh/only-export-components": ["warn", {
        allowConstantExport: true,
        allowExportNames: ["meta", "loader", "action", "links", "headers", "handle"],
      }],
      "@typescript-eslint/no-unused-vars": ["error", UNUSED_VARS_OPTIONS],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "react-hooks/exhaustive-deps": "error",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/incompatible-library": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/set-state-in-render": "warn",
      "react-hooks/gating": "warn",
      "react-hooks/globals": "off",
      "react-hooks/config": "off",
      "react-hooks/component-hook-factories": "off",
      "react-hooks/error-boundaries": "off",
      "react-hooks/unsupported-syntax": "off",
      "react-hooks/fbt": "off",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "max-lines": ["warn", { max: 300, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["warn", { max: 150, skipBlankLines: true, skipComments: true, IIFEs: true }],
      complexity: ["warn", 15],
    },
  },
  {
    // Bloque acotado de seguridad, accesibilidad e íconos sobre primitivas UI.
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["src/components/ui/**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      "jsx-a11y": jsxA11y,
      liftgo: guardrails,
    },
    rules: {
      ...jsxA11y.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": ["error", UNUSED_VARS_OPTIONS],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "liftgo/no-ui-supabase": ["error", {
        paths: [
          {
            name: "@/integrations/supabase/client",
            message: "Las primitivas UI no deben importar el cliente Supabase.",
          },
        ],
      }],
    },
  },
  {
    // Los globales del navegador solo aplican al cliente, no a funciones SSR.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/**", "src/server.ts", "src/**/*.server.{ts,tsx}", "src/**/*.functions.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: [
      "src/server.ts",
      "src/**/*.server.{ts,tsx}",
      "src/**/*.functions.{ts,tsx}",
      "*.config.ts",
    ],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    // Tests pueden usar `any`, funciones largas y patrón vi.mock entre imports.
    files: ["**/*.test.{ts,tsx}", "src/test/**", "**/__tests__/**"],
    ignores: ["supabase/functions/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "max-lines-per-function": "off",
      "import-x/order": "off",
    },
  },
  {
    // Guardrail: matemática monetaria fuera de UI/formularios críticos.
    files: [
      "src/features/quotes/components/*LineHelpers.ts",
      "src/features/invoices/hooks/invoiceForm/*.ts",
      "src/features/accounts-payable/components/SupplierBillDetailContent.tsx",
      "src/features/accounts-payable/pages/AgingReportPage.tsx",
      "src/features/reports/components/AgingReport.tsx",
    ],
    rules: {
      "liftgo/no-inline-money": ["error",
        {
          selector: "BinaryExpression[operator='*']",
          message: "Aritmética monetaria prohibida fuera de helpers monetarios (invoiceTotals / sumMoney / money).",
        },
        {
          selector: "BinaryExpression[operator='/']",
          message: "Aritmética monetaria prohibida fuera de helpers monetarios (invoiceTotals / sumMoney / money).",
        },
      ],
    },
  },
  {
    // Las páginas, componentes, contextos, layouts y rutas no deben hablar con Supabase directamente.
    files: [
      "src/features/**/pages/**/*.{ts,tsx}",
      "src/features/**/components/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/contexts/**/*.{ts,tsx}",
      "src/layouts/**/*.{ts,tsx}",
      "src/routes/**/*.{ts,tsx}",
      "src/app-routes/**/*.{ts,tsx}",
    ],
    ignores: ["src/components/ui/**"],
    rules: {
      "liftgo/no-ui-supabase": ["error", {
        paths: [
          {
            name: "@/integrations/supabase/client",
            message: "Páginas, componentes, contextos, layouts y rutas no deben importar el cliente Supabase. Mover la I/O a un hook bajo src/features/*/hooks/ o servicio bajo src/lib/.",
          },
        ],
      }],
    },
  },
  {
    // Registry de íconos: consumir siempre `@/components/icons` con aliases semánticos.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/icons/**"],
    rules: {
      "liftgo/no-direct-ui-imports": ["error", {
        paths: [
          {
            name: "lucide-react",
            message: "Importa desde '@/components/icons' (registry). Ver src/components/icons/index.ts para aliases semánticos.",
          },
          {
            name: "@/components/icons",
            importNames: [
              "Trash2", "Pencil", "Plus", "FileText", "Receipt", "Truck",
              "Wrench", "CheckCircle", "CheckCircle2", "Check",
              "AlertTriangle", "XCircle", "AlertCircle", "Loader2", "Save",
              "Copy", "RefreshCw", "Download", "Upload", "Eye", "EyeOff",
              "Search", "Minus", "Undo2", "RotateCcw", "Info", "Home",
              "DollarSign", "Calendar", "Clock", "User", "Users",
              "Building2", "ShieldCheck", "Package", "History", "Phone",
              "MapPin", "Landmark", "Handshake", "Stamp", "Settings",
              "LayoutDashboard", "BarChart3", "TrendingUp", "TrendingDown",
              "Target", "Trophy", "Activity", "Star", "HelpCircle",
              "KeyRound", "ArrowLeft", "ChevronRight", "ChevronLeft",
              "ChevronUp", "ChevronDown",
              "Send", "FileSignature", "HandCoins", "Banknote", "Factory",
              "PackageSearch", "FileCheck2", "Wallet", "CalendarX",
              "CircleDollarSign", "SlidersHorizontal", "Mail", "ExternalLink",
              "TruckIcon",
            ],
            message: "Usa el alias semántico del registry (DeleteIcon, EditIcon, CheckIcon, DeliveryIcon, PaymentIcon, ...).",
          },
        ],
      }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/icons/**", "src/components/ui/sonner.tsx", "src/lib/ui/appFeedback.ts"],
    rules: {
      "liftgo/no-direct-sonner": ["error", {
        paths: [{
          name: "sonner",
          message: "Usa notifySuccess/notifyError/notifyInfo/notifyWarning/notifyAsync de @/lib/ui/appFeedback en lugar de importar `sonner` directamente.",
        }],
      }],
    },
  },
  {
    files: ["src/features/**/hooks/**/*.{ts,tsx}", "src/features/**/lib/**/*.{ts,tsx}"],
    ignores: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    rules: {
      "liftgo/no-deep-feature-imports": ["warn", {
        patterns: [
          {
            group: ["@/features/*/hooks/**", "@/features/*/components/**", "@/features/*/lib/**", "@/features/*/pages/**"],
            message: "No importes rutas internas de otra feature. Usa el barrel público @/features/<feature>.",
          },
        ],
      }],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: [
      "src/lib/**",
      "src/components/ui/calendar.tsx",
      "src/features/calendar/**",
      "src/features/cash-flow/**",
      "**/__tests__/**",
      "**/*.test.{ts,tsx}",
    ],
    rules: {
      "liftgo/no-unlocalized-dates": ["error", {
        paths: [
          {
            name: "date-fns",
            importNames: ["format"],
            message: "Usa formatDateMty / formatDateTimeMty / formatDateLongMty / formatDayMonthShortMty / formatDateTimeShortMty / todayKeyMty desde '@/lib/format/dateFormats', o toYMD desde '@/lib/date/toYMD'.",
          },
          {
            name: "date-fns/locale",
            importNames: ["es"],
            message: "Importa APP_LOCALE desde '@/lib/format/dateFormats' en lugar del locale `es` crudo.",
          },
        ],
      }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/hooks/useNavigateTransition.ts",
      "src/lib/router-compat.ts",
      "src/lib/router-compat-ui.tsx",
      "src/components/ui/**",
      "src/features/auth/**",
      "**/__tests__/**",
      "**/*.test.{ts,tsx}",
    ],
    rules: {
      "liftgo/no-unwrapped-navigation": ["error", {
        paths: [
          {
            name: "react-router-dom",
            importNames: ["useNavigate"],
            message: "Usa `useNavigateTransition` desde '@/hooks/useNavigateTransition'.",
          },
          {
            name: "react-router",
            importNames: ["useNavigate"],
            message: "Usa `useNavigateTransition` desde '@/hooks/useNavigateTransition'.",
          },
          {
            name: "@tanstack/react-router",
            importNames: ["useNavigate"],
            message: "Usa `useNavigateTransition` desde '@/hooks/useNavigateTransition'.",
          },
          {
            name: "@/lib/router-compat",
            importNames: ["useNavigate"],
            message: "Usa `useNavigateTransition` desde '@/hooks/useNavigateTransition'.",
          },
        ],
      }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/components/ui/**",
      "src/lib/pdf/**",
      "**/__tests__/**",
      "**/*.test.{ts,tsx}",
    ],
    rules: {
      "liftgo/no-raw-colors": ["error",
        {
          selector: "Literal[value=/\\b(bg|text|border|from|to|via|ring|divide|outline|placeholder|caret|fill|stroke|shadow|decoration|accent)-(white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}\\b/]",
          message: "Usa un token semántico (bg-primary, text-muted-foreground, border-warning/40, bg-status-*, bg-gantt-*, …) en lugar de la paleta cruda de Tailwind.",
        },
      ],
    },
  },
  {
    // Bloque dedicado para Edge Functions Deno (complejidad, tamaño y tipado).
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["supabase/functions/**/*.ts"],
    ignores: [
      "supabase/functions/**/*_test.ts",
      "supabase/functions/_shared/test/**",
      "supabase/functions/_shared/test-helpers.ts",
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.es2024,
        Deno: "readonly",
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", UNUSED_VARS_OPTIONS],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 150, skipBlankLines: true, skipComments: true, IIFEs: true }],
      complexity: ["error", 15],
    },
  },
  // Línea base explícita por regla para módulos legacy de Edge Functions.
  {
    files: LEGACY_EDGE_FUNCTIONS_NO_EXPLICIT_ANY,
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: LEGACY_EDGE_FUNCTIONS_NO_NON_NULL,
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },
  {
    files: LEGACY_EDGE_FUNCTIONS_COMPLEXITY,
    rules: { complexity: "off" },
  },
  {
    files: LEGACY_EDGE_FUNCTIONS_MAX_LINES_PER_FN,
    rules: { "max-lines-per-function": "off" },
  },
  {
    files: LEGACY_EDGE_FUNCTIONS_NO_USELESS_ASSIGNMENT,
    rules: { "no-useless-assignment": "off" },
  },
  {
    files: ["tests/inventory-design/**/*.{ts,tsx}", "tests/e2e/**/*.{ts,tsx}", "tests/multi-tenant-ab/**/*.{ts,tsx}", "tests/mobile/**/*.{ts,tsx}"],
    plugins: { playwright, "react-hooks": reactHooks },
    languageOptions: {
      parser: tseslint.parser,
      globals: globals.nodeBuiltin,
    },
    rules: {
      ...playwright.configs["flat/recommended"].rules,
      "playwright/no-wait-for-timeout": "warn",
      "playwright/no-skipped-test": "warn",
      "playwright/no-conditional-in-test": "off",
      "playwright/no-networkidle": "warn",
      "react-hooks/rules-of-hooks": "off",
    },
  },
  {
    files: ["src/routes/**/*.{ts,tsx}"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    files: ["src/components/filters/FiltersToolbar.tsx"],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    // Guardrail: bloquear nuevos imports de shims legacy (router-compat* y zodResolver sin tipar).
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/lib/router-compat.ts",
      "src/lib/router-compat-ui.tsx",
      "src/lib/router-compat-url.ts",
      "src/lib/forms/zodResolver.ts",
      "**/__tests__/**",
      "**/*.test.{ts,tsx}",
      "src/test/**",
    ],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [ROUTER_COMPAT_RESTRICTION],
        paths: [UNTYPED_ZOD_RESOLVER_RESTRICTION],
      }],
    },
  },
  {
    files: LEGACY_ROUTER_COMPAT_ONLY_BASELINE,
    rules: {
      "no-restricted-imports": ["error", {
        paths: [UNTYPED_ZOD_RESOLVER_RESTRICTION],
      }],
    },
  },
  {
    files: LEGACY_ZOD_RESOLVER_ONLY_BASELINE,
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [ROUTER_COMPAT_RESTRICTION],
      }],
    },
  },
  {
    files: LEGACY_ROUTER_AND_ZOD_BASELINE,
    rules: {
      "no-restricted-imports": "off",
    },
  },
  {
    // Guardrail: `*.functions.ts` se incluye en el grafo cliente; los módulos `.server` deben cargarse dinámicamente dentro de `.handler()`.
    files: ["src/**/*.functions.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [ROUTER_COMPAT_RESTRICTION, SERVER_ONLY_IMPORT_RESTRICTION],
        paths: [UNTYPED_ZOD_RESOLVER_RESTRICTION],
      }],
    },
  },
);
