import type { ComponentType } from "react";

/**
 * Chunk prefetch only. TanStack's route files own routing and access guards.
 * Dynamic details are prefetched from their originating rows, not this index.
 */
type Loader = () => Promise<{ default: ComponentType }>;

export const routeLoaders: Record<string, Loader> = {
  "/": () => import("@/features/dashboard/pages/Dashboard"),
  "/fleet": () => import("@/features/fleet/pages/FleetPage"),
  "/fleet/new": () => import("@/features/fleet/pages/ForkliftForm"),
  "/calendar": () => import("@/features/calendar/pages/CalendarPage"),
  "/bookings": () => import("@/features/bookings/pages/BookingsPage"),
  "/bookings/new": () => import("@/features/bookings/pages/BookingForm"),
  "/customers": () => import("@/features/customers/pages/CustomersPage"),
  "/customers/validacion-sat": () => import("@/features/customers/pages/CustomersSatValidationPage"),
  "/maintenance": () => import("@/features/maintenance/pages/MaintenancePage"),
  "/invoices": () => import("@/features/invoices/pages/InvoicesPage"),
  "/invoices/new": () => import("@/features/invoices/pages/InvoiceForm"),
  "/invoices/reconciliation": () => import("@/features/invoices/pages/InvoicesReconciliation"),
  "/returns": () => import("@/features/returns/pages/ReturnInspectionPage"),
  "/returns/pending": () => import("@/features/returns/pages/PendingReturnsPage"),
  "/deliveries": () => import("@/features/deliveries/pages/DeliveriesPage"),
  "/quotes": () => import("@/features/quotes/pages/QuotesPage"),
  "/quotes/new": () => import("@/features/quotes/pages/QuoteForm"),
  "/contracts": () => import("@/features/contracts/pages/ContractsPage"),
  "/contracts/new": () => import("@/features/contracts/pages/ContractForm"),
  "/activity": () => import("@/features/audit/pages/ActivityPage"),
  "/audit": () => import("@/features/audit/pages/AuditTrailPage"),
  "/reports": () => import("@/features/reports/pages/ReportsPage"),
  "/damage": () => import("@/features/damage/pages/DamageTrackingPage"),
  "/cuentas-por-pagar": () => import("@/features/accounts-payable/pages/CuentasPorPagarPage"),
  "/cuentas-por-pagar/antiguedad": () => import("@/features/accounts-payable/pages/AgingReportPage"),
  "/flujo-de-caja": () => import("@/features/cash-flow/pages/CashFlowPage"),
  "/cuentas-bancarias": () => import("@/features/bank-reconciliation/pages/BankAccountsPage"),
  "/conciliacion-bancaria": () => import("@/features/bank-reconciliation/pages/BankReconciliationPage"),
  "/conciliacion-bancaria/historial": () => import("@/features/bank-reconciliation/pages/BankStatementImportsHistoryPage"),
  "/income-statement": () => import("@/features/reports/pages/IncomeStatementPage"),
  "/mrr": () => import("@/features/dashboard/pages/MrrDetailPage"),
  "/inventory": () => import("@/features/inventory/pages/InventoryPage"),
  "/crm": () => import("@/features/crm/pages/CRMPage"),
  "/crm/cerrados": () => import("@/features/crm/pages/CRMClosedPage"),
  "/suppliers": () => import("@/features/suppliers/pages/SuppliersPage"),
  "/settings/operations": () => import("@/features/operations/pages/OperationsSetupPage"),
  "/users": () => import("@/features/users/pages/UserManagementPage"),
  "/users/permissions": () => import("@/features/users/pages/RolePermissionsPage"),
  "/changelog": () => import("@/features/changelog/pages/ChangelogPage"),
  "/help": () => import("@/features/help/pages/HelpPage"),
  "/mis-reportes": () => import("@/features/feedback/pages/MyReportsPage"),
  "/leaderboard": () => import("@/features/feedback/pages/LeaderboardPage"),
  "/feedback": () => import("@/features/feedback/pages/FeedbackManagementPage"),
};
