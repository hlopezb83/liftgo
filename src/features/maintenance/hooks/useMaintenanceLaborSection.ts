import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/feedback/useConfirm";
import { sumMoney } from "@/lib/money";
import { notifySuccess, notifyValidation } from "@/lib/ui/appFeedback";
import {
  useMaintenanceLabor,
  useAddMaintenanceLabor,
  useDeleteMaintenanceLabor,
} from "./useMaintenanceLabor";
import { useActiveMechanics } from "./useMechanics";
import type { LaborDraftState } from "./useLaborDraftGuard";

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

  const [mechanicId, setMechanicId] = useState("");
  const [hours, setHours] = useState("");
  const [hoursInvalid, setHoursInvalid] = useState(false);
  const hoursRef = useRef<HTMLInputElement>(null);
  const [hourlyRate, setHourlyRate] = useState("");
  const [notes, setNotes] = useState("");

  const dirty = !readOnly && [mechanicId, hours, hourlyRate, notes].some(Boolean);
  useEffect(() => {
    onDraftChange?.({ dirty, pending: addLabor.isPending });
  }, [dirty, addLabor.isPending, onDraftChange]);

  const labor = laborQuery.data ?? [];
  const laborTotal = sumMoney(labor.map((l) => Number(l.total_cost ?? 0)));
  const { empty: mechanicsEmpty, unavailable: mechanicsUnavailable } = mechanicsAvailability(mechanicsQuery);
  const captureBlocked = captureQueriesUnavailable(laborQuery, mechanicsUnavailable);

  const onHoursChange = (value: string) => {
    setHours(value);
    if (Number.isFinite(Number(value)) && Number(value) > 0) setHoursInvalid(false);
  };

  const handleAdd = () => {
    if (readOnly || addLabor.isPending || captureBlocked) return;
    const h = Number(hours);
    const r = Number(hourlyRate);
    if (!mechanicId) return notifyValidation({ message: "Selecciona un mecánico" });
    if (!Number.isFinite(h) || h <= 0) {
      setHoursInvalid(true);
      hoursRef.current?.focus();
      return notifyValidation({ message: "Horas debe ser mayor a 0" });
    }
    if (!Number.isFinite(r) || r < 0) return notifyValidation({ message: "Tarifa inválida" });
    addLabor.mutate(
      {
        maintenance_log_id: maintenanceLogId,
        mechanic_id: mechanicId,
        hours: h,
        hourly_rate: r,
        notes: notes.trim() || null,
      },
      {
        onSuccess: () => {
          notifySuccess("Mano de obra registrada");
          setMechanicId("");
          setHours("");
          setHoursInvalid(false);
          setHourlyRate("");
          setNotes("");
        },
      },
    );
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
    setMechanicId,
    hours,
    hoursInvalid,
    hoursRef,
    onHoursChange,
    hourlyRate,
    setHourlyRate,
    notes,
    setNotes,
    handleAdd,
    handleDelete,
  };
}
