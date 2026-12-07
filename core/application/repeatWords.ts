import { partsOf, weekdayOf } from "../domain/LocalDate";
import { Repeat, repeatParts, type RepeatRule, type RepeatUnit, type Weekday } from "../domain/Repeat";
import type { RepeatKind } from "../domain/RepeatDraft";
import type { LocalDate } from "../domain/Task";

function capital(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `On the 5th`: the day a monthly schedule falls on; empty for any other rule. */
export function onTheDay(rule: RepeatRule): string {
	return capital(repeatParts(rule).on ?? "");
}

/**
 * The Repeat row's value: null for weeks on a schedule (the row draws the weekdays' letters, `days`), else `Every 3
 * days`, `On the 5th`, `Every 2 months on the 5th`, `Every 3 weeks after done`.
 */
export function repeatValue(rule: RepeatRule): string | null {
	const { every, on, days, afterDone } = repeatParts(rule);
	if (afterDone) return `${capital(every)} after done`;
	if (days) return null;
	if (on) return rule.every === 1 ? capital(on) : `${capital(every)} ${on}`;
	return capital(every);
}

/** A rule in a sentence, where no row draws the week's letters: `repeatValue`, and weeks on a schedule `Every week on Mon, Wed`. */
export function repeatSentence(rule: RepeatRule): string {
	const { every, on } = repeatParts(rule);
	return repeatValue(rule) ?? `${capital(every)} ${on}`;
}

/** The words of the repeat page: its kinds, its units after Every, and the weekdays, short and whole, Monday first. */
export const REPEAT_WORDS: {
	readonly kinds: Readonly<Record<RepeatKind, string>>;
	readonly every: string;
	readonly units: Readonly<Record<RepeatUnit, string>>;
	readonly weekdays: readonly { readonly short: string; readonly name: string; readonly letter: string }[];
	readonly remove: string;
} = {
	kinds: { schedule: "Schedule", afterDone: "After done" },
	every: "Every",
	units: { day: "days", week: "weeks", month: "months" },
	weekdays: [
		{ short: "Mon", name: "Monday", letter: "M" },
		{ short: "Tue", name: "Tuesday", letter: "T" },
		{ short: "Wed", name: "Wednesday", letter: "W" },
		{ short: "Thu", name: "Thursday", letter: "T" },
		{ short: "Fri", name: "Friday", letter: "F" },
		{ short: "Sat", name: "Saturday", letter: "S" },
		{ short: "Sun", name: "Sunday", letter: "S" },
	],
	remove: "Remove repeat",
};

/** The Repeat row of a menu: its value on the right, and the weekdays of a weekly schedule, lit among the week's letters. */
export interface RepeatRow {
	/** `repeatValue`; empty for no rule and for weeks on a schedule. */
	readonly value: string;
	/** A weekly schedule's weekdays (0 Monday); null for any other rule. */
	readonly days: readonly Weekday[] | null;
}

export function repeatRow(rule: RepeatRule | null): RepeatRow {
	if (rule === null) return { value: "", days: null };
	return { value: repeatValue(rule) ?? "", days: repeatParts(rule).days };
}

const UNIT_WORDS: Readonly<Record<string, RepeatUnit>> = { day: "day", days: "day", week: "week", weeks: "week", month: "month", months: "month" };
const ALONE: Readonly<Record<string, string>> = { daily: "every day", weekly: "every week", monthly: "every month" };
const WEEKDAY_NAMES = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** A weekday by its name, whole or cut to three letters or more, any case; null for anything else. */
function weekdayNamed(word: string): Weekday | null {
	const day = word.length >= 3 ? WEEKDAY_NAMES.findIndex((name) => name.startsWith(word)) : -1;
	return day < 0 ? null : (day as Weekday);
}

/**
 * A rule written in the product's words, without its anchor (`setRepeat` anchors it at the task's day): the file's own
 * (`every 2 weeks on Mon, Fri`, `every month on the 5th`, `every 3 days when done`) and the words a rule is said in
 * (`repeatSentence`: `On the 5th`, `Every 3 weeks after done`), any case and spacing, weekdays whole or short, `daily`,
 * `weekly`, `monthly`. A week or a month without its days takes `day`'s, as the repeat page offers a new rule
 * (`repeatDraft`). Null for anything the product does not take; a `from` is never given: the core sets it.
 */
export function repeatNamed(text: string, day: LocalDate): RepeatRule | null {
	let words = text.trim().toLowerCase().replace(/\s+/g, " ");
	words = ALONE[words] ?? words;
	if (/^on the /.test(words)) words = `every month ${words}`;
	const m = /^every(?: (\d+))? (days?|weeks?|months?)(?: on (.+?))?(?: (?:when|after) (done))?$/.exec(words);
	if (!m) return null;
	const [, count, unitWord, on, done] = m;
	const every = count === undefined ? 1 : Number(count);
	const unit = UNIT_WORDS[unitWord];
	const kind: RepeatRule["kind"] = done === undefined ? "schedule" : "afterDone";
	let days: Weekday[] = [];
	let dayOfMonth: number | null = null;
	if (kind === "schedule" && unit === "week") {
		if (on === undefined) days = [weekdayOf(day)];
		else {
			const named = on.split(/\s*(?:,|&|\band\b|\s)\s*/).filter((w) => w !== "").map(weekdayNamed);
			if (named.length === 0 || named.some((d) => d === null)) return null;
			days = [...new Set(named as Weekday[])].sort((a, b) => a - b);
		}
	} else if (kind === "schedule" && unit === "month") {
		if (on === undefined) dayOfMonth = partsOf(day).day;
		else {
			const n = /^(?:the )?(\d{1,2})(?:st|nd|rd|th)?$/.exec(on);
			if (!n) return null;
			dayOfMonth = Number(n[1]);
		}
	} else if (on !== undefined) return null;
	const rule: RepeatRule = { kind, every, unit, days, dayOfMonth, from: null };
	return Repeat.problemWith(Repeat.anchored(rule, day)) === null ? rule : null;
}
