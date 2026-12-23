import { addDays, daysBetween } from "./LocalDate";
import type { GroupName, LocalDate } from "./Task";

/**
 * The name of the section a day draws its put-off tasks in, for what knows a section by its name alone: it reads «Decide
 * later» and ends in a mark no line keeps, so no section of the file, typed or written by hand, is ever named so.
 */
export const DECIDE_LATER_GROUP = "Decide later\uFEFF";

/** The days Automatically puts a task off by, each time further, the last one kept. */
const LADDER = [3, 7, 14] as const;
/** A step spreads by a fifth of itself, rounded up, to either side: tasks put off together come back on different days. */
const SPREAD_SHARE = 5;

/** The section a list draws the task in: its own, or Decide later for a task put off. */
export function drawnGroup(task: { readonly group: GroupName; readonly decideLater: number | null }): GroupName {
	return task.decideLater === null ? task.group : DECIDE_LATER_GROUP;
}

/** Until when a task is put off, and the interval its line keeps: what the next Automatically goes on from. */
export interface Deferral {
	readonly date: LocalDate;
	readonly interval: number;
}

/** The first step of the ladder longer than the last interval; none longer: its last one. */
export function nextInterval(last: number | null): number {
	return LADDER.find((step) => step > (last ?? 0)) ?? LADDER[LADDER.length - 1];
}

/** `step` spread by `random`, a number in [0, 1), each whole day of the spread as likely as another. */
export function spreadDays(step: number, random: number): number {
	const spread = Math.ceil(step / SPREAD_SHARE);
	return step - spread + Math.floor(random * (2 * spread + 1));
}

/** The first day a task may be put off to: tomorrow. */
export function firstDecideLaterDay(today: LocalDate): LocalDate {
	return addDays(today, 1);
}

/** Automatically: the next step from today, spread; the interval kept is the step itself. */
export function automaticDeferral(last: number | null, today: LocalDate, random: number): Deferral {
	const interval = nextInterval(last);
	return { date: addDays(today, spreadDays(interval, random)), interval };
}

/** A day picked: that very day, the interval as many days as it is away; null for today or a day gone. */
export function deferralTo(date: LocalDate, today: LocalDate): Deferral | null {
	return date < firstDecideLaterDay(today) ? null : { date, interval: daysBetween(today, date) };
}
