import type { Repeat } from "./Repeat";

/** A calendar day as `YYYY-MM-DD`. Compared as strings. */
export type LocalDate = string;

/** Which of the plugin's sections a task sits in. */
export type SectionKey = "inbox" | "backlog" | "now" | "soon" | "soonFar" | "soonNear" | "done";

/** Soon and, with Soon split, its two parts: the lists of the tasks not for today. */
export function isSoon(section: SectionKey): section is "soon" | "soonFar" | "soonNear" {
	return section === "soon" || section === "soonFar" || section === "soonNear";
}

/** A `####` section of a list by its name, or null for the tasks outside any. */
export type GroupName = string | null;

/** `[ ]`, `[/]`, `[x]`, `[-]`. Any other character reads as todo and is written back unchanged. */
export type TaskStatus = "todo" | "inProgress" | "done" | "cancelled";

/** Not done and not given up: todo or in progress. */
export function isOpen(status: TaskStatus): boolean {
	return status === "todo" || status === "inProgress";
}

/** In progress, unless every task already is: then back to todo. One task's is `[its status]`. */
export function nextProgress(statuses: readonly TaskStatus[]): TaskStatus {
	return statuses.every((status) => status === "inProgress") ? "todo" : "inProgress";
}

/**
 * Minutes of the day on `date`'s clock, `start` below 1440. `end` may equal 1440 (midnight) or pass it: the slot runs
 * into the next date. A null `end` is a task at a time, without a duration.
 */
export interface Slot {
	readonly date: LocalDate;
	readonly start: number;
	readonly end: number | null;
}

/** The same time: the same day, start and end. */
export function sameSlot(a: Slot | null, b: Slot | null): boolean {
	return a !== null && b !== null && a.date === b.date && a.start === b.start && a.end === b.end;
}

/** What the time of a task does on the phone: a quiet notification, an alarm, a Live Activity on the lock screen, or nothing. Read from the marker before the slot. */
export type ReminderKind = "notification" | "alarm" | "live" | "none";

/** The kinds a task's reminder is chosen from, in the order they are offered. */
export const REMINDER_KINDS: readonly ReminderKind[] = ["live", "notification", "alarm", "none"];

/** The kind of a task put on a time for the first time. */
export const DEFAULT_REMINDER: ReminderKind = "live";

/** Only a task on a time reminds: one without a slot keeps its kind for when it gets one. */
export function canRemind(slot: Slot | null): boolean {
	return slot !== null;
}

export interface Task {
	readonly status: TaskStatus;
	/** The character between the brackets as read, so an unknown one survives a rewrite. */
	readonly statusChar: string;
	/** Task text without the due date and slot fields, trimmed. */
	readonly text: string;
	readonly dueDate: LocalDate | null;
	readonly slot: Slot | null;
	/** Kept without a slot too, so a task put on a time again gets its kind back. */
	readonly reminder: ReminderKind;
	/** The rule after the repeat marker; null for a task that does not repeat. */
	readonly repeat: Repeat | null;
	/** The names of the labels the line is tagged with, in its order. */
	readonly labels: readonly string[];
	/**
	 * The names of its projects, one `🗂️ Name` each on its line, in its order. A subtask's line may carry some; they are
	 * ignored while the subtask has a parent (`TaskEntry.projects` are the ones that count).
	 */
	readonly projects: readonly string[];
	/** Its subtasks are folded away on the screen: the marker on its line. Only a task with an open subtask keeps it. */
	readonly collapsed: boolean;
	/** The last interval, in days, of a task put off with Decide later; null for any other. */
	readonly decideLater: number | null;
	/** The day it was done or given up, written on its line when the plugin closed it; null while open or when never written. */
	readonly closedOn: LocalDate | null;
	/** Nested lines (deeper indent than the task), raw, in file order. They travel with the task. */
	readonly children: readonly string[];
}

/** A closed task's day as it is set when its status becomes `status`: today on closing, kept while it stays closed, none once open. */
export function closedOnFor(task: Task, status: TaskStatus, today: LocalDate): LocalDate | null {
	if (isOpen(status)) return null;
	return isOpen(task.status) || task.closedOn === null ? today : task.closedOn;
}

export const STATUS_CHARS: Readonly<Record<TaskStatus, string>> = {
	todo: " ",
	inProgress: "/",
	done: "x",
	cancelled: "-",
};
