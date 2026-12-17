import { useState } from "react";
import { BlockedActionNotice } from "@/components/feedback/BlockedActionNotice";
import { ReasonFormDialog } from "@/components/forms/ReasonFormDialog";
import type { BusinessBlock } from "@/lib/rules/businessBlocks";
import { useApproveSupplierBill } from "../hooks/useBillApprovalMutations";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
}

export function ApproveBillDialog({ open, onOpenChange, billId, billNumber }: Props) {
  // Segregación de funciones: el backend rechaza aprobar tu propia factura.
  const [blockState, setBlockState] = useState<{ billId: string; block: BusinessBlock | null }>({
    billId,
    block: null,
  });
  const block = blockState.billId === billId ? blockState.block : null;
  const approve = useApproveSupplierBill({
    onBusinessBlock: (b) => setBlockState({ billId, block: b }),
  });

  const handleOpenChange = (next: boolean) => {
    if (!next) setBlockState({ billId, block: null });
    onOpenChange(next);
  };

  return (
    <ReasonFormDialog
      open={open}
      onOpenChange={handleOpenChange}
      isPending={approve.isPending}
      title={`Aprobar factura ${billNumber}`}
      description="Al aprobar, la factura quedará habilitada para registrar pagos."
      label="Notas (opcional)"
      beforeField={block ? <BlockedActionNotice block={block} /> : undefined}
      submitLabel="Aprobar"
      submitPendingLabel="Aprobando…"
      onSubmit={(notes) => {
        setBlockState({ billId, block: null });
        approve.mutate(
          { billId, notes: notes || undefined },
          { onSuccess: () => handleOpenChange(false) },
        );
      }}
    />
  );
}
