import { SuccessIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateMty } from "@/lib/format/dateFormats";
import { useReconciliationStatus, type ReconciliationStatus } from "../hooks/useReconciliationStatus";

interface Props {
  paymentId?: string | null;
  supplierPaymentId?: string | null;
  status?: ReconciliationStatus | null;
  skipQuery?: boolean;
}

export function ReconciliationBadge({ paymentId, supplierPaymentId, status, skipQuery = false }: Props) {
  const { data: queried } = useReconciliationStatus({
    paymentId,
    supplierPaymentId,
    enabled: !skipQuery && status === undefined,
  });
  const data = status !== undefined ? status : queried;
  if (!data) return null;
  const last4 = data.bank_last4 ? ` ····${data.bank_last4}` : "";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge className="bg-status-available text-success-foreground border-transparent text-3xs gap-1">
          <SuccessIcon className="h-3 w-3" />
          Conciliado {formatDateMty(data.matched_at)}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p className="text-xs">
          {data.bank_account_name}{last4}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
