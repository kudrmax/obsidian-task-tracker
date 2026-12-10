import type { LocalDate } from "../contracts";
import type { FileVersion } from "./conflictWire";

/**
 * When something happened, as the saved versions of the tasks file bound it: after the version `after` and by the
 * version `by`. `after` null: already so in the first version read (so at least since `by`); `by` null: in no saved
 * version yet, only in the file as it stands (so after `after`, the last backup).
 */
export interface Between {
	readonly after: Date | null;
	readonly by: Date | null;
}

/** One task's history over the saved versions and the file as it stands (`HistoryRules.histories`). */
export interface TaskHistory {
	/** When the task first appeared. */
	readonly since: Between;
	/** The days it stood on the day's list (Now, or due or timed that day or earlier), open, and was still open on a later day: each a day it was carried over. */
	readonly rolledDays: readonly LocalDate[];
	/** How many times a time it was given passed with it open, so the day's tidy took the time away. */
	readonly slotPassed: number;
	/** When it was closed (done or Won't do), for a task closed now; null for an open one. */
	readonly closed: Between | null;
	/** The first day it was planned for (a due date or a time's day) in the versions read; null for none. */
	readonly firstPlanned: LocalDate | null;
}

/** The pairing of the tasks of every saved version, line to line, as the core tells one task from another (`pair` of the sync conflicts). */
export interface HistoryRules {
	/**
	 * Every task and subtask of `now` (the tasks file as stored, at its moment), by its line from 0, with its history over
	 * `versions` (oldest first): each version paired with the next as a conflict copy is with its base, the same task by who
	 * it is, through moves, dates and edits in place.
	 */
	histories(versions: readonly FileVersion[], now: FileVersion): ReadonlyMap<number, TaskHistory>;
}

/** No history rules: a host without the program's reads. */
export const NO_HISTORY_RULES: HistoryRules = { histories: () => new Map() };

/** `when` on the wire: the two moments as local times, `YYYY-MM-DDTHH:MM`. */
export interface WireBetween {
	readonly after: string | null;
	readonly by: string | null;
}

/** A task's history on the wire (`history`, `--history`). */
export interface WireHistory {
	readonly since: WireBetween;
	/** How many days it was carried over from the day's list (`rolledDays` the days themselves, oldest first, at most the last 10). */
	readonly rolled: number;
	readonly rolledDays?: readonly LocalDate[];
	readonly slotPassed: number;
	/** When it was closed: the day its line says when it says one (that day, whole), else as the saved versions bound it. */
	readonly closed: WireBetween | null;
	/** The day it was done or given up, from its line: left out when the line has none. */
	readonly closedOn?: LocalDate;
	readonly firstPlanned?: LocalDate;
}

/** What the history was read from: the first and the last saved version in the window, and how many; or why there is none. */
export interface WireHistorySource {
	readonly from?: string;
	readonly to?: string;
	readonly versions: number;
	readonly days: number;
	readonly none?: string;
}

/** What `history <ref>` answers. */
export interface WireHistoryAnswer {
	readonly task: { readonly ref: string; readonly title: string; readonly status: string };
	readonly history: WireHistory | null;
	readonly source: WireHistorySource;
	readonly note?: string;
}

/** A closed task as `done` answers it. */
export interface WireDoneTask {
	readonly ref: string;
	readonly title: string;
	readonly status: string;
	readonly projects?: readonly string[];
	/** The day its line says it closed on, that day whole; else as the saved versions bound it. */
	readonly closed: WireBetween;
	/** The day it was done or given up, from its line: left out when the line has none. */
	readonly closedOn?: LocalDate;
	/** When it first appeared; left out when no saved version shows it. */
	readonly since?: WireBetween;
}

/** What `done` answers: the closed tasks, newest close first. */
export interface WireDone {
	readonly tasks: readonly WireDoneTask[];
	readonly more: number;
	readonly source: WireHistorySource;
	/** Closed tasks whose line says no day and whose close no saved version in the window shows (closed before it began): left out. */
	readonly unknown: number;
}
