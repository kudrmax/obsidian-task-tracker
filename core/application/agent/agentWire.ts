import type { WireHistory, WireHistorySource } from "./historyWire";
import type { LocalDate, TaskKey } from "../contracts";

export type { LocalDate };

/** A task's status in the program's words. */
export type WireStatus = "open" | "inProgress" | "done" | "wontDo";

/** Where Max sees a task: never the file's section. `day` is a later day, given in `date`. */
export type WirePlace = "inbox" | "backlog" | "soon" | "today" | "day" | "done";

/** A task's slot: its start and end on the clock, the full moment it starts, how long it lasts, and whether it rides the now line. */
export interface WireTime {
	readonly start: string;
	readonly end?: string;
	readonly startsAt: string;
	readonly durationMin?: number;
	readonly passed: boolean;
}

/** The step a folded task's card shows, and the titles down to it from the task. */
export interface WireStep {
	readonly ref: string;
	readonly title: string;
	readonly path: readonly string[];
}

/** A task as an agent reads it: a field without a value is left out. A subtask has no place, date or projects. */
export interface WireTask {
	readonly ref: string;
	readonly title: string;
	/** The title as the file writes it, its links whole: only when it differs from `title`; what `rename` is given to keep a link. */
	readonly text?: string;
	readonly status: WireStatus;
	/** The day it was done or given up, as its line says (`✅`/`❌`); left out while open or when the line has none. */
	readonly closedOn?: LocalDate;
	readonly place?: WirePlace;
	readonly date?: LocalDate;
	readonly due?: LocalDate;
	readonly time?: WireTime;
	readonly reminder?: WireReminder;
	readonly section?: string;
	/** Soon split: the part of Soon the task lies in, by its name (This month, This week), a dated one's too. */
	readonly part?: string;
	readonly projects?: readonly string[];
	readonly labels?: readonly string[];
	readonly repeat?: string;
	/** A task Max put off to decide about later: the last interval, in days; it waits in the Decide later section of its day. */
	readonly decideLater?: number;
	readonly description?: string;
	/** 8 hex digits of the description as given here (`""` for none): `--desc` names the description read by it. Not on `--brief`. */
	readonly descHash?: string;
	/** The work trace of `work-on-task-with-agent` in its description: any dialog, how many results, where it stopped. Brief too. */
	readonly trace?: { readonly dialogs?: true; readonly results?: number; readonly stopped?: string };
	/** Jarvis's metadata of an open top-level task (`Jarvis/meta.json`): the next step's estimates, since when seen, `stale` when set for another step. */
	readonly meta?: { readonly minutes?: number; readonly energy?: string; readonly place?: string; readonly who?: string; readonly unknown?: readonly string[]; readonly byMax?: readonly string[]; readonly seen: string; readonly stale?: true };
	/** `--history`: the task's history from the vault's saved versions (`history`); left out when none shows its line. */
	readonly history?: WireHistory | null;
	readonly progress?: { readonly done: number; readonly total: number };
	readonly collapsed?: boolean;
	readonly nextStep?: WireStep;
	readonly subtasks?: readonly WireTask[];
	/** The open subtask a folded task's card shows. */
	readonly next?: boolean;
}

/** How the phone reminds of a task at its start. */
export type WireReminder = "lockScreen" | "notification" | "alarm" | "none";

/** A section of a list as its column draws it: `name` null for the tasks outside any; an empty section stays. */
export interface WireSection {
	readonly name: string | null;
	/** The day's last section, the tasks put off to it: the plugin's own, never one of the file. */
	readonly decideLater?: true;
	readonly tasks: readonly WireTask[];
}

/** A part of Soon split, as `soon` answers it: its name and its sections. */
export interface WireSoonPart {
	readonly name: string;
	readonly sections: readonly WireSection[];
}

/** Soon, Inbox or Backlog in its sections; Soon split in its parts instead, the far one first, each in its sections. */
export interface WireList {
	readonly list: "soon" | "inbox" | "backlog";
	readonly sections?: readonly WireSection[];
	readonly parts?: readonly WireSoonPart[];
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

export interface WireEvents {
	readonly allDay: readonly { readonly title: string; readonly calendar: string }[];
	readonly timed: readonly {
		readonly title: string;
		readonly start: string;
		readonly end: string;
		readonly startsAt: string;
		readonly endsAt: string;
		readonly calendar: string;
		readonly passed: boolean;
	}[];
}

/** The calendars' sources as the sources window gives them, unfiltered. */
export interface WireCalendars {
	readonly alert: "none" | "old" | "broken";
	readonly sources: readonly { readonly source: "google" | "iphone" | "work"; readonly tone: "plain" | "old" | "broken" | "spare"; readonly words: string; readonly updated?: string }[];
}

/** A day as Max sees it at Now–calendar: its list in sections and its timeline, never a task in both, and its meetings. */
export interface WireDay {
	readonly date: LocalDate;
	readonly weekday: string;
	readonly relation: "today" | "tomorrow" | "yesterday" | "past" | "future";
	readonly dayStart: string;
	readonly now?: string;
	readonly past?: true;
	readonly note?: string;
	readonly list?: { readonly sections: readonly WireSection[] };
	readonly timeline?: readonly WireTask[];
	readonly events: WireEvents;
	readonly calendars: WireCalendars;
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

export interface WireWeek {
	readonly days: readonly WireDay[];
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

export interface WireAll {
	readonly tasks: readonly WireTask[];
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

/**
 * `start`'s near tasks: the plugin's day and the two after it (`dates`), and every open task dated on one of them or in
 * Today's list (`all`'s place and date), in `all`'s order, each whole as `task <ref>` answers it: description and every step.
 */
export interface WireNear {
	readonly dates: readonly LocalDate[];
	readonly tasks: readonly WireTask[];
}

export interface WireProject {
	readonly name: string;
	readonly path: readonly string[];
	readonly depth: number;
	readonly folder: boolean;
	readonly status: "active" | "waiting" | "done";
	readonly note?: string;
}

export interface WireProjects {
	readonly projects: readonly WireProject[];
	readonly noProject: { readonly openTasks: boolean };
}

/** A part of a project By project: its own tasks, a subproject's, or (with `--done`) the closed ones. */
export interface WirePart {
	readonly kind: "own" | "subproject" | "done";
	readonly title?: string;
	readonly path: readonly string[];
	readonly tasks: readonly WireTask[];
}

export interface WireProjectAnswer {
	readonly project: { readonly name: string; readonly folder: boolean; readonly status: "active" | "waiting" | "done" };
	readonly parts: readonly WirePart[];
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

export interface WireSearch {
	readonly query: string;
	readonly groups: readonly { readonly list: "inbox" | "backlog" | "soon" | "today" | "done"; readonly tasks: readonly WireTask[] }[];
	/** `--history`: what the tasks' histories were read from. */
	readonly historySource?: WireHistorySource;
}

/** One task whole, and where it is stored: `stored` is for editing the file by the recipes, never what to tell Max. */
export interface WireTaskAnswer {
	readonly task: WireTask;
	/**
	 * The section and the line as the file on disk has them now. `pending`: the task is not on disk yet (the tidy Obsidian
	 * makes when it opens the file today writes it, a repeat's next copy), `note` says so.
	 */
	readonly stored: { readonly section: string; readonly line: string; readonly pending?: true; readonly note?: string };
	/** `--history`: what the task's history was read from. */
	readonly historySource?: WireHistorySource;
}

export interface WireHelp {
	readonly program: string;
	readonly commands: readonly { readonly command: string; readonly answers: string }[];
	readonly options: readonly { readonly option: string; readonly means: string }[];
	readonly places: readonly { readonly place: WirePlace; readonly means: string }[];
	readonly statuses: readonly { readonly status: WireStatus; readonly means: string }[];
	readonly labels: readonly string[];
	/** The labels the assistant's buttons are set to use (Best task's Label and Skip label), the label chosen or null for none. */
	readonly assistantLabels: readonly { readonly action: string; readonly option: string; readonly label: string | null; readonly means: string }[];
	readonly notes: readonly string[];
}

/** Why the program answers no data. */
export type AgentErrorCode =
	| "tasksFileMissing"
	| "unknownCommand"
	| "badArgument"
	| "unknownProject"
	| "unknownSection"
	| "unknownLabel"
	| "staleTask"
	| "unknownTask"
	| "notAllowed"
	| "blank"
	| "fileChanged"
	| "undoConflict"
	| "unknownPack"
	| "nothingToUndo"
	| "busy"
	| "failed";

/** Where in a pack a failure is: the item's number and the step's index from 0. */
export interface PackPlace {
	readonly item?: number;
	readonly step?: number;
}

export class AgentError extends Error {
	constructor(
		readonly code: AgentErrorCode,
		message: string,
		readonly candidates?: readonly string[],
		readonly place?: PackPlace,
		/** What else the failure carries: `undoConflict`'s pack and its summary. */
		readonly detail?: Readonly<Record<string, unknown>>,
	) {
		super(message);
		this.name = "AgentError";
	}
}

/** The failure as the program prints it. */
export interface WireError {
	readonly error: { readonly code: AgentErrorCode; readonly message: string; readonly candidates?: readonly string[]; readonly item?: number; readonly step?: number; readonly [more: string]: unknown };
}

const HOUR = 60;
const DAY_HOURS = 24;

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Minutes of a day as the clock writes them: `14:00`, `00:30`. */
export function clockTime(minutes: number): string {
	return `${pad2(Math.floor(minutes / HOUR) % DAY_HOURS)}:${pad2(minutes % HOUR)}`;
}

/** A moment as the device's clock writes it, to the minute: `2026-11-18T13:05`. */
export function localMoment(at: Date): string {
	return `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}T${pad2(at.getHours())}:${pad2(at.getMinutes())}`;
}

/** A value that may be none, mapped when it is there. */
export function mapNull<T, R>(value: T | null | undefined, map: (value: T) => R): R | undefined {
	return value === null || value === undefined ? undefined : map(value);
}

/** The object without the fields left undefined or null. */
export function defined<T extends object>(value: T): T {
	return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null)) as T;
}

/** The object without the fields that hold no value: none, false, an empty text or an empty list. */
export function present<T extends object>(value: T): T {
	const empty = (v: unknown) => v === undefined || v === null || v === false || v === "" || (Array.isArray(v) && v.length === 0);
	return Object.fromEntries(Object.entries(value).filter(([, v]) => !empty(v))) as T;
}

/** A ref's shape: `t` and 8 hex digits, or 16 for tasks of one file whose 8 would be alike. */
const REF_RE = /^t(?:[0-9a-f]{8}|[0-9a-f]{16})$/;

/**
 * The text a short ref hashes: the task's section, the raw lines of its parents from the top-level task down (none for a
 * task), and its own line. No index and no subtask path: a ref survives tasks added or moved above it and siblings added
 * above a subtask, and goes stale when its own line or a parent's changed. The id is left out (it lives one run).
 */
function keyText(key: TaskKey, parents: readonly string[]): string {
	return JSON.stringify([key.section, parents, key.raw]);
}

/** The whole key, its index and path in it: what a long ref hashes, for tasks whose short refs are alike. */
function wholeText(key: TaskKey): string {
	return JSON.stringify([key.section, key.index, key.path, key.raw]);
}

/** FNV-1a, 32 bits, over the text's UTF-8 bytes from `basis`: 8 hex digits, so no list's name can show in it. */
function fnv1a(text: string, basis: number): string {
	let hash = basis >>> 0;
	for (const byte of utf8(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
	return hash.toString(16).padStart(8, "0");
}

const BASIS = 0x811c9dc5;
const SECOND_BASIS = 0x050c5d1f;

/** A task's short ref: `t` and 8 hex digits of the hash of its section, its parents' lines (none for a task) and its line. */
export function shortRef(key: TaskKey, parents: readonly string[] = []): string {
	return `t${fnv1a(keyText(key, parents), BASIS)}`;
}

/** A task's long ref, for tasks whose short refs are alike: 16 hex digits, two hashes of the whole key. */
function longRef(key: TaskKey): string {
	return `t${fnv1a(wholeText(key), BASIS)}${fnv1a(wholeText(key), SECOND_BASIS)}`;
}

/** Text of a ref's shape (it may still name no task of the file). */
export function isRef(text: string): boolean {
	return REF_RE.test(text);
}

/** 8 hex digits of FNV-1a over a text: a short name for it that no word can show in. */
export function textHash(text: string): string {
	return fnv1a(text, BASIS);
}

/** A description's hash as the wire gives it (`""` for none): 8 hex digits of FNV-1a, what `--desc` names it by. */
export function descHash(description: string | undefined): string {
	return textHash(description ?? "");
}

/** A task or subtask as one read found it: its key and its parents' lines, the top-level task's first (none for a task). */
export interface ReadTask {
	readonly key: TaskKey;
	readonly parents: readonly string[];
}

/**
 * The refs of every task and subtask of one file as read: short, but long for every task whose short ref another task of
 * the file has too, so a ref never names two tasks. A ref resolves to the key it was made of. A subtask's parents are the
 * lines of the tasks the read found it under.
 */
export class RefBook {
	private readonly byKey = new Map<string, string>();
	private readonly byRef = new Map<string, TaskKey>();

	constructor(tasks: readonly ReadTask[]) {
		const shorts = tasks.map(({ key, parents }) => shortRef(key, parents));
		const counts = new Map<string, number>();
		for (const ref of shorts) counts.set(ref, (counts.get(ref) ?? 0) + 1);
		tasks.forEach(({ key }, i) => {
			const ref = counts.get(shorts[i])! > 1 ? longRef(key) : shorts[i];
			this.byKey.set(wholeText(key), ref);
			this.byRef.set(ref, key);
		});
	}

	/** The task's ref; a key the read did not find gets the short ref of its own line. */
	refOf(key: TaskKey): string {
		return this.byKey.get(wholeText(key)) ?? shortRef(key);
	}

	/** The key a ref names in this file; null for none. */
	keyOf(ref: string): TaskKey | null {
		return this.byRef.get(ref) ?? null;
	}
}

function utf8(text: string): number[] {
	return [...unescape(encodeURIComponent(text))].map((ch) => ch.charCodeAt(0));
}
