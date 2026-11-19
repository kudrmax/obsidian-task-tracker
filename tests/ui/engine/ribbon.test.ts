// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { columnsFile } from "../../../obsidian/stand/mockData";
import { MockPort } from "../../../obsidian/stand/MockPort";
import { swipeStep } from "../../../obsidian/ui/engine/gestures/swipeStep";
import { DEFAULT_SHARE, dividerAt, edgeGive, listShareOf, listWidths, placeOf, ribbonFrame, stepFrom, stopDistance } from "../../../obsidian/ui/engine/layout/columns";
import { createScreenStore } from "../../../obsidian/ui/engine/store";

const NOW = new Date(2026, 10, 18, 14, 20);

function screen() {
	const port = new MockPort(() => NOW);
	port.delay = 0;
	port.reset(columnsFile(NOW));
	return { port, store: createScreenStore(port) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const titlesOf = (store: ReturnType<typeof screen>["store"], list: "inbox" | "backlog" | "soon" | "day") =>
	store.getState().shown.lists[list].rows.flatMap((row) => (row.kind === "task" ? [store.getState().shown.cards[row.id].title] : []));

/**
 * Max asked twice (CLAUDE.md, «Behaviours Max had to ask for twice»): one swipe of the lists moves them one place, never
 * two, from the very first swipe after launch. In the engine a finger's landing is `swipeStep` (the plugin's
 * `swipeLanding`) and where a step leads is `stepFrom`; the store takes one step per stroke or key.
 */
describe("one swipe, one place (Max)", () => {
	it("a swipe lands at most one place away whatever its length or speed", () => {
		for (const moved of [-900, -300, -100, -10, 0, 10, 100, 300, 900]) for (const speed of [-5, -0.3, -0.1, 0, 0.1, 0.3, 5]) expect(Math.abs(swipeStep(moved, 195, speed))).toBeLessThanOrEqual(1);
	});

	it("past half the way it goes on, short of it it comes back, a flick goes its way and one against the drawn way springs back", () => {
		expect(swipeStep(100, 195, 0)).toBe(1);
		expect(swipeStep(90, 195, 0)).toBe(0);
		expect(swipeStep(-100, 195, 0)).toBe(-1);
		expect(swipeStep(20, 195, 0.3)).toBe(1);
		expect(swipeStep(-20, 195, -0.5)).toBe(-1);
		expect(swipeStep(150, 195, -0.5)).toBe(0);
		expect(swipeStep(0, 195, 1)).toBe(0);
	});

	it("a step leads to the next stop; past the calendar to a day; nothing before Inbox", () => {
		expect(stepFrom("calendar", true, -1)).toEqual({ kind: "stop", stop: "soon" });
		expect(stepFrom("soon", true, -1)).toEqual({ kind: "stop", stop: "inbox" });
		expect(stepFrom("inbox", true, -1)).toBeNull();
		expect(stepFrom("inbox", true, 1)).toEqual({ kind: "stop", stop: "soon" });
		expect(stepFrom("calendar", true, 1)).toEqual({ kind: "day" });
		expect(stepFrom("calendar", false, -1)).toEqual({ kind: "day" });
	});

	it("the first step after the screen opens moves the ribbon one stop, and one per step after", () => {
		const { store } = screen();
		expect(store.getState().stop).toBe("calendar");
		store.getState().step(-1);
		expect(store.getState().stop).toBe("soon");
		store.getState().step(-1);
		expect(store.getState().stop).toBe("inbox");
		store.getState().step(-1);
		expect(store.getState().stop).toBe("inbox");
		store.getState().step(1);
		expect(store.getState().stop).toBe("soon");
	});

	it("past the day's calendar a step turns one day, and a step during the slide waits for it to land", () => {
		const { store } = screen();
		store.getState().step(1);
		expect(store.getState()).toMatchObject({ stop: "calendar", dayOffset: 1, companion: { day: 0, side: -1 }, arrival: { seq: 1, way: 1 } });
		expect(store.getState().shown.day.title).toBe("Tomorrow");
		store.getState().step(1);
		expect(store.getState().dayOffset).toBe(1);
		expect(store.getState().queue).toEqual([{ step: 1 }]);
		store.getState().settleDay();
		expect(store.getState()).toMatchObject({ dayOffset: 2, companion: { day: 1, side: -1 }, queue: [] });
		store.getState().settleDay();
		store.getState().step(-1);
		store.getState().settleDay();
		store.getState().step(-1);
		store.getState().settleDay();
		expect(store.getState().dayOffset).toBe(0);
		store.getState().step(-1);
		expect(store.getState()).toMatchObject({ stop: "soon", dayOffset: 0 });
	});

	it("steps waiting for a slide are read where they lead when their turn comes: from today back is Soon, not yesterday", () => {
		const { store } = screen();
		store.getState().step(1);
		store.getState().step(-1);
		store.getState().step(-1);
		store.getState().settleDay();
		expect(store.getState()).toMatchObject({ dayOffset: 0, stop: "calendar" });
		store.getState().settleDay();
		expect(store.getState()).toMatchObject({ dayOffset: 0, stop: "soon", queue: [] });
	});
});

/**
 * Max asked twice (CLAUDE.md, «Behaviours Max had to ask for twice»): at Inbox and at Soon the two columns split the screen
 * in half; the divider sets the day list against the calendar at Today only. The stylesheet lays the strip out from
 * `ribbonFrame`: `dayList` 0 is the day's list as a half column, 1 as the divider's width.
 */
describe("halves at Inbox and Soon, the divider at the calendar only (Max)", () => {
	it("at Inbox and at Soon the day's list is a half column; at the calendar it is the divider's", () => {
		expect(ribbonFrame(placeOf("inbox"))).toEqual({ shift: 0, dayList: 0 });
		expect(ribbonFrame(placeOf("soon"))).toEqual({ shift: 1, dayList: 0 });
		expect(ribbonFrame(placeOf("calendar"))).toEqual({ shift: 2, dayList: 1 });
	});

	it("between Soon and the calendar the day's list turns from the one width to the other with the strip, and only there", () => {
		expect(ribbonFrame(0.5).dayList).toBe(0);
		expect(ribbonFrame(1.5)).toEqual({ shift: 1.5, dayList: 0.5 });
		expect(ribbonFrame(-0.2)).toEqual({ shift: -0.2, dayList: 0 });
	});

	it("one stop is half the window and the divider", () => {
		expect(stopDistance(390)).toBe(203);
	});
});

describe("the divider (the core's listWidths and dividerAt, carried)", () => {
	it("on a phone the list stays within the design's bounds; a wider window lets it grow until the calendar is as narrow", () => {
		expect(listWidths(DEFAULT_SHARE, 390)).toEqual({ width: 187, min: 110, max: 280, center: 187 });
		expect(listWidths(0.1, 390).width).toBe(110);
		expect(listWidths(0.95, 390).width).toBe(280);
		expect(listWidths(0.95, 1280).width).toBeCloseTo(1264 - 110);
		expect(listShareOf(187, 390)).toBeCloseTo(0.5);
	});

	it("brought slowly near the middle it holds to it; a fast drag passes by", () => {
		const widths = listWidths(0, 1000);
		expect(dividerAt(widths.center + 5, widths, 0.05)).toEqual({ width: widths.center, snapped: true });
		expect(dividerAt(widths.center + 5, widths, 0.5)).toEqual({ width: Math.round(widths.center + 5), snapped: false });
		expect(dividerAt(50, widths, 0)).toEqual({ width: 110, snapped: false });
	});
});

describe("the row's end", () => {
	it("past Inbox the screen gives a little, less and less, never a whole width", () => {
		expect(edgeGive(0, 390)).toBe(0);
		expect(edgeGive(100, 390)).toBeGreaterThan(0);
		expect(edgeGive(100, 390)).toBeLessThan(100);
		expect(edgeGive(5000, 390)).toBeLessThan(390);
		expect(edgeGive(-100, 390)).toBe(-edgeGive(100, 390));
	});
});

describe("the day's title and the day's slide", () => {
	it("an arrow turns one day, the title goes back to today in one slide from wherever the day is", () => {
		const { store } = screen();
		store.getState().turnDay(1);
		store.getState().settleDay();
		store.getState().turnDay(1);
		store.getState().settleDay();
		store.getState().turnDay(1);
		store.getState().settleDay();
		expect(store.getState().dayOffset).toBe(3);
		store.getState().toToday();
		expect(store.getState()).toMatchObject({ dayOffset: 0, companion: { day: 3, side: 1 }, arrival: { way: -1 } });
		store.getState().settleDay();
		store.getState().turnDay(-1);
		expect(store.getState()).toMatchObject({ dayOffset: -1, companion: { day: 0, side: 1 } });
		expect(store.getState().shown.day.title).toBe("Yesterday");
	});

	it("quick taps wait their turn; a finger catching the slide drops them", () => {
		const { store } = screen();
		store.getState().turnDay(1);
		store.getState().turnDay(1);
		store.getState().turnDay(1);
		expect(store.getState().queue).toEqual([1, 1]);
		store.getState().dropTurns();
		store.getState().settleDay();
		expect(store.getState()).toMatchObject({ dayOffset: 1, companion: null, queue: [] });
	});

	it("a finger drawing the next day in keeps both days' data, and the one let go there becomes the shown day", () => {
		const { store } = screen();
		store.getState().peek(1, 1);
		expect(store.getState().days[1].shown.day.title).toBe("Tomorrow");
		expect(titlesOf(store, "day")).toContain("Сегодня: разобрать почту");
		store.getState().arrive();
		expect(titlesOf(store, "day")).toContain("Завтра: забрать посылку");
		expect(store.getState().days[0].shown.day.title).toBe("Today");
		expect(store.getState().shown.day.blocks.map((b) => store.getState().shown.cards[b.id].title)).toEqual(["Завтра: тренировка", "Завтра: ревью дизайна"]);
	});
});

describe("Undo and the cards that come and go", () => {
	it("a task done leaves its list; Undo brings it back where it stood", async () => {
		const { store } = screen();
		store.getState().start();
		const id = store.getState().shown.lists.day.rows.find((r) => r.kind === "task")!.id;
		expect(store.getState().read.canUndo).toBe(false);
		store.getState().act(id, "done");
		await settle();
		await settle();
		expect(store.getState().gone.has(id)).toBe(true);
		expect(store.getState().shown.lists.day.rows.some((r) => r.id === id)).toBe(false);
		expect(store.getState().read.canUndo).toBe(true);
		store.getState().undo();
		await settle();
		await settle();
		expect(store.getState().fresh.has(id)).toBe(true);
		expect(store.getState().shown.lists.day.rows.find((r) => r.kind === "task")!.id).toBe(id);
		expect(store.getState().read.canUndo).toBe(false);
	});

	it("a task moved to another list neither leaves nor comes in: it glides", async () => {
		const { store } = screen();
		store.getState().start();
		const id = store.getState().shown.lists.inbox.rows.find((r) => r.kind === "task")!.id;
		store.getState().act(id, "soon");
		await settle();
		await settle();
		expect(store.getState().gone.has(id)).toBe(false);
		expect(store.getState().fresh.has(id)).toBe(false);
	});
});

describe("a change of context", () => {
	it("reads the screen for the chosen project, drawn in place: nothing comes in or leaves", async () => {
		const { store } = screen();
		store.getState().start();
		const seq = store.getState().contextSeq;
		store.getState().setContext({ project: "Дом" });
		expect(store.getState().contextSeq).toBe(seq + 1);
		expect(titlesOf(store, "inbox")).toEqual(["Входящая: идея для подарка", "Входящая: починить кран", "Купить прокладку", "Вызвать мастера", "Входящая: записать мысль про отпуск", "Входящая: рецепт пирога"].filter((t) => !t.startsWith("Купить") && !t.startsWith("Вызвать")).flatMap((t) => (t === "Входящая: починить кран" ? [t, "Купить прокладку", "Вызвать мастера"] : [t])));
		expect(store.getState().fresh.size + store.getState().gone.size).toBe(0);
		expect(store.getState().shown.day.blocks.map((b) => store.getState().shown.cards[b.id].title)).toEqual(["Сегодня: уборка"]);
	});
});
