import { Activity, useState } from "react";
import { DetailRow } from "@/components/domain/DetailRow";
import { CompanyIcon, UserIcon, EmailIcon, PhoneIcon, PaymentIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ProspectActions } from "./prospectDetail/ProspectActions";
import { ProspectQuoteLink, ProspectNotes, ProspectClosureInfo } from "./prospectDetail/ProspectInfoBlocks";
import { ProspectHistoryCard } from "./ProspectHistoryCard";
import type { Prospect } from "../hooks/useProspects";

const STAGE_LABELS: Record<string, string> = {
  nuevo_prospecto: "Nuevo Prospecto",
  contactado: "Contactado",
  cotizacion_enviada: "Cotización Enviada",
  negociacion: "Negociación",
  cerrado_ganado: "Cerrado Ganado",
  cerrado_perdido: "Cerrado Perdido",
};

const STAGE_COLORS: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  nuevo_prospecto: "default",
  contactado: "secondary",
  cotizacion_enviada: "outline",
  negociacion: "secondary",
  cerrado_ganado: "default",
  cerrado_perdido: "destructive",
};

interface Props {
  prospect: Prospect | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (prospect: Prospect) => void;
  quoteNumber?: string;
}




export function ProspectDetailSheet({ prospect, open, onOpenChange, onEdit, quoteNumber }: Props) {
  const [lastProspect, setLastProspect] = useState<Prospect | null>(prospect);
  const [lastQuoteNumber, setLastQuoteNumber] = useState<string | undefined>(quoteNumber);

  if (prospect && prospect !== lastProspect) {
    setLastProspect(prospect);
  }
  if (prospect && quoteNumber !== lastQuoteNumber) {
    setLastQuoteNumber(quoteNumber);
  }

  const activeProspect = prospect ?? lastProspect;
  const activeQuoteNumber = prospect ? quoteNumber : lastQuoteNumber;
  if (!activeProspect) return null;
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <CompanyIcon className="h-5 w-5" />
            {activeProspect.companyName}
          </SheetTitle>
        </SheetHeader>

        <Activity mode={open ? "visible" : "hidden"}>
        <div className="mt-4 space-y-4">
          <Badge variant={STAGE_COLORS[activeProspect.stage] || "outline"}>
            {STAGE_LABELS[activeProspect.stage] || activeProspect.stage}
          </Badge>

          <div className="space-y-1">
            <DetailRow icon={UserIcon} label="Contacto" value={activeProspect.contactPerson} />
            <DetailRow icon={EmailIcon} label="Correo" value={activeProspect.email} />
            <DetailRow icon={PhoneIcon} label="Teléfono" value={activeProspect.phone} />
            <DetailRow icon={PaymentIcon} label="Valor Estimado" value={activeProspect.dealValueLabel} />
          </div>

          <ProspectQuoteLink prospect={activeProspect} quoteNumber={activeQuoteNumber} onNavigate={close} />
          <ProspectNotes notes={activeProspect.notes} />

          <Separator />
          <ProspectHistoryCard prospectId={activeProspect.id} />

          <ProspectClosureInfo prospect={activeProspect} />

          <Separator />
          <ProspectActions prospect={activeProspect} onEdit={() => onEdit(activeProspect)} onClose={close} />
        </div>
        </Activity>
      </SheetContent>
    </Sheet>
  );
}
