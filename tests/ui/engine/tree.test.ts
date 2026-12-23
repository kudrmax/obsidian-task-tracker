import { describe, expect, it } from "vitest";
import { aboveClosed, closedHead, descendantsOf, finalOrder, foldedUnder, levelAt, levelBetween, sectionBefore, sectionOrder, spotKey, SWIPE_REST_MS, SWIPE_STEP, SWIPE_STILL_PX, shiftsOf, slotOf, SwipeLevel } from "../../../obsidian/ui/engine/drag/tree";
import type { Row } from "../../../obsidian/ui/engine/port";
import { coreLevels, coreSubtree } from "./coreRules";

const task = (id: string, depth = 0): Row => ({ kind: "task", id, depth });

describe("a carried card's level where it stands", () => {
	const rows = [task("a"), task("b"), task("b1", 1), task("b2", 1), task("c")];

	it("no deeper than one under the row above its place", () => {
		expect(levelAt(coreLevels, rows, "c", "c", 5)).toBe(2);
		expect(levelAt(coreLevels, rows, "b", "b", 5)).toBe(1);
	});
	it("no shallower than the subtask below its place", () => {
		expect(levelBetween(coreLevels, task("b"), task("b1", 1), 0)).toBe(1);
	});
	it("at the top of a list, or right under a section's header, a task", () => {
		expect(levelAt(coreLevels, rows, "c", "a", 3)).toBe(0);
		expect(levelBetween(coreLevels, { kind: "section", list: "inbox", id: "s", title: "Идеи", tasks: 0, ungrouped: false, closed: false, menu: null, section: "s", reorder: true, plate: null }, task("x"), 3)).toBe(0);
	});
	it("takes the level asked for where it now stands", () => {
		expect(levelAt(coreLevels, rows, "a", "b2", 2)).toBe(2);
		expect(levelAt(coreLevels, rows, "a", "b2", 0)).toBe(0);
	});
});

describe("where a card stands among a list's rows", () => {
	const rows: Row[] = [task("a"), { kind: "section", list: "inbox", id: "s1", title: "Идеи", tasks: 0, ungrouped: false, closed: false, menu: null, section: "s1", reorder: true, plate: null }, task("x"), { kind: "section", list: "inbox", id: "s2", title: "Пустая", tasks: 0, ungrouped: false, closed: false, menu: null, section: "s2", reorder: true, plate: null }];
	it("right after an empty section's header: in that section, at its end", () => {
		expect(slotOf(rows, ["a", "s1", "x", "s2", "c"], "c")).toEqual({ section: "s2", before: null });
	});
	it("before a header: at the end of the section above", () => {
		expect(slotOf(rows, ["a", "s1", "x", "c", "s2"], "c")).toEqual({ section: "s1", before: null });
	});
});

describe("a card carried over the closed section", () => {
	const order = ["a", "b", "later", "x", "y"];
	it("opens its place right above that section", () => {
		expect(aboveClosed(["b", "later", "x", "a", "y"], "later", "a", 0)).toEqual(["b", "a", "later", "x", "y"]);
		expect(aboveClosed(["a", "b", "later", "y", "x"], "later", "x", 0)).toEqual(["a", "b", "x", "later", "y"]);
	});
	it("a level in, under a task of it, stays where it is held", () => {
		expect(aboveClosed(["b", "later", "x", "a", "y"], "later", "a", 1)).toEqual(["b", "later", "x", "a", "y"]);
	});
	it("above it, and in a list without one, nothing changes", () => {
		expect(aboveClosed(order, "later", "a", 0)).toEqual(order);
		expect(aboveClosed(order, null, "y", 0)).toEqual(order);
	});
	it("is known by its header", () => {
		expect(closedHead([{ id: "s", kind: "section", closed: false }, { id: "later", kind: "section", closed: true }])).toBe("later");
		expect(closedHead([{ id: "a", kind: "task" }])).toBeNull();
	});
});

describe("a carried card's subtasks", () => {
	it("are the rows under it, deeper than it", () => {
		const rows = [task("a"), task("a1", 1), task("a2", 2), task("a3", 1), task("b")];
		expect([...descendantsOf(coreSubtree, rows, "a")]).toEqual(["a1", "a2", "a3"]);
		expect([...descendantsOf(coreSubtree, rows, "a1")]).toEqual(["a2"]);
		expect([...descendantsOf(coreSubtree, rows, "b")]).toEqual([]);
		expect([...descendantsOf(coreSubtree, rows, "gone")]).toEqual([]);
	});
	it("end at a section's header; a lifted header takes its section's cards", () => {
		const header = { kind: "section", list: "inbox", id: "s", title: "Идеи", tasks: 0, ungrouped: false, closed: false, menu: null, section: "s", reorder: true, plate: null } as const;
		const rows: Row[] = [task("a"), task("a1", 1), header, task("x"), task("x1", 1)];
		expect([...descendantsOf(coreSubtree, rows, "a")]).toEqual(["a1"]);
		expect([...descendantsOf(coreSubtree, rows, "s")]).toEqual(["x", "x1"]);
	});
	it("fold away under it while it is carried; nothing folds with nothing carried", () => {
		const rows = [task("a"), task("a1", 1), task("b")];
		expect(foldedUnder(coreSubtree, rows, "a").map((row) => row.id)).toEqual(["a", "b"]);
		expect(foldedUnder(coreSubtree, rows, null)).toBe(rows);
		expect(foldedUnder(coreSubtree, rows, "b")).toBe(rows);
	});
});

describe("the list's final order while a card is held (the sorting strategy)", () => {
	const rows: Row[] = [task("a"), task("b"), { kind: "section", list: "inbox", id: "s", title: "Пустая", tasks: 0, ungrouped: false, closed: false, menu: null, section: "s", reorder: true, plate: null }, { kind: "section", list: "inbox", id: "t", title: "Дальше", tasks: 0, ungrouped: false, closed: false, menu: null, section: "t", reorder: true, plate: null }, task("x")];
	const ids = rows.map((row) => row.id);
	it("is dnd-kit's: the card moves to where it stands, an empty section's header like any row", () => {
		expect(finalOrder(ids, 0, 2)).toEqual(["b", "s", "a", "t", "x"]);
		expect(finalOrder(ids, 0, 1)).toEqual(["b", "a", "s", "t", "x"]);
	});
	it("while held, the rows stand where the list will be: the card right under the empty section's header, the next section right under the card", () => {
		const final = finalOrder(ids, 0, 2);
		const height = (id: string) => (id === "s" || id === "t" ? 26 : 37);
		const shifts = shiftsOf(ids, final, (index) => height(ids[index]));
		const top = (id: string) => ids.slice(0, ids.indexOf(id)).reduce((sum, other) => sum + height(other), 0) + (shifts.get(id) ?? 0);
		expect(top("b")).toBe(0);
		expect(top("s")).toBe(37);
		expect(top("a")).toBe(37 + 26);
		expect(top("t")).toBe(37 + 26 + 37);
		expect(top("x")).toBe(37 + 26 + 37 + 26);
	});
	/**
	 * Issue #52: the strategy read every row's height for every row drawn, O(n²) a row; a 300-row Soon carried to its end
	 * cost 2.6 ms a frame on the desktop's processor (the stand's measure), 35 ms at 1000 rows. Each height is read once now.
	 */
	it("reads each row's height once, however long the list", () => {
		const long = Array.from({ length: 1000 }, (_, i) => `r${i}`);
		let reads = 0;
		const shifts = shiftsOf(long, finalOrder(long, 0, 999), () => (reads++, 40));
		expect(reads).toBe(long.length);
		expect(shifts.get("r0")).toBe(999 * 40);
		expect(shifts.get("r999")).toBe(-40);
		expect(shifts.get("r500")).toBe(-40);
	});
});

/**
 * Max, 2026-11-18: «the level hangs not on where the mouse is but on a swipe: on a new place the card is a task right
 * there; a swipe right makes it a subtask, a swipe left a task again; 500 right a subtask, 40 left a task, 1000 right a
 * subtask again». The level is the swipes on the place the card stands at, never the hand's position.
 */
describe("the carried card's level by swipes on its place (Max, 2026-11-18)", () => {
	const upTo = (deepest: number, shallowest = 0) => (wanted: number) => Math.max(shallowest, Math.min(deepest, wanted));
	/** A hand: it comes to `spot` at `x` and rests there, then each move is a moment after the one before. */
	const hand = (level: SwipeLevel, spot: string, x: number, allowed = upTo(1)) => {
		let now = 1000;
		level.at(x, now, spot, allowed);
		now += SWIPE_REST_MS;
		return (to: number, where = spot, allows = allowed) => level.at(to, (now += 16), where, allows);
	};
	it("on a new place a task; a swipe right a subtask, a swipe left a task again", () => {
		const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 300);
		expect(move(300 + SWIPE_STEP - 1)).toBe(0);
		expect(move(300 + SWIPE_STEP)).toBe(1);
		expect(move(300)).toBe(0);
	});
	it("Max's hand: 500 right, 40 left, 1000 right, 40 left", () => {
		const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 100);
		expect(move(600)).toBe(1);
		expect(move(560)).toBe(0);
		expect(move(1560)).toBe(1);
		expect(move(1520)).toBe(0);
	});
	it("past the deepest level nothing builds up, however the hand gets there: a short step back is one level back", () => {
		for (const far of [62, 77.5, 81.5, 99]) {
			const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 100, upTo(2));
			for (let x = 100; x < 100 + far; x += 3.2) move(x);
			expect(move(100 + far)).toBe(2);
			expect(move(100 + far - SWIPE_STEP - 10)).toBe(1);
		}
	});
	it("the way to a place is no swipe: a hand still moving right as it comes onto it, then resting, leaves a task", () => {
		const level = new SwipeLevel(null, 0, 0, 0);
		expect(level.at(100, 1000, "p", upTo(1))).toBe(0);
		expect(level.at(140, 1016, "p", upTo(1))).toBe(0);
		expect(level.at(180, 1032, "p", upTo(1))).toBe(0);
		expect(level.at(180, 1032 + SWIPE_REST_MS, "p", upTo(1))).toBe(0);
		expect(level.at(180 + SWIPE_STEP, 1032 + SWIPE_REST_MS + 16, "p", upTo(1))).toBe(1);
	});
	/** Max, 2026-11-29: on the phone no card dragged could be made a subtask; a finger's touch never stands dead still. */
	it("a finger resting on glass trembles: it rests all the same, and a swipe right then makes a subtask", () => {
		const level = new SwipeLevel(null, 0, 0, 0);
		let now = 1000;
		level.at(100, now, "p", upTo(1));
		for (const tremor of [0.6, -0.9, 1.4, -1.2, 0.3, 1.1, -0.4, 0.8]) expect(level.at(100 + tremor, (now += 16), "p", upTo(1))).toBe(0);
		expect(level.at(100 + SWIPE_STILL_PX + SWIPE_STEP, (now += 16), "p", upTo(1))).toBe(1);
	});
	it("a hand that keeps going past the still's reach is no resting hand", () => {
		const level = new SwipeLevel(null, 0, 0, 0);
		let now = 1000;
		for (let x = 100; x <= 300; x += SWIPE_STILL_PX + 1) expect(level.at(x, (now += 16), "p", upTo(1))).toBe(0);
	});
	it("where the hand is does not matter: a place reached far to the right starts as a task", () => {
		const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 100);
		expect(move(900, "q")).toBe(0);
	});
	it("a new place starts again: what the hand swiped on the place before does not carry over", () => {
		const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 100);
		expect(move(100 + SWIPE_STEP)).toBe(1);
		expect(move(100 + SWIPE_STEP, "q")).toBe(0);
	});
	it("a place under a subtask's parent makes it a subtask from the start: the task of the row below", () => {
		expect(new SwipeLevel(null, 0, 0, 0).at(100, 1000, "p", upTo(1, 1))).toBe(1);
	});
	it("on its own place a card keeps its own level, and its moves count from where it was lifted", () => {
		const level = new SwipeLevel("home", 1, 100, 1000);
		expect(level.at(100 - SWIPE_STEP + 5, 1000 + SWIPE_REST_MS + 50, "home", upTo(2))).toBe(1);
		expect(level.at(100 - SWIPE_STEP, 1000 + SWIPE_REST_MS + 66, "home", upTo(2))).toBe(0);
	});
	it("two steps in one move are two levels, as deep as the place allows", () => {
		const move = hand(new SwipeLevel(null, 0, 0, 0), "p", 100, upTo(3));
		expect(move(100 + SWIPE_STEP * 2)).toBe(2);
	});
	it("a spot is named by its neighbours", () => {
		expect(spotKey("inbox", ["a", "x", "b"], "x")).toBe("inbox|a|b");
		expect(spotKey("inbox", ["x"], "x")).toBe("inbox||");
	});
});

describe("a lifted section's place (F63)", () => {
	const sections = new Set(["s1", "s2", "s3"]);
	const ids = ["s1", "a", "s2", "b", "c", "s3", "d"];
	it("carried up over a header: before it", () => {
		expect(sectionOrder(ids, sections, 5, 2)).toEqual(["s1", "a", "s3", "s2", "b", "c", "d"]);
		expect(sectionBefore(sectionOrder(ids, sections, 5, 2), sections, "s3")).toBe("s2");
	});
	it("carried down over a header: after that header's whole group", () => {
		const order = sectionOrder(ids, sections, 0, 2);
		expect(order).toEqual(["a", "s2", "b", "c", "s1", "s3", "d"]);
		expect(sectionBefore(order, sections, "s1")).toBe("s3");
	});
	it("carried down over the last header: the list's end", () => {
		expect(sectionBefore(sectionOrder(ids, sections, 0, 5), sections, "s1")).toBeNull();
	});
	it("over a task or over itself: where it was", () => {
		expect(sectionOrder(ids, sections, 2, 3)).toBe(ids);
		expect(sectionOrder(ids, sections, 2, 2)).toBe(ids);
	});
});
