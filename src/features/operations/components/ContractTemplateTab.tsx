import { QueryErrorState } from "@/components/feedback/QueryErrorState";
import { TableSkeleton } from "@/components/feedback/TableSkeleton";
import { InfoIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDefaultContractTemplate } from "@/features/contracts";
import { useUserRole } from "@/hooks/rbac";
import { LegalTemplateOverridesForm } from "./contractTemplate/LegalTemplateOverridesForm";
import { SettingsSectionLinks } from "./SettingsSectionLinks";

const templateSections = [
  { id: "datos-legales-contrato", label: "Datos legales" },
  { id: "clausulas-contrato", label: "Cláusulas" },
  { id: "pagare-contrato", label: "Pagaré" },
] as const;

function TextList({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((item, index) => <li key={`${index}-${item.slice(0, 20)}`}>{item}</li>)}
    </ul>
  );
}

export function ContractTemplateTab() {
  const { data: template, isLoading, isError, error, refetch } = useDefaultContractTemplate();
  const { data: role } = useUserRole();

  if (isLoading) return <TableSkeleton />;
  if (isError) {
    return <QueryErrorState bare entity="la plantilla legal LiftGo" error={error} onRetry={() => { void refetch(); }} />;
  }
  if (!template) {
    return <p className="p-4 text-muted-foreground">Tu empresa no tiene una versión legal asignada.</p>;
  }

  return (
    <div className="mt-4 space-y-4">
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex gap-3 pt-4 text-sm">
          <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Esta es la plantilla legal compartida de LiftGo. Sólo los operadores de plataforma publican
            nuevas versiones. Cada empresa administra únicamente sus datos locales permitidos.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{template.name}</h3>
        <Badge>Versión {template.version}</Badge>
        <Badge variant="outline" className="font-mono text-[10px]">
          SHA-256 {template.checksum_sha256.slice(0, 12)}…
        </Badge>
      </div>

      <SettingsSectionLinks label="Secciones de la plantilla" sections={templateSections} />

      <LegalTemplateOverridesForm
        key={`${template.id}-${JSON.stringify(template.local_overrides)}`}
        headingId="datos-legales-contrato"
        definitionId={template.definition_id}
        overrides={template.local_overrides}
        canEdit={role === "admin" || role === "administrativo"}
      />

      <Card>
        <CardHeader><CardTitle className="text-base">Introducción</CardTitle></CardHeader>
        <CardContent className="whitespace-pre-wrap text-sm">{template.intro_text}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Declaraciones del arrendador</CardTitle></CardHeader>
        <CardContent><TextList items={template.declarations_landlord} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Declaraciones del arrendatario</CardTitle></CardHeader>
        <CardContent><TextList items={template.declarations_tenant} /></CardContent>
      </Card>
      <section aria-labelledby="clausulas-contrato" className="space-y-3">
        <h3 id="clausulas-contrato" tabIndex={-1} className="scroll-mt-24 text-base font-semibold">Cláusulas</h3>
        {template.clauses.map((clause, index) => (
          <Card key={`${index}-${clause.title}`}>
            <CardHeader><CardTitle className="text-base">{clause.title}</CardTitle></CardHeader>
            <CardContent className="whitespace-pre-wrap text-sm">{clause.body}</CardContent>
          </Card>
        ))}
      </section>
      <Card>
        <CardHeader>
          <CardTitle id="pagare-contrato" tabIndex={-1} className="scroll-mt-24 text-base">Pagaré — Anexo B</CardTitle>
        </CardHeader>
        <CardContent className="whitespace-pre-wrap text-sm">{template.pagare_text}</CardContent>
      </Card>
    </div>
  );
}

