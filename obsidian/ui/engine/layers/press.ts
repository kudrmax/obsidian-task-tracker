/**
 * What a press on the screen lands on (issue #50): each part marks itself where it is drawn, and the screen asks here, in
 * one place, never by a part's CSS classes. A layer's own elements are marked by the layer owner (`layer.tsx`, `Pinned`):
 * a menu, a popover, a sheet, their backdrop and copies, a selected task's dots.
 * - `layer`: a menu, a popover, a sheet, their backdrop, the copies over it, a selected task's dots;
 * - `field`: the field typed in, its bar and the bar's panels: a press there keeps the typing going;
 * - `task`: a task's card in a list, a carried plate: a press there keeps the ⌘-picked cards (F145);
 * - `block`: a task's block on the calendar: a press there keeps its selection, or selects it (F102).
 */
export type PressPart = "layer" | "field" | "task" | "block";

const ATTRIBUTE = "data-press";

/** The mark a part's element carries. */
export const pressMark = (part: PressPart): { readonly [ATTRIBUTE]: PressPart } => ({ [ATTRIBUTE]: part });

/** Whether `target` lies in an element marked as one of `parts` (an element of a pop-out window's own document too, so not by `instanceof`). */
export function pressedOn(target: EventTarget | null, ...parts: readonly PressPart[]): boolean {
	const element = target as Element | null;
	return typeof element?.closest === "function" && parts.some((part) => element.closest(`[${ATTRIBUTE}="${part}"]`) !== null);
}
