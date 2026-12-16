import { lazy, Suspense, useId, useState } from "react";
import { MaskedDateInput } from "@/components/forms/MaskedDateInput";
import { CalendarIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile, useIsTabletOrBelow } from "@/hooks/use-mobile";
import { formatMtyCalendarDate } from "@/lib/date/mtyCalendarDate";
import { nowMty } from "@/lib/utils";
import { isPartialRange, nextRangeState, normalizeRange } from "./dateRangeState";
import { RequiredMark } from "./RequiredMark";
import type { DateRange } from "react-day-picker";

const LazyCalendar = lazy(() =>
  import("@/components/ui/calendar").then((m) => ({ default: m.Calendar })),
);

interface DateRangePickerFieldProps {
  label: string;
  dateRange?: DateRange;
  onSelect: (range?: DateRange) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  fromError?: string;
  toError?: string;
  fromId?: string;
  toId?: string;
  helperText?: string;
}




function formatRangeLabel(range: DateRange | undefined, empty: string, partialSuffix: string): string {
  if (!range?.from) return empty;
  // GUI-FE-07: fechas calendario por componentes locales (sin toZonedTime).
  const from = formatMtyCalendarDate(range.from);
  // R10-FE-02b: `from == to` sigue siendo selección parcial.
  if (isPartialRange(range)) return `${from} — ${partialSuffix}`;
  const to = formatMtyCalendarDate(range.to);
  return `${from} — ${to}`;
}

function RangeFieldHeading({
  label, required, isMobile, fieldName, triggerLabel,
}: {
  label: string;
  required?: boolean;
  isMobile: boolean;
  fieldName: string;
  triggerLabel: string;
}) {
  if (!label.trim() && !isMobile) return null;
  return (
    <div className="flex items-center justify-between gap-2 sm:block">
      {label.trim() && <Label>{label}{required && <RequiredMark />}</Label>}
      {isMobile && (
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            title={triggerLabel}
            aria-label={`Abrir calendario de ${fieldName}`}
            className="h-11 w-11 shrink-0"
          >
            <CalendarIcon className="h-4 w-4" />
          </Button>
        </DialogTrigger>
      )}
    </div>
  );
}


function DateRangeFooter({
  localRange,
  required,
  onClear,
  onCancel,
  onApply,
}: {
  localRange?: DateRange;
  required?: boolean;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  const canApply = (!!localRange?.from && !!localRange?.to) || (!required && !localRange?.from && !localRange?.to);
  return (
    <DialogFooter className="px-4 py-3 border-t flex-row flex-wrap justify-between sm:px-5 sm:justify-between gap-2 max-md:[&_button]:min-h-11">
      <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={!localRange?.from && !localRange?.to}>
        Limpiar
      </Button>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        {/* R10-FE-02: Aplicar explícito — cubre rangos de un día (from==to)
            que ya no se auto-aplican, y da salida clara en móvil. */}
        <Button type="button" size="sm" onClick={onApply} disabled={!canApply}>
          Aplicar
        </Button>
      </div>
    </DialogFooter>
  );
}

export function DateRangePickerField({
  label,
  dateRange,
  onSelect,
  placeholder = "Seleccionar fechas",
  required,
  error,
  fromError,
  toError,
  fromId,
  toId,
  helperText,
}: DateRangePickerFieldProps) {
  const descriptionId = useId();
  const describedBy = helperText && !error ? descriptionId : undefined;
  const isMobile = useIsMobile();
  const isTabletOrBelow = useIsTabletOrBelow();
  const [open, setOpen] = useState(false);
  const [localRange, setLocalRange] = useState<DateRange | undefined>(dateRange);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setLocalRange(dateRange);
  }

  const triggerLabel = formatRangeLabel(dateRange, placeholder, "…");
  const liveLabel = localRange?.from
    ? formatRangeLabel(localRange, "", "selecciona fin")
    : "Selecciona la fecha de inicio";

  // R9-P2: auto-aplicar en cuanto el rango queda completo.
  const applyRange = (range?: DateRange) => {
    onSelect(normalizeRange(range));
    setOpen(false);
  };

  // V26-03: sin etiqueta visible los nombres accesibles quedaban en
  // " — inicio" / " — fin" / "Abrir calendario de ". `fieldName` garantiza un
  // nombre completo aunque el consumidor no pase label.
  const fieldName = label.replace(/\s*\*\s*$/, "").trim() || "Rango de fechas";

  return (
    <div className="space-y-1.5">
      <Dialog open={open} onOpenChange={setOpen}>
        <RangeFieldHeading
          label={label}
          required={required}
          isMobile={isMobile}
          fieldName={fieldName}
          triggerLabel={triggerLabel}
        />
        {/* En móvil ambos campos conservan el mismo ancho; el botón queda
            junto a la etiqueta y no se estira a la altura de dos filas. */}
        <div className="grid grid-cols-1 gap-2 sm:flex sm:items-start">
          <div className="min-w-0 sm:flex-1">
            <MaskedDateInput
              id={fromId}
              value={dateRange?.from}
              onChange={(d) => onSelect(normalizeRange({ from: d, to: dateRange?.to }))}
              today={nowMty()}
              aria-label={`${fieldName} — inicio`}
              aria-describedby={describedBy}
              errorMessage={fromError}
              className="min-w-0"
            />
          </div>
          <span className="hidden pt-2 text-muted-foreground sm:block">—</span>
          <div className="min-w-0 sm:flex-1">
            <MaskedDateInput
              id={toId}
              value={dateRange?.to}
              onChange={(d) => onSelect(normalizeRange({ from: dateRange?.from, to: d }))}
              today={nowMty()}
              aria-label={`${fieldName} — fin`}
              aria-describedby={describedBy}
              errorMessage={toError ?? error}
              className="min-w-0"
            />
          </div>
          {!isMobile && <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={triggerLabel}
              aria-label={`Abrir calendario de ${fieldName}`}
              className="h-10 shrink-0"
            >
              <CalendarIcon className="h-4 w-4" />
            </Button>
          </DialogTrigger>}
        </div>

        <RangeDialogBody
          label={fieldName}
          liveLabel={liveLabel}
          localRange={localRange}
          required={required}
          singleMonth={isTabletOrBelow}
          onCalendarSelect={(r) => {
            const { range, apply } = nextRangeState(localRange, r);
            setLocalRange(range);
            if (apply) applyRange(range);
          }}

          onClear={() => setLocalRange(undefined)}
          onCancel={() => setOpen(false)}
          onApply={() => applyRange(localRange)}
        />
      </Dialog>
      {!error && helperText ? <p id={descriptionId} className="text-xs text-muted-foreground">{helperText}</p> : null}
    </div>
  );
}

function RangeDialogBody({
  label,
  liveLabel,
  localRange,
  required,
  singleMonth,
  onCalendarSelect,
  onClear,
  onCancel,
  onApply,
}: {
  label: string;
  liveLabel: string;
  localRange?: DateRange;
  required?: boolean;
  singleMonth: boolean;
  onCalendarSelect: (r?: DateRange) => void;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  const months = singleMonth ? 1 : 2;
  return (
    // El ancho se fija (no `max-w-fit`) para que el diálogo no se re-centre
    // al cambiar la etiqueta viva: el reflow provocaba clics inestables.
    // V26-05: `min-w-[22rem]` (352px) ganaba a `max-w-[95vw]` y a 320px el
    // diálogo se salía de pantalla. El mínimo ahora está acotado al viewport.
    <DialogContent className="w-[calc(100vw-2rem)] max-w-[22rem] lg:max-w-[36rem] p-0 gap-0">
      <DialogHeader className="px-4 pt-5 pb-3 border-b sm:px-5">
        <DialogTitle className="text-base">{label.replace(/\s*\*\s*$/, "")}</DialogTitle>
        <DialogDescription aria-live="polite" className="text-sm text-muted-foreground font-mono mt-1 h-5 whitespace-nowrap overflow-hidden text-ellipsis">
          {liveLabel}
        </DialogDescription>

      </DialogHeader>
      <div className="p-2 sm:p-3 overflow-x-auto">
        <Suspense fallback={<Skeleton className="h-[290px] w-[280px]" />}>
          <LazyCalendar
            mode="range"
            selected={localRange}
            defaultMonth={localRange?.from ?? nowMty()}
            onSelect={onCalendarSelect}
            // R12-FE-03 (P2 r11): con un rango ya completo, el siguiente clic
            // reinicia la selección (rdp v10 fusionaba con el `from` viejo).
            resetOnSelect
            numberOfMonths={months}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- El calendario vive dentro de un Dialog modal; auto-focus dirige el teclado al control principal al abrir.
            autoFocus
            className="pointer-events-auto"
          />
        </Suspense>
      </div>
      <DateRangeFooter
        localRange={localRange}
        required={required}
        onClear={onClear}
        onCancel={onCancel}
        onApply={onApply}
      />
    </DialogContent>
  );
}
