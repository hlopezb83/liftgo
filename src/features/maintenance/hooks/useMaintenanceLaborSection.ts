import { useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useConfirm } from "@/components/feedback/useConfirm";
import { typedZodResolver } from "@/lib/forms/zodResolver";
import { sumMoney } from "@/lib/money";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import {
  useMaintenanceLabor,
  useAddMaintenanceLabor,
  useDeleteMaintenanceLabor,
} from "./useMaintenanceLabor";
import { useActiveMechanics } from "./useMechanics";
import type { LaborDraftState } from "./useLaborDraftGuard";

const laborSchema = z.object({
  mechanicId: z.string().min(1, "Selecciona un mecánico"),
  hours: z
    .string()
    .refine((value) => {
      const n = Number(value);
      return value.trim() !== "" && Number.isFinite(n) && n > 0;
    }, "Horas debe ser mayor a 0"),
  hourlyRate: z
    .string()
    .refine((value) => {
      const n = Number(value);
      return Number.isFinite(n) && n >= 0;
    }, "Tarifa inválida"),
  notes: z.string(),
});

type LaborFormValues = z.infer<typeof laborSchema>;

const DEFAULT_LABOR_VALUES: LaborFormValues = {
  mechanicId: "",
  hours: "",
  hourlyRate: "",
  notes: "",
};

function mechanicsAvailability(mechanics: ReturnType<typeof useActiveMechanics>) {
  const empty = mechanics.isSuccess && mechanics.data.length === 0;
  return { empty, unavailable: mechanics.isLoading || mechanics.isError || empty };
}

function captureQueriesUnavailable(labor: ReturnType<typeof useMaintenanceLabor>, mechanicsUnavailable: boolean) {
  return labor.isLoading || labor.isError || mechanicsUnavailable;
}

/**
 * Encapsula queries, mutaciones, confirmación y estado de captura para `MaintenanceLaborSection`.
 */
export function useMaintenanceLaborSection(
  maintenanceLogId: string,
  readOnly: boolean,
  onDraftChange?: (state: LaborDraftState) => void,
) {
  const mechanicsQuery = useActiveMechanics();
  const laborQuery = useMaintenanceLabor(maintenanceLogId);
  const addLabor = useAddMaintenanceLabor();
  const deleteLabor = useDeleteMaintenanceLabor();
  const confirm = useConfirm();

  const hoursRef = useRef<HTMLInputElement>(null);
  const form = useForm<LaborFormValues>({
    resolver: typedZodResolver(laborSchema),
    defaultValues: DEFAULT_LABOR_VALUES,
    shouldFocusError: false,
  });
  const [mechanicId = "", hours = "", hourlyRate = "", notes = ""] = useWatch({
    control: form.control,
    name: ["mechanicId", "hours", "hourlyRate", "notes"],
  });
  const hoursInvalid = Boolean(form.formState.errors.hours);

  const dirty = !readOnly && [mechanicId, hours, hourlyRate, notes].some(Boolean);
  useEffect(() => {
    onDraftChange?.({ dirty, pending: addLabor.isPending });
  }, [dirty, addLabor.isPending, onDraftChange]);

  const labor = laborQuery.data ?? [];
  const laborTotal = sumMoney(labor.map((l) => Number(l.total_cost ?? 0)));
  const { empty: mechanicsEmpty, unavailable: mechanicsUnavailable } = mechanicsAvailability(mechanicsQuery);
  const captureBlocked = captureQueriesUnavailable(laborQuery, mechanicsUnavailable);

  const onHoursChange = (value: string) => {
    form.setValue("hours", value);
    if (Number.isFinite(Number(value)) && Number(value) > 0) {
      form.clearErrors("hours");
    }
  };

  const handleAdd = () => {
    if (readOnly || addLabor.isPending || captureBlocked) return;
    void form.handleSubmit(
      (values) => {
        addLabor.mutate(
          {
            maintenance_log_id: maintenanceLogId,
            mechanic_id: values.mechanicId,
            hours: Number(values.hours),
            hourly_rate: Number(values.hourlyRate),
            notes: values.notes.trim() || null,
          },
          {
            onSuccess: () => {
              notifySuccess("Mano de obra registrada");
              form.reset(DEFAULT_LABOR_VALUES);
            },
          },
        );
      },
      (errors) => {
        if (errors.mechanicId) {
          notifyValidation({ message: errors.mechanicId.message ?? "Selecciona un mecánico" });
          return;
        }
        if (errors.hours) {
          hoursRef.current?.focus();
          notifyValidation({ message: errors.hours.message ?? "Horas debe ser mayor a 0" });
          return;
        }
        if (errors.hourlyRate) {
          notifyValidation({ message: errors.hourlyRate.message ?? "Tarifa inválida" });
        }
      },
    )();
  };

  const handleDelete = async (id: string) => {
    if (readOnly || deleteLabor.isPending || laborQuery.isError || laborQuery.isLoading) return;
    const ok = await confirm({
      title: "¿Eliminar mano de obra?",
      description: "El costo asociado se retirará del total del servicio. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    deleteLabor.mutate(id, { onSuccess: () => notifySuccess("Registro eliminado") });
  };

  return {
    mechanicsQuery,
    mechanics: mechanicsQuery.data ?? [],
    laborQuery,
    labor,
    isLoading: laborQuery.isLoading,
    laborTotal,
    mechanicsEmpty,
    mechanicsUnavailable,
    captureBlocked,
    isAdding: addLabor.isPending,
    isDeleting: deleteLabor.isPending,
    mechanicId,
    setMechanicId: (value: string) => form.setValue("mechanicId", value),
    hours,
    hoursInvalid,
    hoursRef,
    onHoursChange,
    hourlyRate,
    setHourlyRate: (value: string) => form.setValue("hourlyRate", value),
    notes,
    setNotes: (value: string) => form.setValue("notes", value),
    handleAdd,
    handleDelete,
  };
}
