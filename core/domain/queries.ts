import { DayBoundary } from "./DayBoundary";
import { type DatedSoon, dayColumn } from "./Days";
import type { GroupedList } from "./Lists";
import { isOpen, type GroupName, type LocalDate } from "./Task";
import { type TaskDocument, type TaskEntry, ungroupedIndex } from "./TaskDocument";
import { keepsRepeat } from "./wholeTask";

function slottedOnDate(entry: TaskEntry, date: LocalDate, boundary: DayBoundary): boolean {
	return entry.task.slot !== null && boundary.dayOfSlot(entry.task.slot) === date;
}

function listed(doc: TaskDocument): readonly TaskEntry[] {
	return [...doc.tasks("now"), ...doc.soonKeys().flatMap((key) => doc.tasks(key))];
}

/** The Day column: today it is Now, another day D the tasks of Now and Soon due on D. Slotted ones are on the timeline. */
export function dayList(doc: TaskDocument, date: LocalDate, today: LocalDate, boundary = DayBoundary.MIDNIGHT): readonly TaskEntry[] {
	const shown = (e: TaskEntry): boolean =>
		date === today ? e.section === "now" || e.task.dueDate === date : e.task.dueDate === date;
	return listed(doc).filter((e) => shown(e) && !slottedOnDate(e, date, boundary));
}

/** The timeline's tasks of `date`, by the time each is put on, ties in file order. */
export function slottedOn(doc: TaskDocument, date: LocalDate, boundary = DayBoundary.MIDNIGHT): readonly TaskEntry[] {
	const start = (e: TaskEntry): number => boundary.spanOf(e.task.slot!, date).start;
	return listed(doc)
		.filter((e) => slottedOnDate(e, date, boundary))
		.sort((a, b) => start(a) - start(b));
}

/** Unfinished tasks of Now and Soon that are put on a time, on any day. */
export function openSlotted(doc: TaskDocument): readonly TaskEntry[] {
	return listed(doc).filter((e) => e.task.slot !== null && isOpen(e.task.status));
}

/** The Soon column (`list`, or a part's column): Soon is everything not for today, and the column shows the part of it without a date. */
export function soonWithoutDate(doc: TaskDocument, list: "soon" | "soonFar" | "soonNear" = "soon"): readonly TaskEntry[] {
	const own = doc.tasks(list);
	const above = list === "soonNear" ? doc.tasks("soon") : [];
	return [...above, ...own].filter((e) => e.task.dueDate === null && e.task.slot === null);
}

export function inboxList(doc: TaskDocument): readonly TaskEntry[] {
	return doc.tasks("inbox");
}

export function backlogList(doc: TaskDocument): readonly TaskEntry[] {
	return doc.tasks("backlog");
}

/** An open whole task may repeat; a closed one repeats no more, a subtask only with its task. */
export function repeatable(entry: TaskEntry): boolean {
	return isOpen(entry.task.status) && keepsRepeat(entry);
}

/** A column that shows a list's sections: Inbox, Backlog, Soon without a date, or the day column on `date`. */
export type Column = { readonly kind: "inbox" | "backlog" | "soon" | "soonFar" | "soonNear" } | { readonly kind: "day"; readonly date: LocalDate };

/** A group of a list as a column shows it: the tasks of its own it shows, in screen order. */
export interface ColumnGroup {
	readonly list: GroupedList;
	/** Its place among the list's groups. */
	readonly index: number;
	readonly name: GroupName;
	readonly entries: readonly TaskEntry[];
}

/** The list whose sections the column shows (`soon`, where a later day's tasks lie); null for a past day, which shows none. */
export function columnList(column: Column, today: LocalDate, soon: DatedSoon = "soon"): GroupedList | null {
	if (column.kind !== "day") return column.kind;
	const day = dayColumn(column.date, today, soon);
	return day.sections ? day.list : null;
}

/**
 * The column's groups in screen order (empty sections spec §5.1): those with tasks the column shows, and the empty
 * sections of its list, with no task in the file. The tasks of another list (Now's on a later day, Soon's far part's)
 * lead the section of their own name; the sections its list lacks come last, their `index` -1. A task put off is in
 * none of them: the day draws it in Decide later.
 */
export function columnGroups(doc: TaskDocument, column: Column, today: LocalDate, boundary = DayBoundary.MIDNIGHT): readonly ColumnGroup[] {
	const list = columnList(column, today, doc.daySoon());
	if (list === null) return [];
	const all = column.kind === "day" ? dayList(doc, column.date, today, boundary) : column.kind === "soon" || column.kind === "soonFar" || column.kind === "soonNear" ? soonWithoutDate(doc, column.kind) : doc.tasks(list);
	const shown = all.filter((e) => e.task.decideLater === null);
	const groups = doc.groups(list);
	const ungrouped = ungroupedIndex(groups);
	const others = shown.filter((e) => e.section !== list);
	const own = groups
		.map((g) => ({ list, index: g.index, name: g.name, entries: [...others.filter((e) => (g.index === ungrouped ? e.group === null : e.group === g.name)), ...shown.filter((e) => e.section === list && g.entries.includes(e))] }))
		.filter((g, i) => g.entries.length > 0 || (groups[i].heading && g.name !== null && groups[i].entries.length === 0));
	const lacked = [...new Set(others.map((e) => e.group))].filter((name) => name !== null && !groups.some((g) => g.name === name));
	return [...own, ...lacked.map((name) => ({ list, index: -1, name, entries: others.filter((e) => e.group === name) }))];
}
