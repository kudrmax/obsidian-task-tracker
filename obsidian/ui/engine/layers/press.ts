import { type MouseEvent, type PointerEvent, useRef } from "react";
import { useScreenApi } from "../store";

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

/**
 * The screen's presses beside what is open, read in one place by the parts they land on: any touch lets the found task's
 * ring go (F256); a press beside the cards and the layers lets the ⌘-picked cards go (F145, Select tasks keeps them); a
 * finger's tap beside the field ends the typing and does only that (the audit's 17, as the menu's backdrop does, Decision
 * 74: the text is written and the card tapped opens no menu; a scroll is no tap); a click beside the calendar's blocks and
 * the layers lets the selected task go (F102). What a layer itself closes on is its own `useDismiss`'s (`layer.tsx`).
 */
export function useScreenPresses(): { readonly onPointerDownCapture: (event: PointerEvent) => void; readonly onClickCapture: (event: MouseEvent) => void; readonly onClick: (event: MouseEvent) => void } {
	const api = useScreenApi();
	const ending = useRef(false);
	return {
		onPointerDownCapture: (event) => {
			const s = api.getState();
			s.touched();
			if (!pressedOn(event.target, "task", "layer", "field")) s.pressedBeside();
			ending.current = event.pointerType === "touch" && api.getState().entry !== null && !pressedOn(event.target, "field");
		},
		onClickCapture: (event) => {
			if (!ending.current) return;
			ending.current = false;
			event.stopPropagation();
			const s = api.getState();
			if (s.entry && !s.entry.stack) s.commitEntry(s.entryText, false);
		},
		onClick: (event) => {
			if (!pressedOn(event.target, "block", "layer", "field")) api.getState().select(null);
		},
	};
}
