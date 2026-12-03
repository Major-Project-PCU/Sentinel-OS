import type { KeyboardEvent } from "react";

/** The focusable control that represents a row (the name button). */
const ROW_CONTROL = "tbody tr .pm-name";

/**
 * Arrow keys, Home and End move between table rows. Attach to the element
 * that wraps the table. Each row's name button is its single Tab stop, so a
 * keyboard user tabs into the table once and arrows through it.
 *
 * With `selectOnMove`, moving also activates the row (opening its details),
 * like a list view. Leave it off where activating a row leaves the page.
 */
export function onRowKeyDown(e: KeyboardEvent<HTMLElement>, selectOnMove: boolean) {
  const target = e.target as HTMLElement;
  if (!target.matches(ROW_CONTROL)) return;

  const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(ROW_CONTROL));
  const index = controls.indexOf(target);
  if (index === -1) return;

  let next: number;
  switch (e.key) {
    case "ArrowDown":
      next = Math.min(controls.length - 1, index + 1);
      break;
    case "ArrowUp":
      next = Math.max(0, index - 1);
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = controls.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  if (next === index) return;

  const control = controls[next];
  control.focus();
  control.scrollIntoView({ block: "nearest" });
  if (selectOnMove) control.click();
}

/**
 * Roving tab stop: only one row control is in the Tab order. That is the
 * selected row when it is visible, otherwise the first row.
 */
export function rovingTab(isSelected: boolean, index: number, selectionVisible: boolean): 0 | -1 {
  if (selectionVisible) return isSelected ? 0 : -1;
  return index === 0 ? 0 : -1;
}
