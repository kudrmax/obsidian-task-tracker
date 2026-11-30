import type { SectionKey } from "../domain/Task";
import type { TaskCalendarSettings } from "../settings";
import type { DropColumn } from "./contracts";
import { type FunnelPlace, funnelPlaces, shownLists } from "./screenPlaces";
import { type LayoutColumnId, soonColumns } from "./viewLayout";

/** A column of the ribbon's strip: Inbox over Backlog, Soon or its two parts, the day's list, its timeline. */
export type StripColumn = Extract<LayoutColumnId, "inbox" | "soon" | "soonFar" | "soonNear" | "day" | "timeline">;

/** A stop of the ribbon: where a swipe and the wheel stand, and what the screen shows there. */
export interface FunnelStop {
	readonly place: FunnelPlace;
	/** The strip's two columns it shows, left and right. */
	readonly columns: readonly [StripColumn, StripColumn];
	/** The lists it shows, in order (`shownLists`). */
	readonly lists: readonly DropColumn[];
	/**
	 * The two columns split the screen in half: every stop of lists. False at the calendar alone, where the divider sets
	 * the day's list against its timeline.
	 */
	readonly halves: boolean;
}

/** What a wheel's icon stands for, and the frontend's key for its glyph. */
export type WheelKey = "inbox" | "soon" | "soonFar" | "soonNear" | "now" | "calendar";

/** An icon of the wheel, left to right as the strip: its glyph's key, its name, and the list a tap brings into sight (none: the calendar). */
export interface WheelIcon {
	readonly key: WheelKey;
	readonly name: string;
	readonly shows: DropColumn | null;
}

/**
 * The funnel as every frontend draws it, Soon whole or split: the ribbon's strip, its stops left to right, the wheel's
 * icons and every list's name. No frontend lists any of them itself.
 */
export interface FunnelModel {
	/** Soon is split in two parts, each its own column: This month (far, left) and This week (near, right). */
	readonly split: boolean;
	/** The ribbon's stops' places left to right; Done stands left of the first, only a found task of Done brings it. */
	readonly places: readonly FunnelPlace[];
	/** The strip the ribbon slides, left to right: Inbox over Backlog first, the timeline last. */
	readonly strip: readonly StripColumn[];
	readonly stops: readonly FunnelStop[];
	readonly wheel: readonly WheelIcon[];
	/** Each list's name wherever a screen names it: the settings' names (a day's list is named by its day, not by these). */
	readonly names: Readonly<Record<SectionKey, string>>;
	/** The calendar's word: the wheel's last icon. */
	readonly calendar: string;
}

/** The words of the funnel that are no list's name. */
export const FUNNEL_WORDS = { calendar: "Calendar" } as const;

const STOP_COLUMNS: Readonly<Record<FunnelPlace, (split: boolean) => readonly [StripColumn, StripColumn]>> = {
	inbox: (split) => ["inbox", split ? "soonFar" : "soon"],
	soon: () => ["soon", "day"],
	soonFar: () => ["soonFar", "soonNear"],
	soonNear: () => ["soonNear", "day"],
	calendar: () => ["day", "timeline"],
};

/** The funnel under these settings: Soon whole, or split (`soonSplit`) with its parts named as the settings name them. */
export function funnelModel(settings: Pick<TaskCalendarSettings, "soonSplit" | "sections">): FunnelModel {
	const split = settings.soonSplit;
	const s = settings.sections;
	const names: Readonly<Record<SectionKey, string>> = { inbox: s.inbox, backlog: s.backlog, soon: s.soon, soonFar: s.soonFar, soonNear: s.soonNear, now: s.now, done: s.done };
	const places = funnelPlaces(split);
	const soon = soonColumns(split);
	const stops = places.map((place): FunnelStop => ({ place, columns: STOP_COLUMNS[place](split), lists: shownLists(place, split), halves: place !== "calendar" }));
	const wheel: readonly WheelIcon[] = [
		{ key: "inbox", name: names.inbox, shows: "inbox" },
		...soon.map((list): WheelIcon => ({ key: list, name: names[list], shows: list })),
		{ key: "now", name: names.now, shows: "day" },
		{ key: "calendar", name: FUNNEL_WORDS.calendar, shows: null },
	];
	return { split, places, strip: ["inbox", ...soon, "day", "timeline"], stops, wheel, names, calendar: FUNNEL_WORDS.calendar };
}
