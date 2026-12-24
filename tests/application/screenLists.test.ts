import { describe, expect, it } from "vitest";
import { canPick, listCardMenuFrom } from "../../core/application/menus";
import { foundDrawsDone, screenCardFrom, screenListColumn, screenListDoes, searchShowsPaths } from "../../core/application/screenLists";
import { levelsBetween, levelRange } from "../../core/application/nesting";
import { DEFAULT_LIST_SHARE, listWidths, treeWidths } from "../../core/application/listWidth";
import { missingFileWords, pickedWords } from "../../core/application/screenWords";
import { sectionNameEnd } from "../../core/application/SectionNameEntry";
import type { TaskItem } from "../../core/application/contracts";

const COLUMNS = ["day", "soon", "inbox", "backlog"] as const;

describe("a screen's lists", () => {
	it("a funnel column picks, carries, takes a new task and a card on its title; its column is itself", () => {
		for (const list of COLUMNS) {
			expect(screenListDoes(list)).toEqual({ pick: canPick(list), carry: true, type: true, titleDrop: true, typesOnIn: null });
			expect(screenListColumn(list)).toBe(list);
		}
	});

	it("Done's cards are only tapped; By project's are picked, carried and typed into by their parts, never on its title", () => {
		expect(screenListDoes("done")).toEqual({ pick: false, carry: false, type: false, titleDrop: false, typesOnIn: null });
		expect(screenListDoes("projects")).toEqual({ pick: true, carry: true, type: true, titleDrop: false, typesOnIn: "inbox" });
		expect(screenListColumn("done")).toBeNull();
		expect(screenListColumn("projects")).toBeNull();
	});

	it("a card opens its menu from its column, By project's from its task's own list card, Done's from Done", () => {
		const later = { list: "soon" } as TaskItem;
		expect(screenCardFrom("inbox", null)).toBe("inbox");
		expect(screenCardFrom("done", later)).toBe("done");
		expect(screenCardFrom("projects", later)).toBe(listCardMenuFrom(later));
		expect(screenCardFrom("projects", null)).toBe("done");
	});

	it("a found task of Done brings Done into sight; of another list or a day, not", () => {
		expect(foundDrawsDone({ kind: "list", list: "done" })).toBe(true);
		expect(foundDrawsDone({ kind: "list", list: "inbox" })).toBe(false);
		expect(foundDrawsDone({ kind: "day", date: "2026-11-29" })).toBe(false);
	});

	it("a search shows the finds' project paths only with a project chosen", () => {
		expect(searchShowsPaths(null)).toBe(false);
		expect(searchShowsPaths("project:Дом")).toBe(true);
	});
});

describe("the screen's other rules", () => {
	it("a gap between two cards allows the levels their neighbours do", () => {
		expect(levelsBetween(null, null)).toEqual({ min: 0, max: 0 });
		expect(levelsBetween(1, null)).toEqual({ min: 0, max: 2 });
		expect(levelsBetween(null, 0)).toEqual({ min: 0, max: 0 });
		expect(levelsBetween(2, 1)).toEqual(levelRange([{ level: 2, group: null }, { level: 1, group: null }], 1, null));
	});

	it("the projects tree's divider moves within a list column's bounds and holds to the middle", () => {
		expect(treeWidths(800, 16)).toEqual({ ...listWidths(0, 800, 16), width: listWidths(0, 800, 16).width });
		expect(treeWidths(800, 16).center).toBe(392);
		expect(DEFAULT_LIST_SHARE).toBe(0.5);
	});

	it("words: a missing tasks file, picked tasks", () => {
		expect(missingFileWords("Tasks.md")).toEqual({ text: "No tasks file at Tasks.md", create: "Create file" });
		expect(pickedWords(1)).toEqual({ title: "1 task", deleteLabel: "Delete 1 task" });
		expect(pickedWords(3)).toEqual({ title: "3 tasks", deleteLabel: "Delete 3 tasks" });
	});

	it("a section's name ends with Enter as typed, with Escape or a tap away as nothing", () => {
		expect(sectionNameEnd(false, "enter", "Идеи").end?.name).toBe("Идеи");
		expect(sectionNameEnd(false, "escape", "Идеи").end?.name).toBeNull();
		expect(sectionNameEnd(false, "blur", "Идеи").end?.name).toBeNull();
	});
});
