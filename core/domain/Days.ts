import type { DayBoundary } from "./DayBoundary";
import { addDays } from "./LocalDate";
import type { Placement } from "./Placement";
import { isOpen, isSoon, type LocalDate, type SectionKey, type Slot, type TaskStatus } from "./Task";

/** The list a later day's tasks lie in: Soon, or with Soon split its near part. */
export type DatedSoon = "soon" | "soonNear";

/** What the day column stands for on a day: the list its tasks lie in, the day they get, and whether it shows that list's sections. */
export interface DayColumn {
	readonly list: "now" | DatedSoon;
	/** The day a task written there gets; null for today, which Now gives anyway. */
	readonly date: LocalDate | null;
	readonly sections: boolean;
}

/**
 * The day column on `day` (sections spec §5.1, quick-add spec §4.2): today is Now with its sections; a later day is Soon
 * (`soon`: its near part when split) with that day and its sections; a past day is Now with that day, and shows no sections.
 */
export function dayColumn(day: LocalDate, today: LocalDate, soon: DatedSoon = "soon"): DayColumn {
	if (day === today) return { list: "now", date: null, sections: true };
	return day > today ? { list: soon, date: day, sections: true } : { list: "now", date: day, sections: false };
}

/** The placement of a task for `day`: Now for today, else that day. */
export function placementOfDay(day: LocalDate, today: LocalDate): Placement {
	return day === today ? { kind: "now" } : { kind: "date", date: day };
}

/** The day a placement puts a task on: today for Now, the date for a date, none for a list without days. */
export function dayOfPlacement(placement: Placement, today: LocalDate): LocalDate | null {
	if (placement.kind === "now") return today;
	return placement.kind === "date" ? placement.date : null;
}

/**
 * The day a task stands on: its slot's, by `boundary` as the timeline places it (00:30 after a day that starts at 5 is
 * that day's night), today for Now, else its due date. `section` is its task's for a subtask.
 */
export function dayOfTask(section: SectionKey, task: { readonly slot: Slot | null; readonly dueDate: LocalDate | null }, today: LocalDate, boundary: DayBoundary): LocalDate | null {
	if (task.slot) return boundary.dayOfSlot(task.slot);
	return section === "now" ? today : task.dueDate;
}

/** A closed task is put off nowhere: one in Done, nor a closed subtask, which stays under its task (#205). */
export function canPostpone(section: SectionKey, status: TaskStatus): boolean {
	return section !== "done" && isOpen(status);
}

/** A due date can be taken off, except today's: a task for today is in Now by that date. */
export function canRemoveDue(dueDate: LocalDate | null, today: LocalDate): boolean {
	return dueDate !== null && dueDate !== today;
}

/** Where a task shows on the screens: a list without days, or the day it stands on. */
export type TaskScreen = { readonly kind: "list"; readonly list: "done" | "inbox" | "backlog" | "soon" | "soonFar" | "soonNear" } | { readonly kind: "day"; readonly date: LocalDate };

/**
 * The screen of a task in `section` (its task's for a subtask) standing on `day` (`dayOfTask`): Done, Inbox and Backlog
 * their own; else its day, without one its Soon (a part's own; above both parts' headings the near part's).
 */
export function taskScreen(section: SectionKey, day: LocalDate | null): TaskScreen {
	if (section === "done" || section === "inbox" || section === "backlog") return { kind: "list", list: section };
	if (day !== null) return { kind: "day", date: day };
	return { kind: "list", list: isSoon(section) ? section : "soon" };
}

/** How a day stands to today. */
export type DayRelation = "today" | "tomorrow" | "yesterday" | "other";

export function dayRelation(date: LocalDate, today: LocalDate): DayRelation {
	if (date === today) return "today";
	if (date === addDays(today, 1)) return "tomorrow";
	return date === addDays(today, -1) ? "yesterday" : "other";
}
