import { lazy, Suspense, useId, useState } from "react";
import { dateMatchModifiers, type Matcher } from "react-day-picker";
import { DateHintNote } from "@/components/forms/DateHintNote";
import { DatePickerDialogShell } from "@/components/forms/DatePickerDialogShell";
import { MaskedDateInput } from "@/components/forms/MaskedDateInput";
import { CalendarIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMtyCalendarDate } from "@/lib/date/mtyCalendarDate";
import { cn, nowMty } from "@/lib/utils";
import { RequiredMark } from "./RequiredMark";

const LazyCalendar = lazy(() =>
  import("@/components/ui/calendar").then((m) => ({ default: m.Calendar })),
);

const SHORTCUTS_HINT = "Atajos: H = hoy · + / − ajustan el segmento · ← → cambian de segmento";


interface DatePickerFieldProps {
  label: string;
  date?: Date;
  onSelect: (d?: Date) => void;
  placeholder?: string;
  description?: string;
  required?: boolean;
  invalidateOnPartial?: boolean;
  onInvalidInput?: () => void;
  error?: string;
  disabled?: Matcher | Matcher[];
  disabledDateMessage?: (date: Date) => string | null;
  captionLayout?: "label" | "dropdown" | "dropdown-months" | "dropdown-years";
  startMonth?: Date;
  endMonth?: Date;
}

const normalize = (d?: Date) =>
  d ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : undefined;

export function DatePickerField({
  label,
  date,
  onSelect,
  placeholder = "Seleccionar fecha",
  description,
  required,
  invalidateOnPartial,
  onInvalidInput,
  error,
  disabled,
  disabledDateMessage,
  captionLayout,
  startMonth,
  endMonth,
}: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const [localDate, setLocalDate] = useState<Date | undefined>(date);
  const [calendarMonth, setCalendarMonth] = useState<Date>(date ?? nowMty());
  const [inputRevision, setInputRevision] = useState(0);
  const fieldId = useId();
  const noteId = `${fieldId}-note`;
  const descriptionId = `${fieldId}-description`;
  const describedBy = description ? `${noteId} ${descriptionId}` : noteId;

  // §3.3 auditoría v2: mismo criterio de bloqueo para calendario y teclado.
  const isDateDisabled = disabled
    ? (d: Date) => dateMatchModifiers(d, disabled)
    : undefined;


  // React-blessed pattern: sync local state con la prop cuando abre el modal.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setLocalDate(date);
      setCalendarMonth(date ?? nowMty());
    }
  }

  // GUI-FE-07: fecha calendario → formatear por componentes locales
  // (toZonedTime corría el día fuera de TZ Monterrey).
  const liveLabel = localDate ? formatMtyCalendarDate(localDate) : "Selecciona una fecha";

  const handleApply = () => {
    onSelect(normalize(localDate));
    // Aplicar también corrige una captura inválida si se elige el mismo día.
    setInputRevision((revision) => revision + 1);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId}>
        {label}
        {required && <RequiredMark />}
      </Label>
      <Dialog open={open} onOpenChange={setOpen}>
        <div className="flex items-start gap-2">
          <div className="flex-1 space-y-1">
            {/* Captura rápida con teclado numérico (DD/MM/AAAA). */}
            <MaskedDateInput
              key={inputRevision}
              id={fieldId}
              value={date}
              onChange={(d) => onSelect(normalize(d))}
              invalidateOnPartial={invalidateOnPartial}
              onInvalidInput={onInvalidInput}
              today={nowMty()}
              placeholder={placeholder === "Seleccionar fecha" ? undefined : placeholder}
              // §3.3: el teclado respeta el mismo matcher que el calendario.
              isDateDisabled={isDateDisabled}
              disabledDateMessage={disabledDateMessage}
              aria-describedby={describedBy}
              className="w-full"
              errorMessage={error}
            />
          </div>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={SHORTCUTS_HINT}
              aria-label={`Abrir calendario de ${label.replace(/\s*\*\s*$/, "")}`}
              className={cn("shrink-0 max-md:h-11 max-md:w-11", !date && "text-muted-foreground")}
            >
              <CalendarIcon className="h-4 w-4" />
            </Button>
          </DialogTrigger>
        </div>

        <DatePickerDialogShell
          title={label}
          liveLabel={liveLabel}
          canClear={!!localDate}
          canApply={!required || !!localDate}
          onClear={() => setLocalDate(undefined)}
          onCancel={() => setOpen(false)}
          onApply={handleApply}
        >
          <Suspense fallback={<Skeleton className="h-[290px] w-[280px]" />}>
            <LazyCalendar
              mode="single"
              selected={localDate}
              month={calendarMonth}
              onMonthChange={setCalendarMonth}
              onSelect={(d) => setLocalDate(normalize(d))}
              disabled={disabled}
              captionLayout={captionLayout}
              startMonth={startMonth}
              endMonth={endMonth}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- El calendario vive dentro de un Dialog modal; auto-focus dirige al teclado al control principal al abrir.
              autoFocus
              className="pointer-events-auto"
            />
          </Suspense>
        </DatePickerDialogShell>
      </Dialog>
      <DateHintNote date={date} id={noteId} />
      {description && <p id={descriptionId} className="text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}
