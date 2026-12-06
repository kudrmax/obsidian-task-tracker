import { describe, expect, it } from "vitest";
import type { RepeatRule } from "../../core/application/contracts";
import { onTheDay, repeatNamed, repeatRow, repeatSentence, repeatValue } from "../../core/application/repeatWords";

const rule = (over: Partial<RepeatRule>): RepeatRule => ({ kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null, ...over });

describe("repeatValue", () => {
	it("weeks on a schedule: none, the row draws the week's letters", () => {
		expect(repeatValue(rule({ unit: "week", days: [0, 2, 4] }))).toBeNull();
		expect(repeatValue(rule({ every: 3, unit: "week", days: [4], from: "2026-11-06" }))).toBeNull();
	});

	it("days on a schedule", () => {
		expect(repeatValue(rule({}))).toBe("Every day");
		expect(repeatValue(rule({ every: 3, from: "2026-11-04" }))).toBe("Every 3 days");
	});

	it("months on a schedule", () => {
		expect(repeatValue(rule({ unit: "month", dayOfMonth: 5 }))).toBe("On the 5th");
		expect(repeatValue(rule({ every: 2, unit: "month", dayOfMonth: 5, from: "2026-11-05" }))).toBe("Every 2 months on the 5th");
	});

	it("after done", () => {
		expect(repeatValue(rule({ kind: "afterDone", every: 3, unit: "week" }))).toBe("Every 3 weeks after done");
		expect(repeatValue(rule({ kind: "afterDone", unit: "day" }))).toBe("Every day after done");
		expect(repeatValue(rule({ kind: "afterDone", every: 2, unit: "month" }))).toBe("Every 2 months after done");
	});
});

describe("repeatSentence", () => {
	it("is the row's value, and for weeks on a schedule their days in words", () => {
		expect(repeatSentence(rule({ unit: "week", days: [0, 2] }))).toBe("Every week on Mon, Wed");
		expect(repeatSentence(rule({ every: 3, unit: "week", days: [4], from: "2026-11-06" }))).toBe("Every 3 weeks on Fri");
		expect(repeatSentence(rule({ every: 3, from: "2026-11-04" }))).toBe("Every 3 days");
		expect(repeatSentence(rule({ kind: "afterDone", every: 3, unit: "day" }))).toBe("Every 3 days after done");
	});
});

describe("onTheDay", () => {
	it("the day a monthly schedule falls on, worded by the domain", () => {
		expect(onTheDay(rule({ unit: "month", dayOfMonth: 22 }))).toBe("On the 22nd");
		expect(onTheDay(rule({}))).toBe("");
	});
});

describe("repeatRow", () => {
	it("words the rule for the menu's Repeat row: the value, or the weekdays of a weekly schedule", () => {
		expect(repeatRow(null)).toEqual({ value: "", days: null });
		expect(repeatRow(rule({ every: 3 }))).toEqual({ value: "Every 3 days", days: null });
		expect(repeatRow(rule({ unit: "week", days: [0, 4] }))).toEqual({ value: "", days: [0, 4] });
	});
});

describe("repeatNamed: a rule in the product's words, as the agents' program takes it", () => {
	/** Wednesday 18 November 2026: the day a new rule is drawn from (`repeatDay`). */
	const DAY = "2026-11-18";
	const named = (text: string) => repeatNamed(text, DAY);

	it("the file's own words, without the anchor", () => {
		expect(named("every day")).toEqual(rule({}));
		expect(named("every 3 days")).toEqual(rule({ every: 3 }));
		expect(named("every week on Mon, Wed")).toEqual(rule({ unit: "week", days: [0, 2] }));
		expect(named("every 2 weeks on Fri")).toEqual(rule({ every: 2, unit: "week", days: [4] }));
		expect(named("every month on the 5th")).toEqual(rule({ unit: "month", dayOfMonth: 5 }));
		expect(named("every 2 months on the 31st")).toEqual(rule({ every: 2, unit: "month", dayOfMonth: 31 }));
		expect(named("every 3 days when done")).toEqual(rule({ kind: "afterDone", every: 3 }));
		expect(named("every month when done")).toEqual(rule({ kind: "afterDone", unit: "month" }));
	});

	it("the words the program answers a repeat in read back as the same rule", () => {
		for (const r of [rule({}), rule({ every: 3 }), rule({ unit: "week", days: [0, 2, 4] }), rule({ every: 2, unit: "week", days: [6] }), rule({ unit: "month", dayOfMonth: 5 }), rule({ every: 2, unit: "month", dayOfMonth: 22 }), rule({ kind: "afterDone", every: 3, unit: "week" })]) {
			expect(named(repeatSentence(r))).toEqual(r);
		}
	});

	it("loosely written: any case and spacing, whole weekday names, and, a bare day of the month, daily/weekly/monthly", () => {
		expect(named("  Every  Week on monday and Friday ")).toEqual(rule({ unit: "week", days: [0, 4] }));
		expect(named("every week on fri, mon, fri")).toEqual(rule({ unit: "week", days: [0, 4] }));
		expect(named("every month on 5")).toEqual(rule({ unit: "month", dayOfMonth: 5 }));
		expect(named("daily")).toEqual(rule({}));
		expect(named("every 2 week on tue")).toEqual(rule({ every: 2, unit: "week", days: [1] }));
	});

	it("a week or a month without its days takes the day's, as the repeat page offers a new rule", () => {
		expect(named("every week")).toEqual(rule({ unit: "week", days: [2] }));
		expect(named("weekly")).toEqual(rule({ unit: "week", days: [2] }));
		expect(named("every 2 months")).toEqual(rule({ every: 2, unit: "month", dayOfMonth: 18 }));
	});

	it("anything the product does not take: null", () => {
		for (const text of ["", "sometimes", "every 0 days", "every day on Mon", "every week on Funday", "every month on the 32nd", "every week on Mon when done", "every 3 days from 2026-11-01", "every -1 weeks", "every 1.5 days"]) {
			expect(named(text)).toBeNull();
		}
	});
});
