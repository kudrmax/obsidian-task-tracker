import { describe, expect, it } from "vitest";
import { inReach, NO_HOLD, type Placed, revealing, type ScrollHold, scrollHold, standing } from "../../../obsidian/ui/engine/view/listStand";

/** The heights a list draws as its rows' total and its scroll change, draw after draw. */
function draws(steps: readonly (readonly [total: number, offset: number, view?: number])[]): number[] {
	let hold: ScrollHold = NO_HOLD;
	return steps.map(([total, offset, view]) => {
		hold = scrollHold(hold, total, offset, view);
		return Math.max(hold.total, hold.floor);
	});
}

describe("room kept under a scrolled list's last row (F66)", () => {
	it("rows gone at the end of a scrolled list: its height stays, so the cards above stay under the finger", () => {
		expect(draws([[1000, 600], [926, 600]])).toEqual([1000, 1000]);
	});
	it("gives the room back as the list is scrolled up, and keeps none once its rows fill it again", () => {
		expect(draws([[1000, 600], [926, 600], [926, 560], [926, 500], [926, 600]])).toEqual([1000, 1000, 960, 926, 926]);
	});
	it("a list at its top keeps nothing: there is no scroll to hold", () => {
		expect(draws([[1000, 0], [926, 0]])).toEqual([1000, 926]);
	});
	it("gives the same hold back when nothing changed, so the list draws once", () => {
		const hold = scrollHold(NO_HOLD, 1000, 600);
		expect(scrollHold(hold, 1000, 600)).toBe(hold);
	});
	it("holds no more than keeps the scroll where it stands, so the cards never all go off the top (#76)", () => {
		expect(draws([[1000, 100, 500], [300, 100, 500]])).toEqual([1000, 600]);
	});
	it("keeps nothing once scrolled back to the top, however much it held (#76)", () => {
		expect(draws([[1000, 100, 500], [300, 100, 500], [300, 0, 500], [300, 50, 500]])).toEqual([1000, 600, 300, 300]);
	});
});

/** Cards one under another, 40 tall each. */
const list = (...ids: readonly string[]): Placed[] => ids.map((id, i) => ({ id, card: true, start: i * 40, size: 40 }));
const LONG = Array.from({ length: 30 }, (_, i) => `t${i}`);

describe("where a changed list stands (#181, #182)", () => {
	const was = { rows: list(...LONG), offset: 400 };
	it("cards gone above the view: the ones in sight keep their place on the screen", () => {
		expect(standing(was, list(...LONG.slice(4)), 200)).toBe(240);
	});
	it("the first card in sight gone: the next one keeps its place", () => {
		expect(standing(was, list(...LONG.filter((id) => id !== "t10")), 200)).toBe(360);
	});
	it("a card gone under one in sight moves nothing", () => {
		expect(standing(was, list(...LONG.filter((id) => id !== "t12")), 200)).toBe(400);
	});
	it("at its top a list stays at its top: a card come in there is seen", () => {
		expect(standing({ ...was, offset: 0 }, list("new", ...LONG), 200)).toBe(0);
	});
	it("no card in sight left: the list comes to its end, and to its top when it is short", () => {
		const left = list(...LONG.slice(0, 8));
		expect(inReach(standing(was, left, 200), left, 320, 200)).toBe(120);
		expect(inReach(400, list("t0"), 40, 200)).toBe(0);
	});
	it("one card in sight left keeps the list where it is", () => {
		expect(inReach(400, list(...LONG.slice(0, 11)), 440, 200)).toBe(400);
	});
	it("holds no room where no card stands in sight (#181)", () => {
		expect(scrollHold(scrollHold(NO_HOLD, 1200, 400, 200), 320, 400, 200, false).floor).toBe(0);
	});
	it("brings a field into sight by the least scroll, a tall one by its end", () => {
		const row = (start: number, size: number): Placed => ({ id: "entry", card: false, start, size });
		expect([revealing(400, row(480, 40), 200, 18), revealing(400, row(590, 40), 200, 18), revealing(400, row(380, 40), 200, 18), revealing(400, row(450, 500), 200, 18)]).toEqual([400, 430, 362, 750]);
	});
});
