import { describe, expect, it } from "vitest";
import { layoutShareAt, layoutWidths } from "../../core/application/contracts";
import { funnelModel } from "../../core/application/funnelModel";
import { LIST_WIDTHS } from "../../core/application/listWidth";
import { entryPlaces, placeChoices } from "../../core/application/placeChoices";
import { funnelPlaceOf, funnelPlaceShowing, shownLists, stepFunnel } from "../../core/application/screenPlaces";
import { viewLayout } from "../../core/application/viewLayout";
import { rowLists, viewEntryLists } from "../../core/application/viewModes";
import { DEFAULT_SETTINGS } from "../../core/settings";

/** The funnel as both frontends draw it, Soon whole or split (spec 2026-11-30): nothing of it is listed in a frontend. */

const T = "2026-11-30";
const SPLIT = funnelModel({ ...DEFAULT_SETTINGS, soonSplit: true });
const WHOLE = funnelModel(DEFAULT_SETTINGS);
const NAMES = { inbox: "Inbox", backlog: "Backlog", soon: "Soon", soonFar: "This month", soonNear: "This week", day: null } as const;
const title = (list: keyof typeof NAMES) => NAMES[list];
const DIVIDER = 16;

describe("the funnel's model", () => {
	it("whole: Inbox–Soon, Soon–the day, the day–its calendar, the wheel's four icons", () => {
		expect(WHOLE.split).toBe(false);
		expect(WHOLE.strip).toEqual(["inbox", "soon", "day", "timeline"]);
		expect(WHOLE.stops.map((s) => [s.place, s.columns, s.halves])).toEqual([
			["inbox", ["inbox", "soon"], true],
			["soon", ["soon", "day"], true],
			["calendar", ["day", "timeline"], false],
		]);
		expect(WHOLE.wheel.map((w) => [w.key, w.name, w.shows])).toEqual([
			["inbox", "Inbox", "inbox"],
			["soon", "Soon", "soon"],
			["now", "Now", "day"],
			["calendar", "Calendar", null],
		]);
	});

	it("split: four stops, each list's position split in half, the divider at the day's calendar alone; one wheel icon more", () => {
		expect(SPLIT.strip).toEqual(["inbox", "soonFar", "soonNear", "day", "timeline"]);
		expect(SPLIT.places).toEqual(["inbox", "soonFar", "soonNear", "calendar"]);
		expect(SPLIT.stops.map((s) => [s.place, s.columns, s.lists, s.halves])).toEqual([
			["inbox", ["inbox", "soonFar"], ["inbox", "backlog", "soonFar"], true],
			["soonFar", ["soonFar", "soonNear"], ["soonFar", "soonNear"], true],
			["soonNear", ["soonNear", "day"], ["soonNear", "day"], true],
			["calendar", ["day", "timeline"], ["day"], false],
		]);
		expect(SPLIT.wheel.map((w) => [w.key, w.name, w.shows])).toEqual([
			["inbox", "Inbox", "inbox"],
			["soonFar", "This month", "soonFar"],
			["soonNear", "This week", "soonNear"],
			["now", "Now", "day"],
			["calendar", "Calendar", null],
		]);
	});

	it("names every list and the wheel's icons from the settings", () => {
		const named = funnelModel({ soonSplit: true, sections: { ...DEFAULT_SETTINGS.sections, inbox: "Входящие", soonFar: "Месяц", soonNear: "Неделя", now: "Сейчас" } });
		expect(named.wheel.map((w) => w.name)).toEqual(["Входящие", "Месяц", "Неделя", "Сейчас", "Calendar"]);
		expect(named.names).toMatchObject({ inbox: "Входящие", soonFar: "Месяц", soonNear: "Неделя", now: "Сейчас", backlog: "Backlog", done: "Done" });
	});
});

describe("the funnel's walk with Soon split", () => {
	it("one swipe moves one stop, from Inbox to the calendar, then by days", () => {
		expect(stepFunnel({ mode: "inbox", date: T }, 1, T, true)).toEqual({ mode: "soonFar", date: T });
		expect(stepFunnel({ mode: "soonFar", date: T }, 1, T, true)).toEqual({ mode: "soonNear", date: T });
		expect(stepFunnel({ mode: "soonNear", date: T }, 1, T, true)).toEqual({ mode: "calendar", date: T });
		expect(stepFunnel({ mode: "calendar", date: T }, -1, T, true)).toEqual({ mode: "soonNear", date: T });
		expect(stepFunnel({ mode: "inbox", date: T }, -1, T, true)).toBeNull();
		expect(stepFunnel({ mode: "done", date: T }, 1, T, true)).toEqual({ mode: "inbox", date: T });
	});

	it("a place of the other Soon steps from the one it stands for", () => {
		expect(stepFunnel({ mode: "soon", date: T }, -1, T, true)).toEqual({ mode: "soonFar", date: T });
		expect(stepFunnel({ mode: "soonFar", date: T }, 1, T, false)).toEqual({ mode: "calendar", date: T });
	});

	it("brings a list into sight at the nearest stop showing it, the stop itself while it does", () => {
		expect(funnelPlaceShowing("soonFar", "inbox", true)).toBe("inbox");
		expect(funnelPlaceShowing("soonNear", "inbox", true)).toBe("soonFar");
		expect(funnelPlaceShowing("soonNear", "calendar", true)).toBe("soonNear");
		expect(funnelPlaceShowing("backlog", "soonNear", true)).toBe("inbox");
		expect(funnelPlaceShowing("soon", "inbox", true)).toBe("soonFar");
		expect(funnelPlaceShowing("soonFar", "calendar", false)).toBe("soon");
	});

	it("keeps a saved place as the Soon at hand has it", () => {
		expect(funnelPlaceOf("soon", true)).toBe("soonNear");
		expect(funnelPlaceOf("soonFar", false)).toBe("soon");
		expect(funnelPlaceOf("soonFar", true)).toBe("soonFar");
		expect(funnelPlaceOf(1, true)).toBe("soonNear");
	});

	it("names the lists each stop shows, and the lists a field stands in", () => {
		expect(shownLists("inbox", true)).toEqual(["inbox", "backlog", "soonFar"]);
		expect(shownLists("inbox", false)).toEqual(["inbox", "backlog", "soon"]);
		expect(viewEntryLists("twoColumns", "soonFar", true)).toEqual(["soonFar", "soonNear"]);
		expect(viewEntryLists("allColumns", "inbox", true)).toEqual(["inbox", "backlog", "soonFar", "soonNear", "day"]);
		expect(rowLists(true)).toEqual(["inbox", "backlog", "soonFar", "soonNear", "day"]);
	});

	it("offers both parts in Soon's place among the place tiles", () => {
		expect(entryPlaces(true)).toEqual(["inbox", "backlog", "soonFar", "soonNear", "now"]);
		expect(placeChoices({ kind: "soonFar" }, entryPlaces(true)).map((c) => [c.kind, c.on])).toEqual([
			["inbox", false],
			["backlog", false],
			["soonFar", true],
			["soonNear", false],
			["now", false],
			["date", false],
		]);
	});
});

describe("the view's layout with Soon split", () => {
	it("two columns: the ribbon's columns, both parts in halves", () => {
		const layout = viewLayout("twoColumns", false, title, true);
		expect(layout.columns.map((c) => [c.id, c.width, c.lists.map((l) => l.title)])).toEqual([
			["inbox", "half", ["Inbox", "Backlog"]],
			["soonFar", "half", ["This month"]],
			["soonNear", "half", ["This week"]],
			["day", "list", [null]],
			["timeline", "rest", []],
		]);
	});

	it("all columns: four lists of one width, equal to the timeline in the middle", () => {
		const layout = viewLayout("allColumns", false, title, true);
		expect(layout.columns.map((c) => c.id)).toEqual(["inbox", "soonFar", "soonNear", "day", "timeline"]);
		const middle = layoutWidths(layout, 0.5, 1280, DIVIDER)!;
		const room = 1280 - 4 * DIVIDER;
		expect(middle.widths.map((w) => Math.round(w * 100) / 100)).toEqual(Array(5).fill(Math.round((room / 5) * 100) / 100));
		expect(middle.divider!.center).toBeCloseTo(middle.divider!.width);
	});

	it("all columns never overflow a 1280-pt window: each list keeps its least width, the timeline gives way first", () => {
		const layout = viewLayout("allColumns", false, title, true);
		for (const share of [0, 0.2, 0.5, 0.8, 1]) {
			const { widths } = layoutWidths(layout, share, 1280, DIVIDER)!;
			expect(widths.slice(0, 4).every((w) => w >= LIST_WIDTHS.min)).toBe(true);
			expect(widths.reduce((sum, w) => sum + w, 0) + 4 * DIVIDER).toBeLessThanOrEqual(1280 + 1e-9);
			expect(widths[4]).toBeGreaterThanOrEqual(LIST_WIDTHS.min - 1e-9);
		}
		const narrow = layoutWidths(layout, 0.5, 500, DIVIDER)!;
		expect(narrow.widths.slice(0, 4)).toEqual(Array(4).fill(LIST_WIDTHS.min));
		expect(narrow.widths[4]).toBe(0);
	});

	it("the divider let go saves the share it reads back", () => {
		const layout = viewLayout("allColumns", false, title, true);
		const at = layoutWidths(layout, 0.3, 1600, DIVIDER)!;
		expect(layoutShareAt(layout, at.divider!.width, 1600, DIVIDER)).toBeCloseTo(0.3);
	});

	it("rows: the parts in Soon's place", () => {
		const layout = viewLayout("rows", false, title, true);
		expect(layout.stack?.lists).toEqual(["inbox", "backlog", "soonFar", "soonNear", "day"]);
	});

	it("whole, every mode as before", () => {
		expect(viewLayout("allColumns", false, title).columns.map((c) => c.id)).toEqual(["inbox", "soon", "day", "timeline"]);
		expect(viewLayout("twoColumns", false, title, false)).toEqual(viewLayout("twoColumns", false, title));
	});
});
