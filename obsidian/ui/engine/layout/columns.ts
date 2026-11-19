import { DESIGN, LAYOUT } from "../../design";

/**
 * Where the ribbon's columns stand (docs/plugin/screen.md, «Лента колонок»): a window two columns wide over a strip of
 * Inbox (over Backlog), Soon, the day's list and the day's calendar, standing at one of three stops. The plugin's rules,
 * carried into the engine (the core's `listWidths`, `dividerAt`, `stepFunnel`; the plugin's `edgeGive`), which imports
 * nothing from the core. Sizes are CSS: the layout hands the stylesheet the two numbers of `ribbonFrame`, and the rules
 * lay the columns out from them and the window's own width.
 */

/** Where the ribbon stands: Inbox–Soon, Soon–the day, the day–its calendar. */
export type Stop = "inbox" | "soon" | "calendar";
export const STOPS: readonly Stop[] = ["inbox", "soon", "calendar"];

/** A stop's place on the strip, in steps from Inbox: what the ribbon's position is measured in. */
export const placeOf = (stop: Stop): number => STOPS.indexOf(stop);

/**
 * What a step from `stop` leads to, back (-1) or on (1): the next stop, a day (the calendar on: the next day; back from a
 * day that is not today: the day before; from today: Soon), or nothing before Inbox (the core's `stepFunnel`).
 */
export function stepFrom(stop: Stop, isToday: boolean, shift: -1 | 1): { readonly kind: "stop"; readonly stop: Stop } | { readonly kind: "day" } | null {
	if (stop === "calendar" && (shift > 0 || !isToday)) return { kind: "day" };
	const at = placeOf(stop) + shift;
	return at >= 0 && at < STOPS.length ? { kind: "stop", stop: STOPS[at] } : null;
}

/**
 * The strip drawn at `at` (places from Inbox, any share between two, under 0 past Inbox's edge): how far it is shifted, in
 * places, and how far the day's list has turned from a half column into the list beside the calendar (0 to 1). At Inbox
 * and at Soon the two columns split the window in half; the divider sets the day list against the calendar at the
 * calendar only (CLAUDE.md, «Behaviours Max had to ask for twice»): between Soon and the calendar the day's list goes from
 * the one width to the other with the strip, as the plugin's strip carries every column's width with it.
 */
export function ribbonFrame(at: number): { readonly shift: number; readonly dayList: number } {
	const shift = Math.min(at, placeOf("calendar"));
	return { shift, dayList: Math.min(1, Math.max(0, shift - placeOf("soon"))) };
}

/** How far the strip travels from one stop to the next: half the window and the divider (a half column and its rule). */
export const stopDistance = (viewWidth: number): number => (viewWidth + DESIGN.dividerWidth) / 2;

/**
 * Past the row's end the screen gives a little, less and less the further it is drawn, never a whole width (the plugin's
 * `edgeGive`).
 */
export function edgeGive(dx: number, width: number): number {
	if (width <= 0) return 0;
	return Math.sign(dx) * width * (1 - 1 / ((Math.abs(dx) * LAYOUT.swipeEdgeGive) / width + 1));
}

/** The day list's width beside the calendar, every number in the window's px (the core's `ListWidths`). */
export interface ListWidths {
	/** The width the list is drawn at: its share of the columns' width, within `min` and `max`. */
	readonly width: number;
	/** How narrow and how wide a drag of the divider may make it. */
	readonly min: number;
	readonly max: number;
	/** The width that puts the divider's line in the middle of the window. */
	readonly center: number;
}

/**
 * The day list beside the calendar, as `share` of the width the two columns split (the window less the divider): on a
 * phone within the design's bounds; a wider window lets it grow until the calendar is as narrow as the list may be (the
 * core's `listWidths`). The stylesheet draws the same from `--tc-list-share`.
 */
export function listWidths(share: number, viewWidth: number): ListWidths {
	const columns = viewWidth - DESIGN.dividerWidth;
	const max = Math.max(DESIGN.listMax, columns - DESIGN.listMin);
	return { width: Math.min(max, Math.max(DESIGN.listMin, share * columns)), min: DESIGN.listMin, max, center: columns / 2 };
}

/** The share of the columns' width a list `width` wide takes: what a divider let go at `width` keeps. */
export const listShareOf = (width: number, viewWidth: number): number => width / (viewWidth - DESIGN.dividerWidth);

/** The share the day list starts at on a device that kept none: half, the divider in the middle (the plugin's `listShare`). */
export const DEFAULT_SHARE = 0.5;

/** How a drag of the divider holds to the middle: brought within `distance` of it slower than `slowSpeed` px per ms. */
export const DIVIDER_SNAP = { distance: 8, slowSpeed: LAYOUT.slowSpeed } as const;

/** Where a dragged divider stands: the width the list is drawn at, and whether it holds to the middle there. */
export interface DividerStop {
	readonly width: number;
	readonly snapped: boolean;
}

/**
 * The divider dragged to make the list `wanted` wide, the finger moving at `speed` px per ms: brought slowly near the
 * middle, it holds to it (when the bounds reach it); else it stands where the finger asks, whole, within the bounds (the
 * core's `dividerAt`). The haptic tap comes as `snapped` turns on.
 */
export function dividerAt(wanted: number, widths: ListWidths, speed: number): DividerStop {
	const reachable = widths.center >= widths.min && widths.center <= widths.max;
	const snapped = reachable && speed < DIVIDER_SNAP.slowSpeed && Math.abs(wanted - widths.center) <= DIVIDER_SNAP.distance;
	const width = snapped ? widths.center : Math.round(wanted);
	return { width: Math.min(widths.max, Math.max(widths.min, width)), snapped };
}
