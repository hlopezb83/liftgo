import { useState, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { FormDialog, FormDialogFooter } from "@/components/forms/FormDialog";
import { FormDialogCancelButton } from "@/components/forms/FormDialogCancelButton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { notifyError, notifyValidation } from "@/lib/ui/appFeedback";
import { extractErrorDetails } from "@/lib/ui/errorDetailsExtract";
import { useSetOrganizationGovernance } from "../hooks/useOrganizationGovernance";
import {
  organizationGovernanceInputSchema,
  type OrganizationGovernance,
  type OrganizationGovernanceFields as GovernanceFieldsValues,
  type OrganizationGovernanceInput,
} from "../lib/platformOrganizationGovernance.types";
import { OrganizationGovernanceFields } from "./OrganizationGovernanceFields";
import { OrganizationGovernanceSummary } from "./OrganizationGovernanceSummary";

const GOVERNANCE_FIELD_KEYS = [
  "classification",
  "city",
  "territory",
  "contactName",
  "contactEmail",
  "contactPhone",
] as const;

function governanceDefaults(initial: OrganizationGovernance): OrganizationGovernanceInput {
  return {
    organizationId: initial.organizationId,
    revision: initial.revision,
    classification: initial.classification,
    city: initial.city ?? "",
    territory: initial.territory ?? "",
    contactName: initial.contactName ?? "",
    contactEmail: initial.contactEmail ?? "",
    contactPhone: initial.contactPhone ?? "",
    reason: "",
  };
}

function readWatchedFields(
  watched: Partial<OrganizationGovernanceInput>,
  fallback: OrganizationGovernance["classification"],
): GovernanceFieldsValues {
  return {
    classification: watched.classification ?? fallback,
    city: watched.city ?? "",
    territory: watched.territory ?? "",
    contactName: watched.contactName ?? "",
    contactEmail: watched.contactEmail ?? "",
    contactPhone: watched.contactPhone ?? "",
  };
}

function GovernanceConflictAlert({
  latest,
  loadingLatest,
  reviewError,
  onReview,
  onAdoptRevision,
}: {
  latest: OrganizationGovernance | null;
  loadingLatest: boolean;
  reviewError: string;
  onReview: () => void;
  onAdoptRevision: (revision: string) => void;
}) {
  return (
    <Alert>
      <AlertTitle>La ficha cambió mientras capturabas</AlertTitle>
      <AlertDescription className="space-y-4">
        <p>Tu captura se conserva. Revisa los datos guardados antes de volver a guardar.</p>
        {latest ? (
          <div className="space-y-4">
            <p className="font-medium">Datos guardados actualmente</p>
            <OrganizationGovernanceSummary data={latest} />
            <Button type="button" variant="outline" onClick={() => onAdoptRevision(latest.revision)}>
              Conservar mi captura y usar esta revisión
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" disabled={loadingLatest} onClick={onReview}>
            {loadingLatest ? "Consultando…" : "Revisar datos actuales"}
          </Button>
        )}
        {reviewError && <p role="alert">{reviewError}</p>}
      </AlertDescription>
    </Alert>
  );
}

export function OrganizationGovernanceEditor({
  initial, onClose, reload,
}: { initial: OrganizationGovernance; onClose: () => void; reload: () => Promise<OrganizationGovernance | undefined> }) {
  const mutation = useSetOrganizationGovernance();
  const form = useForm<OrganizationGovernanceInput>({
    resolver: typedZodResolver(organizationGovernanceInputSchema),
    defaultValues: governanceDefaults(initial),
  });
  const watched = useWatch({ control: form.control });
  const values = readWatchedFields(watched, initial.classification);
  const reason = watched.reason ?? "";
  const [conflict, setConflict] = useState(false);
  const [latest, setLatest] = useState<OrganizationGovernance | null>(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [reviewError, setReviewError] = useState("");
  async function review() {
    setLoadingLatest(true); setReviewError("");
    try {
      const data = await reload();
      if (!data) throw new Error("missing");
      setLatest(data);
    } catch (error) {
      notifyError({ error, title: "No se pudo consultar la ficha actual", phase: "query" });
      setReviewError("No se pudieron consultar los datos actuales. Tu captura se conserva.");
    }
    finally { setLoadingLatest(false); }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (conflict || mutation.isPending) return;
    await form.handleSubmit(
      async (data) => {
        try {
          await mutation.mutateAsync(data);
          onClose();
        } catch (error) {
          if (extractErrorDetails(error).status === 409 || /Los datos cambiaron/.test(error instanceof Error ? error.message : "")) {
            setConflict(true);
          }
        }
      },
      (errors) => {
        const first = Object.values(errors).find((item) => item?.message);
        notifyValidation({ message: first?.message ?? "Revisa los datos capturados" });
      },
    )(e);
  }
  const updateFields = (next: GovernanceFieldsValues) => {
    for (const key of GOVERNANCE_FIELD_KEYS) {
      if (next[key] !== values[key]) {
        form.setValue(key, next[key], { shouldDirty: true });
      }
    }
  };
  return <FormDialog open onOpenChange={(open) => { if (!open) onClose(); }}
    title="Datos de la empresa" description="Define el territorio, el contacto y la clasificación administrativa."
    width="2xl" isPending={mutation.isPending} isDirty={form.formState.isDirty && !mutation.isSuccess}>
      <form onSubmit={(e) => { void save(e); }} className="space-y-5">
        <OrganizationGovernanceFields
          values={values}
          reason={reason}
          disabled={mutation.isPending}
          onChange={updateFields}
          onReason={(next) => form.setValue("reason", next, { shouldDirty: true })}
        />
        {conflict && (
          <GovernanceConflictAlert
            latest={latest}
            loadingLatest={loadingLatest}
            reviewError={reviewError}
            onReview={() => { void review(); }}
            onAdoptRevision={(rev) => {
              form.setValue("revision", rev, { shouldDirty: false });
              setConflict(false);
              setLatest(null);
            }}
          />
        )}
        <FormDialogFooter className="gap-2">
          <FormDialogCancelButton disabled={mutation.isPending} onCancel={onClose} />
          <Button type="submit" disabled={mutation.isPending || conflict}>{mutation.isPending ? "Guardando…" : "Guardar datos"}</Button>
        </FormDialogFooter>
      </form>
  </FormDialog>;
}
