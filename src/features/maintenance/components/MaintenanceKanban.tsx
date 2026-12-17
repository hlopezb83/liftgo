import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useRef, useState } from "react";
import { MaintenanceIcon, ClockIcon, WaitingPartsIcon, SuccessIcon } from "@/components/icons";
import { useMaintenanceKanban } from "../hooks/useMaintenanceKanban";
import { type MaintenanceLog } from "../hooks/useMaintenanceLogs";
import { MAINTENANCE_WORK_STATUS_LABELS, MAINTENANCE_WORK_STATUSES } from "../lib/constants";
import { canModifyMaintenance } from "../lib/maintenanceAccess";
import { CloseWorkOrderDialog } from "./CloseWorkOrderDialog";
import { KanbanMaintenanceDetailSheet } from "./kanban/KanbanMaintenanceDetailSheet";
import { MaintenanceKanbanCard } from "./kanban/MaintenanceKanbanCard";
import { MaintenanceKanbanColumn } from "./kanban/MaintenanceKanbanColumn";

const COLUMN_CONFIG: Record<string, { icon: typeof MaintenanceIcon; color: string; bg: string; border: string }> = {
  pending: { icon: ClockIcon, color: "text-warning", bg: "bg-warning/10", border: "border-warning/30" },
  in_progress: { icon: MaintenanceIcon, color: "text-info", bg: "bg-info/10", border: "border-info/30" },
  waiting_parts: { icon: WaitingPartsIcon, color: "text-warning", bg: "bg-warning/10", border: "border-warning/30" },
  completed: { icon: SuccessIcon, color: "text-success", bg: "bg-success/10", border: "border-success/30" },
};

interface Props {
  logs: (MaintenanceLog & { forklift_name: string })[];
  /** R9-21: vista actualmente visible (activos vs. archivados) en `MaintenancePage`,
   * para que el optimistic update patchee exactamente esa query key. */
  archived?: boolean;
  canWrite: boolean;
}

export function MaintenanceKanban({ logs, archived = false, canWrite }: Props) {
  const [selectedLog, setSelectedLog] = useState<(MaintenanceLog & { forklift_name: string }) | null>(null);
  const detailTriggerRef = useRef<HTMLButtonElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const { onDragEnd, pendingCloseId, clearPendingClose } = useMaintenanceKanban(archived, canWrite);
  const closeCandidate = pendingCloseId ? logs.find((l) => l.id === pendingCloseId) ?? null : null;
  const pendingCloseLog = canModifyMaintenance(closeCandidate, canWrite) ? closeCandidate : null;


  const sensors = useSensors(
    // R7-FE-08a (N7-MOV-09): distance 4 activaba drag en gestos verticales de
    // scroll; 8px distingue la intención sin estorbar el drag real.
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const columns = MAINTENANCE_WORK_STATUSES.map((status) => ({
    id: status,
    label: MAINTENANCE_WORK_STATUS_LABELS[status],
    items: logs.filter((l) => {
      const bucket = l.work_status === "scheduled" ? "pending" : (l.work_status || "pending");
      return bucket === status;
    }),
    ...COLUMN_CONFIG[status],
  }));

  const currentLog = selectedLog
    ? logs.find((l) => l.id === selectedLog.id) ?? null
    : null;

  const activeLog = activeId ? logs.find((l) => l.id === activeId) ?? null : null;

  const handleDragStart = (event: DragStartEvent) => {
    const log = logs.find((l) => l.id === String(event.active.id));
    if (canModifyMaintenance(log, canWrite)) setActiveId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    onDragEnd(event);
  };

  return (
    <>
      <DndContext
        sensors={canWrite ? sensors : []}
        collisionDetection={closestCorners}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {columns.map((col) => (
            <MaintenanceKanbanColumn
              key={col.id}
              id={col.id}
              label={col.label}
              icon={col.icon}
              color={col.color}
              bg={col.bg}
              border={col.border}
              items={col.items}
              canWrite={canWrite}
              onSelectLog={(log, trigger) => {
                detailTriggerRef.current = trigger;
                setSelectedLog(log);
              }}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeLog ? (
            <div className="shadow-lg rotate-1">
              <MaintenanceKanbanCard log={activeLog} isDragging />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <KanbanMaintenanceDetailSheet
        log={currentLog}
        canWrite={canWrite}
        onClose={() => setSelectedLog(null)}
        onCloseAutoFocus={(event) => {
          const trigger = detailTriggerRef.current;
          if (trigger?.isConnected) {
            event.preventDefault();
            trigger.focus();
          }
        }}
      />

      <CloseWorkOrderDialog
        open={!!pendingCloseLog}
        onOpenChange={(v: boolean) => { if (!v) clearPendingClose(); }}
        log={pendingCloseLog}
        onCancel={clearPendingClose}
        onClosed={clearPendingClose}
      />

    </>
  );
}
