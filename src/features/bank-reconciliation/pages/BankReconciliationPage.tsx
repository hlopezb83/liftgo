import { Link, useSearch } from "@tanstack/react-router";
import { useId } from "react";
import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { TablePagination } from "@/components/feedback/TablePagination";
import { SettingsIcon } from "@/components/icons";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useNavigateTransition } from "@/hooks/useNavigateTransition";
import { RoleGuard } from "@/layouts/RoleGuard";
import { buildUpdatedSearchHref, parseBankReconciliationSearch } from "@/lib/navigation/pageSearchSchemas";
import { BankReconciliationWorkspace } from "../components/BankReconciliationWorkspace";
import { BankStatementUploader } from "../components/BankStatementUploader";
import { ReconciliationKpiCards } from "../components/ReconciliationKpiCards";
import { useBankAccounts, type BankAccount } from "../hooks/useBankAccounts";
import { useBankReconciliationKpis, useBankStatementLines } from "../hooks/useBankStatementLines";
import { useBankWriteAccess } from "../hooks/useBankWriteAccess";
import type { BankLineStatus } from "../lib/bankReconciliationConstants";

const PAGE_SIZE = 50;

interface AccountWorkspaceSectionProps {
  account: BankAccount;
  canWrite: boolean;
  status: BankLineStatus | "all";
  search: string;
  page: number;
  onStatusChange: (next: BankLineStatus | "all") => void;
  onSearchChange: (next: string) => void;
  onPageChange: (next: number) => void;
}

function AccountWorkspaceSection({
  account,
  canWrite,
  status,
  search,
  page,
  onStatusChange,
  onSearchChange,
  onPageChange,
}: AccountWorkspaceSectionProps) {
  const debouncedSearch = useDebouncedValue(search, 250);
  const {
    data: lines, totalCount, isLoading,
    isError: isErrorLines, error: errorLines, refetch: refetchLines,
  } = useBankStatementLines(account.id, {
    status,
    search: debouncedSearch,
    page,
    pageSize: PAGE_SIZE,
  });
  const {
    data: kpis,
    isLoading: isLoadingKpis,
    isError: isErrorKpis,
    error: errorKpis,
    refetch: refetchKpis,
  } = useBankReconciliationKpis(account.id);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  if (isErrorLines || isErrorKpis) {
    return (
      <QueryErrorState
        entity="la conciliación bancaria"
        error={errorLines ?? errorKpis}
        onRetry={() => {
          void refetchLines();
          void refetchKpis();
        }}
      />
    );
  }

  return (
    <>
      {canWrite && <BankStatementUploader bankAccountId={account.id} currency={account.currency} />}
      {isLoadingKpis || !kpis
        ? <Skeleton className="h-24 w-full" />
        : <ReconciliationKpiCards kpis={kpis} currency={account.currency} />}
      <BankReconciliationWorkspace
        canWrite={canWrite}
        lines={lines ?? []}
        bankAccountId={account.id}
        currency={account.currency}
        isLoading={isLoading}
        virtualized
        status={status}
        search={search}
        appliedSearch={debouncedSearch}
        onStatusChange={onStatusChange}
        onSearchChange={onSearchChange}
      />
      {totalPages > 1 && (
        <p className="text-xs text-muted-foreground">El orden de la tabla se aplica a esta página.</p>
      )}
      <TablePagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
    </>
  );
}

interface AccountsViewProps {
  accounts: BankAccount[] | undefined;
  isLoadingAccounts: boolean;
  isErrorAccounts: boolean;
  accountsError?: unknown;
  refetchAccounts: () => Promise<unknown>;
  account: BankAccount | null;
  canWrite: boolean;
  accountSelectId: string;
  onSelectAccount: (id: string) => void;
  workspaceProps: Omit<AccountWorkspaceSectionProps, "account" | "canWrite">;
}

function AccountsReconciliationView({
  accounts,
  isLoadingAccounts,
  isErrorAccounts,
  accountsError,
  refetchAccounts,
  account,
  canWrite,
  accountSelectId,
  onSelectAccount,
  workspaceProps,
}: AccountsViewProps) {
  // A4-03: control bancario — nunca KPIs en 0 ante error de red.
  if (isErrorAccounts) {
    return <QueryErrorState entity="las cuentas bancarias" error={accountsError} onRetry={() => { void refetchAccounts(); }} />;
  }

  if (isLoadingAccounts) {
    return (
      <Card><CardContent className="py-6 space-y-3">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="h-24 w-full" />
      </CardContent></Card>
    );
  }

  const accountList = accounts ?? [];
  if (accountList.length === 0) {
    return (
      <Card><CardContent className="py-12 text-center text-sm text-muted-foreground space-y-3">
        <p>Aún no tienes cuentas bancarias registradas.</p>
        {canWrite && <Button asChild><Link to="/cuentas-bancarias">Crear primera cuenta</Link></Button>}
      </CardContent></Card>
    );
  }

  return (
    <>
      <Card><CardContent className="py-3 flex items-center gap-3 flex-wrap">
        <Label htmlFor={accountSelectId} className="text-sm font-medium">Cuenta:</Label>
        <Select value={account?.id ?? ""} onValueChange={onSelectAccount}>
          <SelectTrigger id={accountSelectId} className="w-full sm:w-64" data-testid="bank-account-select">
            <SelectValue placeholder="Selecciona una cuenta" />
          </SelectTrigger>
          <SelectContent>
            {accountList.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name} {a.last4 ? `•${a.last4}` : ""} ({a.currency})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardContent></Card>

      {account && (
        <AccountWorkspaceSection
          account={account}
          canWrite={canWrite}
          {...workspaceProps}
        />
      )}
    </>
  );
}

export default function BankReconciliationPage() {
  const accountSelectId = useId();
  const canWrite = useBankWriteAccess();
  const navigate = useNavigateTransition();
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;
  const { account: manualAccountId, status, search, page } = parseBankReconciliationSearch(rawSearch);
  const {
    data: accounts,
    isLoading: isLoadingAccounts,
    isError: isErrorAccounts,
    error: accountsError,
    refetch: refetchAccounts,
  } = useBankAccounts();

  const updateSearch = (updates: Record<string, string | undefined>) => {
    navigate(buildUpdatedSearchHref(rawSearch, updates), { replace: true });
  };

  // Default derivado en render: la primera cuenta activa (o la primera). El usuario puede
  // sobrescribir con el <Select>. Al elegir manualmente, `account` en URL toma precedencia.
  const account = !accounts || accounts.length === 0
    ? null
    : manualAccountId
      ? accounts.find((a) => a.id === manualAccountId) ?? null
      : accounts.find((a) => a.is_active) ?? accounts[0];

  return (
    <RoleGuard module="Conciliación Bancaria" minAccess="read">
      <PageTransition>
        <PageContainer>
          <PageHeader
            title="Conciliación bancaria"
            subtitle={canWrite ? "Sube tu estado de cuenta y concilia los movimientos con los pagos del ERP" : "Consulta movimientos bancarios y sus candidatos de conciliación"}
            action={
              <Button asChild variant="outline" size="sm">
                <Link to="/cuentas-bancarias"><SettingsIcon className="h-4 w-4 mr-2" /> Cuentas bancarias</Link>
              </Button>
            }
          />
          {!canWrite && (
            <p role="status" className="rounded-md border bg-muted/30 p-3 text-sm">
              Solo lectura. Puedes consultar movimientos y candidatos. Para importar o conciliar, solicita apoyo a un administrador o administrativo con acceso de edición.
            </p>
          )}

          <AccountsReconciliationView
            accounts={accounts}
            isLoadingAccounts={isLoadingAccounts}
            isErrorAccounts={isErrorAccounts}
            accountsError={accountsError}
            refetchAccounts={refetchAccounts}
            account={account}
            canWrite={canWrite}
            accountSelectId={accountSelectId}
            onSelectAccount={(id) => {
              updateSearch({ account: id || undefined, page: undefined });
            }}
            workspaceProps={{
              status,
              search,
              page,
              onStatusChange: (next) => {
                updateSearch({ status: next === "unmatched" ? undefined : next, page: undefined });
              },
              onSearchChange: (next) => {
                updateSearch({ search: next || undefined, page: undefined });
              },
              onPageChange: (next) => {
                updateSearch({ page: next > 1 ? String(next) : undefined });
              },
            }}
          />
        </PageContainer>
      </PageTransition>
    </RoleGuard>
  );
}
