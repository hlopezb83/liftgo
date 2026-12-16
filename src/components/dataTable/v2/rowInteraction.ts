import type { MouseEvent } from "react";

/** Pointer convenience must never consume an embedded control's own action. */
function canActivateTableRow(event: MouseEvent<HTMLTableRowElement>): boolean {
  if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  const target = event.target;
  return target instanceof Element && !target.closest(
    'a, button, input, select, textarea, label, summary, [role="button"], [role="checkbox"], [role="switch"], [role="combobox"], [role="menuitem"], [contenteditable="true"]',
  );
}

export function buildRowHandlers<T>(
  item: T,
  {
    onRowClick,
    onRowHover,
    armHover,
    disarmHover,
  }: {
    onRowClick?: (item: T) => void;
    onRowHover?: (item: T) => void;
    armHover: (item: T) => void;
    disarmHover: () => void;
  },
) {
  const clickHandlers = onRowClick
    ? {
        onClick: (event: MouseEvent<HTMLTableRowElement>) => {
          if (canActivateTableRow(event)) onRowClick(item);
        },
      }
    : {};
  const hoverHandlers = onRowHover
    ? {
        onMouseEnter: () => armHover(item),
        onMouseLeave: disarmHover,
        onFocus: () => armHover(item),
        onBlur: disarmHover,
      }
    : {};
  return { ...clickHandlers, ...hoverHandlers };
}
