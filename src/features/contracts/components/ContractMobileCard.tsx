import { Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/feedback/StatusBadge";
import { ChevronRightIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Untranslated } from "@/components/ui/Untranslated";
import { formatDateRange } from "@/lib/utils";
import { getContractExpiryLabel, getContractExpiryState } from "../lib/contractExpiry";
import { CONTRACT_STATUS_LABELS } from "../lib/contractStatusLabels";

export interface ContractCardItem {
  id: string;
  contract_number: string;
  status: string;
  customer_name?: string | null;
  forklift_name?: string | null;
  start_date: string | null;
  end_date: string | null;
}

/** Tarjeta móvil de contratos (extraída de ContractsPage para respetar el límite de líneas). */
export function ContractMobileCard({ contract }: { contract: ContractCardItem }) {
  const expiry = getContractExpiryState(contract.end_date, contract.status);
  const expiryLabel = getContractExpiryLabel(expiry);
  return (
    <Link
      to="/contracts/$id"
      params={{ id: contract.id }}
      aria-label={`Ver contrato ${contract.contract_number}${contract.customer_name ? ` de ${contract.customer_name}` : ""}`}
      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Card className="active:scale-[0.98] transition-transform">
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-1">
            <Untranslated className="font-mono font-semibold text-sm min-w-0 truncate">{contract.contract_number}</Untranslated>
            <div className="flex items-center gap-1.5 shrink-0">
              {expiryLabel && (
                <Badge
                  variant={expiry === "expired" ? "destructive" : "outline"}
                  className={expiry === "expiring_soon" ? "border-warning/40 text-warning-text" : ""}
                >
                  {expiryLabel}
                </Badge>
              )}
              <StatusBadge status={contract.status} label={CONTRACT_STATUS_LABELS[contract.status]} />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{contract.customer_name ? <Untranslated>{contract.customer_name}</Untranslated> : "Sin cliente"}</p>
          {contract.forklift_name && (
            <p className="text-xs text-muted-foreground mt-1">Equipo: <Untranslated>{contract.forklift_name}</Untranslated></p>
          )}
          <div className="flex items-center justify-between mt-3 pt-3 border-t">
            <span className="text-xs text-muted-foreground">
              {formatDateRange(contract.start_date, contract.end_date)}
            </span>
            <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
