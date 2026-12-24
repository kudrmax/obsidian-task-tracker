import type { GroupSettings } from "./domain/Groups";
import type { LabelLevel } from "./domain/Label";

export type { GroupSettings } from "./domain/Groups";
export { type LabelLevel, sameLabels, usableLabels } from "./domain/Label";
export { PRIORITY_COLORS, type PriorityColor } from "./domain/Color";
/** The mark a result's line started with before results went: what the one move to projects takes off the lines. */
export const DEFAULT_RESULT_MARK = "🎯";

export interface SectionNames {
	readonly inbox: string;
	readonly now: string;
	readonly soon: string;
	readonly backlog: string;
	readonly done: string;
	/** Soon's far part, the left of its two columns when Soon is split (`soonSplit`): its `###` heading under `## Soon`. */
	readonly soonFar: string;
	/** Soon's near part, the right of the two, where a task the plugin dates into Soon goes. */
	readonly soonNear: string;
}

export interface GoogleSettings {
	readonly clientId: string;
	readonly clientSecret: string;
	readonly refreshToken: string;
	/** Google calendar ids once shown (empty: all). Read only to carry the choice over into `hiddenCalendars`. */
	readonly calendarIds: readonly string[];
	readonly refreshSeconds: number;
}

/** How the tasks file is written: where it is, its sections and the marks of its lines, the labels and the day's start. */
export interface FileFormatSettings {
	readonly tasksFile: string;
	readonly sections: SectionNames;
	/** Soon is split in two parts, each its own column and its own `###` under `## Soon`: `sections.soonFar` and `sections.soonNear`. */
	readonly soonSplit: boolean;
	readonly dueDateMarker: string;
	readonly slotMarker: string;
	/** Precedes the slot of a task that rings as an alarm on the phone. */
	readonly alarmSlotMarker: string;
	/** Precedes the slot of a task that the phone shows as a Live Activity on the lock screen. */
	readonly liveSlotMarker: string;
	/** Precedes the slot of a task that the phone does not remind of. */
	readonly silentSlotMarker: string;
	readonly repeatMarker: string;
	/** Stands among the fields of a task whose subtasks are folded away. */
	readonly collapsedMarker: string;
	/** Precedes the last interval, in days, of a task put off with Decide later. */
	readonly decideLaterMarker: string;
	/** The word a result's line started with before results went (`🎯`): read only by the one move to projects, which takes it off the lines. */
	readonly resultMark: string;
	/** The tag folder of the labels: a task tagged `#<labelTag>/<name>` has the label of that name. */
	readonly labelTag: string;
	/** Labels in the order the menu offers them and a card of several paints their colours. */
	readonly labels: readonly LabelLevel[];
	readonly groups: GroupSettings;
	/** The hour one day ends and the next begins, 0..23: today, the due dates and the timeline count from it. */
	readonly dayStartHour: number;
}

/** What every frontend's screen does alike: when a touch becomes a drag, and the hour another day opens at. */
export interface ScreenBehaviour {
	readonly longPressMs: number;
	/** The hour a day other than today scrolls to when opened. */
	readonly scrollToHour: number;
}

/** Where the events come from: the work file, Google, and when a source counts as stale. */
export interface SourceSettings {
	readonly workCalendarFile: string;
	/** Calendar titles to take from the work file; empty means all. Read only to carry the choice over into `hiddenCalendars`. */
	readonly workCalendarTitles: readonly string[];
	/** The calendars not shown, by account and title; a calendar not listed is shown, a new one too. */
	readonly hiddenCalendars: readonly { readonly account: string; readonly title: string }[];
	/** The old choice (Google's calendar ids, the work file's titles) has been carried over into `hiddenCalendars`. */
	readonly calendarsMigrated: boolean;
	readonly google: GoogleSettings;
	/** A calendar source whose last update is older than this gets the orange dot. */
	readonly staleAfterMinutes: number;
}

/** How a card of several labels is painted: narrow diagonal stripes of their colours in turn, or one colour flowing into the next. */
export type LabelPaint = "stripes" | "blend";

/** The paints a card of several labels may take, in the order the settings offer them; the first is the default. */
export const LABEL_PAINTS: readonly LabelPaint[] = ["stripes", "blend"];

/** The bounds a card's height and the gap between cards are kept in, px (points on the phone). */
export const CARD_HEIGHTS = { min: 28, max: 40 } as const;
export const CARD_GAPS = { min: 0, max: 10 } as const;
/** A card's height and the gap between cards before the settings say otherwise. */
export const DEFAULT_CARD_SIZE = { height: 35, gap: 2 } as const;

/** A level of the timeline's zoom: the height of one hour, in the frontend's units. */
export interface ZoomLevel {
	readonly hourPx: number;
}

/** The levels a settings file without its own gives: from the whole day to the closest hour. */
export const DEFAULT_ZOOM_LEVELS: readonly ZoomLevel[] = [{ hourPx: 28 }, { hourPx: 56 }, { hourPx: 112 }, { hourPx: 224 }];

/** How every frontend zooms its timeline alike: the hour's heights a pinch settles between. */
export interface TimelineSettings {
	readonly zoomLevels: readonly ZoomLevel[];
}

/** How every frontend paints a card alike: its labels, its height and the gap to the next. */
export interface CardPaintSettings {
	readonly labelPaint: LabelPaint;
	/** A task card's height: the list, New task and the timeline's stack; its ends are round, half of it. */
	readonly cardHeight: number;
	/** Between two cards: in a list and in a stack on the timeline alike. */
	readonly cardGap: number;
}

/** Which notes were projects before projects lived in the tasks file. */
export interface ProjectSettings {
	/** The tag of the notes that were projects (`#project`): read only by the one move to projects, which attaches them. */
	readonly projectTag: string;
}

/** The assistant: the model asked, how long it may think, and the prompts and model settings by key, never by name. */
export interface AssistantSettings {
	/** The chosen model's id ("claude"); no other is asked in its place. */
	readonly model: string;
	readonly timeoutSeconds: number;
	/** By action id; missing or blank: the action's default. */
	readonly prompts: Readonly<Record<string, string>>;
	/** By model id, by field key; missing: the field's default. */
	readonly models: Readonly<Record<string, Readonly<Record<string, string>>>>;
	/** By action id, by option key (Best task's `label`): what an action does besides its answer; missing: none. */
	readonly options: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** The bounds the assistant's timeout is kept in, seconds. */
export const ASSISTANT_TIMEOUTS = { min: 10, max: 600 } as const;

/** The settings every frontend shares: the plugin's data.json holds them, with the TS view's own beside them. */
export type TaskCalendarSettings = FileFormatSettings & ScreenBehaviour & SourceSettings & ProjectSettings & CardPaintSettings & TimelineSettings & { readonly assistant: AssistantSettings };

export const DEFAULT_SETTINGS: TaskCalendarSettings = {
	tasksFile: "TODOs Tasks.md",
	sections: { inbox: "Inbox", now: "Now", soon: "Soon", backlog: "Backlog", done: "Done", soonFar: "This month", soonNear: "This week" },
	soonSplit: false,
	dueDateMarker: "📅",
	slotMarker: "⏰",
	alarmSlotMarker: "🚨",
	liveSlotMarker: "📌",
	silentSlotMarker: "🔕",
	repeatMarker: "🔁",
	collapsedMarker: "📁",
	decideLaterMarker: "🤔",
	workCalendarFile: "calendar/work.json",
	workCalendarTitles: [],
	hiddenCalendars: [],
	calendarsMigrated: false,
	google: { clientId: "", clientSecret: "", refreshToken: "", calendarIds: [], refreshSeconds: 60 },
	longPressMs: 250,
	scrollToHour: 9,
	dayStartHour: 5,
	staleAfterMinutes: 180,
	resultMark: DEFAULT_RESULT_MARK,
	labelTag: "label",
	labels: [],
	labelPaint: LABEL_PAINTS[0],
	cardHeight: DEFAULT_CARD_SIZE.height,
	cardGap: DEFAULT_CARD_SIZE.gap,
	zoomLevels: DEFAULT_ZOOM_LEVELS,
	projectTag: "#project",
	groups: { presets: ["Morning", "Afternoon", "Evening"], ungrouped: "No section" },
	assistant: { model: "claude", timeoutSeconds: 120, prompts: {}, models: {}, options: {} },
};

/** Merges saved data over the defaults, one level deep for the nested objects; a key no setting has any more (`priorities`) is dropped. */
export function settingsFrom(saved: unknown): TaskCalendarSettings {
	const { priorities: _dropped, ...s } = (saved ?? {}) as Partial<TaskCalendarSettings> & { readonly priorities?: unknown };
	return {
		...DEFAULT_SETTINGS,
		...s,
		sections: sectionsOf(s.sections),
		google: { ...DEFAULT_SETTINGS.google, ...(s.google ?? {}) },
		groups: { ...DEFAULT_SETTINGS.groups, ...(s.groups ?? {}) },
		soonSplit: s.soonSplit === true,
		labels: labelsOf(s.labels),
		labelPaint: labelPaintOf(s.labelPaint),
		resultMark: typeof s.resultMark === "string" ? s.resultMark : DEFAULT_SETTINGS.resultMark,
		cardHeight: sizeOf(s.cardHeight, CARD_HEIGHTS, DEFAULT_SETTINGS.cardHeight),
		cardGap: sizeOf(s.cardGap, CARD_GAPS, DEFAULT_SETTINGS.cardGap),
		zoomLevels: zoomLevelsOf(saved),
		assistant: assistantOf((s as { assistant?: unknown }).assistant),
	};
}

/** The lists' names as saved, without the spaces around them: a heading of the file has none. */
function sectionsOf(saved: Partial<SectionNames> | undefined): SectionNames {
	const names = Object.entries({ ...DEFAULT_SETTINGS.sections, ...(saved ?? {}) });
	return Object.fromEntries(names.map(([key, name]) => [key, typeof name === "string" ? name.trim() : name])) as unknown as SectionNames;
}

/** The assistant as saved, field by field over the defaults: prompts, each model's map and each action's options keep only their strings. */
export function assistantOf(saved: unknown): AssistantSettings {
	const fallback = DEFAULT_SETTINGS.assistant;
	if (!isRecord(saved)) return fallback;
	return {
		model: typeof saved.model === "string" ? saved.model : fallback.model,
		timeoutSeconds: sizeOf(saved.timeoutSeconds, ASSISTANT_TIMEOUTS, fallback.timeoutSeconds),
		prompts: stringsOf(saved.prompts),
		models: mapsOf(saved.models),
		options: mapsOf(saved.options),
	};
}

/** A saved map of maps: each inner map's strings, nothing for an entry that is no map. */
function mapsOf(saved: unknown): Readonly<Record<string, Readonly<Record<string, string>>>> {
	if (!isRecord(saved)) return {};
	return Object.fromEntries(Object.entries(saved).filter(([, inner]) => isRecord(inner)).map(([key, inner]) => [key, stringsOf(inner)]));
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The string values of a saved map; nothing for anything else. */
function stringsOf(saved: unknown): Readonly<Record<string, string>> {
	if (!isRecord(saved)) return {};
	return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** A size as saved: a whole number within its bounds, or the default for anything that is no number. */
export function sizeOf(saved: unknown, bounds: { readonly min: number; readonly max: number }, fallback: number): number {
	if (typeof saved !== "number" || !Number.isFinite(saved)) return fallback;
	return Math.min(bounds.max, Math.max(bounds.min, Math.round(saved)));
}

/** A paint as saved: one of the paints, or the default for anything else. */
/** The labels as saved, each with its prefix, none for one saved before labels had them. */
function labelsOf(saved: unknown): readonly LabelLevel[] {
	if (!Array.isArray(saved)) return DEFAULT_SETTINGS.labels;
	return saved.map((label: LabelLevel) => ({ ...label, titlePrefix: typeof label.titlePrefix === "string" ? label.titlePrefix : "" }));
}

export function labelPaintOf(saved: unknown): LabelPaint {
	return LABEL_PAINTS.find((paint) => paint === saved) ?? DEFAULT_SETTINGS.labelPaint;
}

/** The levels `data.json` keeps under `zoomLevels`, each only its height; the defaults when it keeps none, or one doesn't read. */
export function zoomLevelsOf(saved: unknown): ZoomLevel[] {
	const kept = saved !== null && typeof saved === "object" ? (saved as { zoomLevels?: unknown }).zoomLevels : undefined;
	if (!Array.isArray(kept) || kept.length === 0) return [...DEFAULT_ZOOM_LEVELS];
	const levels = kept.map((level) => (level !== null && typeof level === "object" ? (level as { hourPx?: unknown }).hourPx : undefined));
	if (!levels.every((hourPx): hourPx is number => typeof hourPx === "number" && Number.isFinite(hourPx) && hourPx > 0)) return [...DEFAULT_ZOOM_LEVELS];
	return levels.map((hourPx) => ({ hourPx }));
}
