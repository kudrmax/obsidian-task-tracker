import { describe, expect, it } from "vitest";
import { automaticDeferral, deferralTo, firstDecideLaterDay, nextInterval, spreadDays } from "../../core/domain/decideLater";

const T = "2026-12-23";
const ALMOST_ONE = 1 - Number.EPSILON;

describe("the ladder of Decide later", () => {
	it("goes 3, 7, 14 and stays at 14", () => {
		expect([null, 3, 7, 14].map(nextInterval)).toEqual([3, 7, 14, 14]);
	});

	it("goes on from any picked interval to the first longer step", () => {
		expect([1, 2, 4, 5, 6, 8, 13, 15, 31].map(nextInterval)).toEqual([3, 3, 7, 7, 7, 14, 14, 14, 14]);
	});

	it.each([[3, 2, 4], [7, 5, 9], [14, 11, 17]])("spreads %i days over %i to %i, each day as likely", (step, from, to) => {
		expect([spreadDays(step, 0), spreadDays(step, ALMOST_ONE)]).toEqual([from, to]);
		const days = to - from + 1;
		expect(Array.from({ length: days }, (_, i) => spreadDays(step, (i + 0.5) / days))).toEqual(Array.from({ length: days }, (_, i) => from + i));
	});

	it("counts from today and keeps the step without its spread", () => {
		expect(automaticDeferral(null, T, 0)).toEqual({ date: "2026-12-25", interval: 3 });
		expect(automaticDeferral(3, T, 0.5)).toEqual({ date: "2026-12-30", interval: 7 });
		expect(automaticDeferral(14, T, ALMOST_ONE)).toEqual({ date: "2027-01-09", interval: 14 });
	});

	it("takes a picked day as it is, its distance the interval; today and a day gone are none", () => {
		expect(deferralTo("2026-12-26", T)).toEqual({ date: "2026-12-26", interval: 3 });
		expect(deferralTo("2027-01-23", T)).toEqual({ date: "2027-01-23", interval: 31 });
		expect(firstDecideLaterDay(T)).toBe("2026-12-24");
		expect(deferralTo("2026-12-24", T)).toEqual({ date: "2026-12-24", interval: 1 });
		expect([deferralTo(T, T), deferralTo("2026-12-22", T)]).toEqual([null, null]);
	});
});
