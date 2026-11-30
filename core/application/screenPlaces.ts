import { addDays } from "../domain/LocalDate";
import type { LocalDate } from "../domain/Task";
import type { DropColumn } from "./contracts";

/**
 * A list a task's field can stand in: a funnel's column, or the Projects list, the chosen node's tasks by project. Every
 * rule of the entry that walks the lists walks `ENTRY_LISTS`, so a list added here is one it knows everywhere.
 */
export type EntryList = DropColumn | "projects";

const LIST_SET: Readonly<Record<EntryList, true>> = { day: true, soon: true, inbox: true, backlog: true, projects: true, soonFar: true, soonNear: true };

/** Every list a field can stand in, the funnel's first. */
export const ENTRY_LISTS: readonly EntryList[] = Object.keys(LIST_SET) as EntryList[];

/**
 * Where the funnel's screen stands, as a swipe and the wheel walk it: Inbox (Inbox over Backlog beside Soon), Soon (Soon
 * beside the day's list), the calendar (the day's list beside the timeline). Soon split, Soon's place is two: its far part
 * (the far part beside the near one) and its near part (the near part beside the day's list), and Inbox stands beside the
 * far part. Projects are no place: the tree is a panel and its chosen node filters every place (`TaskService.funnelView`).
 */
export type FunnelPlace = "inbox" | "soon" | "soonFar" | "soonNear" | "calendar";

/** The funnel's places left to right, as a swipe and the wheel walk them, with Soon whole. */
export const FUNNEL_PLACES: readonly FunnelPlace[] = ["inbox", "soon", "calendar"];

/** The funnel's places left to right with Soon split. */
export const SPLIT_FUNNEL_PLACES: readonly FunnelPlace[] = ["inbox", "soonFar", "soonNear", "calendar"];

/** The funnel's places left to right: Soon whole or split. */
export function funnelPlaces(split: boolean): readonly FunnelPlace[] {
	return split ? SPLIT_FUNNEL_PLACES : FUNNEL_PLACES;
}

/** Where the funnel's screen stands: one of its places, or Done left of Inbox, which only the search opens. */
export type FunnelSpot = FunnelPlace | "done";

/** What the funnel's screen shows: its spot and the day of its day column. */
export interface FunnelAt {
	readonly mode: FunnelSpot;
	readonly date: LocalDate;
}

/**
 * Where a swipe or an arrow leads on the funnel, a step back (-1) or on (1): Inbox and Soon, Soon and Now, Now and the
 * calendar (Soon split: Inbox, the far part, the near part, Now), then the calendar of each day after; a past day walks on
 * through the days, as a later one does. From Done the row goes on to Inbox; nothing leads back to Done, and nothing
 * stands before Inbox. A place of the other Soon (`placeOfSplit`) steps from the place it stands for.
 */
export function stepFunnel(from: FunnelAt, shift: -1 | 1, today: LocalDate, split = false): FunnelAt | null {
	if (from.mode === "calendar" && (shift > 0 || from.date !== today)) return { mode: "calendar", date: addDays(from.date, shift) };
	if (from.mode === "done") return shift > 0 ? { mode: "inbox", date: from.date } : null;
	const places = funnelPlaces(split);
	const at = places.indexOf(placeOfSplit(from.mode, split)) + shift;
	return at >= 0 && at < places.length ? { mode: places[at], date: from.date } : null;
}

/** A place as Soon split or whole has it: Soon is the near part split, a part is Soon whole. */
export function placeOfSplit(place: FunnelPlace, split: boolean): FunnelPlace {
	if (split) return place === "soon" ? "soonNear" : place;
	return place === "soonFar" || place === "soonNear" ? "soon" : place;
}

/**
 * The funnel's place that shows `column`: `spot` itself when it does (Done as Inbox), else the nearest that does, the
 * left one of two as near. A list the screen does not draw (a part with Soon whole, Soon split) is the Soon drawn in its place.
 */
export function funnelPlaceShowing(column: DropColumn, spot: FunnelSpot, split = false): FunnelPlace {
	const places = funnelPlaces(split);
	const shown = (place: FunnelPlace) => shownLists(place, split);
	const list = columnOfSplit(column, split);
	const at: FunnelPlace = spot === "done" ? "inbox" : placeOfSplit(spot, split);
	if (shown(at).includes(list)) return at;
	const from = places.indexOf(at);
	const showing = places.filter((other) => shown(other).includes(list));
	return showing.reduce((best, other) => (Math.abs(places.indexOf(other) - from) < Math.abs(places.indexOf(best) - from) ? other : best));
}

/** A column as Soon split or whole draws it: Soon is the near part split, a part is Soon whole. */
export function columnOfSplit(column: DropColumn, split: boolean): DropColumn {
	if (split) return column === "soon" ? "soonNear" : column;
	return column === "soonFar" || column === "soonNear" ? "soon" : column;
}

/** The app's old numbers for its places (`ribbonPlace`): Projects -1, Inbox 0, Soon 1, Today 2. */
const OLD_NUMBERS: Readonly<Record<number, FunnelPlace>> = { [-1]: "inbox", 0: "inbox", 1: "soon", 2: "calendar" };

/**
 * The funnel's place of whatever a device kept: a place as it is; the old Projects place («projects», the app's -1) as
 * Inbox, its neighbour; the app's old numbers; Today (the calendar) for nothing or anything else. A place of the other
 * Soon is the one it stands for (`placeOfSplit`).
 */
export function funnelPlaceOf(saved: unknown, split = false): FunnelPlace {
	if (typeof saved === "number") return placeOfSplit(OLD_NUMBERS[saved] ?? "calendar", split);
	if (saved === "projects") return "inbox";
	const known: readonly FunnelPlace[] = [...FUNNEL_PLACES, ...SPLIT_FUNNEL_PLACES];
	return known.includes(saved as FunnelPlace) ? placeOfSplit(saved as FunnelPlace, split) : "calendar";
}

/** The funnel's lists each place shows, in its order, with Soon whole. */
export const SHOWN_LISTS: Readonly<Record<"inbox" | "soon" | "calendar", readonly DropColumn[]>> = { inbox: ["inbox", "backlog", "soon"], soon: ["soon", "day"], calendar: ["day"] };

/** The funnel's lists each place shows, in its order, with Soon split. */
export const SPLIT_SHOWN_LISTS: Readonly<Record<"inbox" | "soonFar" | "soonNear" | "calendar", readonly DropColumn[]>> = {
	inbox: ["inbox", "backlog", "soonFar"],
	soonFar: ["soonFar", "soonNear"],
	soonNear: ["soonNear", "day"],
	calendar: ["day"],
};

/** The funnel's lists `place` shows, in its order: Soon whole or split, a place of the other Soon as the one it stands for. */
export function shownLists(place: FunnelPlace, split: boolean): readonly DropColumn[] {
	const table: Readonly<Partial<Record<FunnelPlace, readonly DropColumn[]>>> = split ? SPLIT_SHOWN_LISTS : SHOWN_LISTS;
	return table[placeOfSplit(place, split)] ?? [];
}

/** A finger let go this fast, px per ms, sends the screen the way it went, however little of the way it was drawn. */
export const SWIPE_FLICK_SPEED = 0.3;

/**
 * Where a screen let go after a swipe lands: a step on (1), back (-1) or none (0), never further than the next screen.
 * `moved` is how far the finger drew it towards the next screen on (negative: back), `distance` how far that screen
 * stands, `speed` the finger's speed as it let go, px per ms, the same way round. A flick the way it was drawn arrives and
 * one against it springs back; a slower finger arrives once the screen has come half the way.
 */
export function swipeLanding(moved: number, distance: number, speed: number): -1 | 0 | 1 {
	if (moved === 0) return 0;
	const shift = moved > 0 ? 1 : -1;
	if (Math.abs(speed) >= SWIPE_FLICK_SPEED) return Math.sign(speed) === shift ? shift : 0;
	return Math.abs(moved) * 2 >= distance ? shift : 0;
}
