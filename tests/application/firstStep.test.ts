import { describe, expect, it } from "vitest";
import { StaleTaskError, type TaskItem } from "../../core/application/contracts";
import { taskMenu } from "../../core/application/menus";
import type { Clock } from "../../core/application/ports";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { UndoHistory } from "../../core/application/UndoHistory";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

/** First step (spec 2026-11-15): one command, a task's key and a text, writes the step first under the task and folds it. */

const T = "2026-10-30";
const clock: Clock = { now: () => new Date(2026, 9, 30, 14, 20) };
const file = (now: string) => `## Inbox\n\n## Now\n\n${now}\n## Soon\n\n## Backlog\n\n## Done\n`;

function setup(text: string) {
	const store = new InMemoryTaskFileStore(text);
	const history = new UndoHistory(store);
	return { store, history, svc: new TaskServiceImpl(store, new FakeSettingsStore(), clock, history, undefined, undefined, undefined, true) };
}

async function named(svc: TaskServiceImpl, text: string): Promise<TaskItem> {
	const find = (items: readonly TaskItem[]): TaskItem | null => {
		for (const item of items) {
			if (item.text === text) return item;
			const inner = find(item.allSubtasks);
			if (inner) return inner;
		}
		return null;
	};
	return find((await svc.dayView(T)).list)!;
}

describe("firstStep writes the step and the fold", () => {
	it("gives a task without subtasks its first step and folds it", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n"));
		await svc.firstStep((await named(svc, "Taxes")).key, "Find the forms");
		expect(store.text).toBe(file("- [ ] Taxes 📁\n\t- [ ] Find the forms\n"));
		const taxes = await named(svc, "Taxes");
		expect(taxes.card).toMatchObject({ over: "Taxes", text: "Find the forms" });
	});

	it("puts the step before every subtask the task has, done ones too", async () => {
		const { store, svc } = setup(file("- [ ] Trip\n\t- [x] Book\n\t- [ ] Pack\n"));
		await svc.firstStep((await named(svc, "Trip")).key, "Pick a date");
		expect(store.text).toBe(file("- [ ] Trip 📁\n\t- [ ] Pick a date\n\t- [x] Book\n\t- [ ] Pack\n"));
		expect((await named(svc, "Trip")).card.text).toBe("Pick a date");
	});

	it("keeps the description above the subtasks", async () => {
		const { store, svc } = setup(file("- [ ] Trip\n\tA note\n\t- [ ] Pack\n"));
		await svc.firstStep((await named(svc, "Trip")).key, "Pick a date");
		expect(store.text).toBe(file("- [ ] Trip 📁\n\tA note\n\t- [ ] Pick a date\n\t- [ ] Pack\n"));
	});

	it("leaves a folded task folded, the new step shown", async () => {
		const { store, svc } = setup(file("- [ ] Trip 📁\n\t- [ ] Pack\n"));
		await svc.firstStep((await named(svc, "Trip")).key, "Pick a date");
		expect(store.text).toBe(file("- [ ] Trip 📁\n\t- [ ] Pick a date\n\t- [ ] Pack\n"));
		expect((await named(svc, "Trip")).card).toMatchObject({ over: "Trip", text: "Pick a date" });
	});

	it("works on a subtask at any depth: the step goes under it, and it is the one folded", async () => {
		const { store, svc } = setup(file("- [ ] Move\n\t- [ ] Kitchen\n\t\t- [ ] Boxes\n"));
		await svc.firstStep((await named(svc, "Kitchen")).key, "Buy tape");
		expect(store.text).toBe(file("- [ ] Move\n\t- [ ] Kitchen 📁\n\t\t- [ ] Buy tape\n\t\t- [ ] Boxes\n"));
	});

	it("writes the text as the quick entry does: one line, trimmed, no list marker", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n"));
		await svc.firstStep((await named(svc, "Taxes")).key, "  - [ ] Call\nthe bank  ");
		expect(store.text).toBe(file("- [ ] Taxes 📁\n\t- [ ] Call the bank\n"));
	});

	it("writes nothing for an empty or blank text", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n"));
		const key = (await named(svc, "Taxes")).key;
		await svc.firstStep(key, "");
		await svc.firstStep(key, "   ");
		await svc.firstStep(key, "\n\t");
		expect(store.writes).toBe(0);
		expect(store.text).toBe(file("- [ ] Taxes\n"));
	});

	it("is one write and one undo step: undo takes the step and the fold back", async () => {
		const before = file("- [ ] Trip\n\t- [ ] Pack\n");
		const { store, history, svc } = setup(before);
		await svc.firstStep((await named(svc, "Trip")).key, "Pick a date");
		expect(store.writes).toBe(1);
		await history.undo();
		expect(store.text).toBe(before);
		expect(history.canUndo()).toBe(false);
	});

	it("rejects a stale key and leaves the file alone", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n"));
		const key = (await named(svc, "Taxes")).key;
		store.text = file("- [ ] Taxes, renamed\n");
		await expect(svc.firstStep(key, "Step")).rejects.toBeInstanceOf(StaleTaskError);
		expect(store.text).toBe(file("- [ ] Taxes, renamed\n"));
	});
});

describe("the First step row", () => {
	const edits = (item: TaskItem, from: Parameters<typeof taskMenu>[4]) => taskMenu([item], T, [], null, from).edits;

	it("stands right after Add subtask on an open task and subtask, in the lists and on the timeline", async () => {
		const { svc } = setup(file("- [ ] Move\n\t- [ ] Kitchen\n\t\t- [ ] Boxes\n"));
		for (const name of ["Move", "Kitchen", "Boxes"]) {
			const item = await named(svc, name);
			expect(item.can.firstStep).toBe(true);
			for (const from of ["day", "soon", "inbox", "backlog", "timeline"] as const) {
				const row = edits(item, { kind: "task", from });
				expect(row.slice(row.indexOf("subtask"))).toEqual(["subtask", "firstStep"]);
			}
		}
	});

	it("is for the whole task on a folded card, not for the step it shows", async () => {
		const { svc } = setup(file("- [ ] Trip 📁\n\t- [ ] Pack\n"));
		const trip = await named(svc, "Trip");
		expect(trip.card.step?.text).toBe("Pack");
		expect(edits(trip, { kind: "task", from: "day" })).toContain("firstStep");
		expect(trip.can.firstStep).toBe(true);
	});

	it("is not offered on a closed task, in a stack, on the full screen or to picked tasks", async () => {
		const { svc } = setup(file("- [ ] Trip\n\t- [x] Book\n\t- [-] Fly\n"));
		const trip = await named(svc, "Trip");
		for (const closed of trip.allSubtasks) {
			expect(closed.can.firstStep).toBe(false);
			expect(edits(closed, { kind: "task", from: "full" })).not.toContain("firstStep");
			expect(edits(closed, { kind: "task", from: "day" })).not.toContain("firstStep");
		}
		expect(edits(trip, { kind: "task", from: "stack" })).not.toContain("firstStep");
		expect(edits(trip, { kind: "task", from: "full" })).not.toContain("firstStep");
		expect(edits(trip, { kind: "task", from: "done" })).not.toContain("firstStep");
		expect(edits(trip, { kind: "bulk" })).not.toContain("firstStep");
	});
});

describe("the card First step's field is drawn on", () => {
	it("is a folded card: over it where the step will stand, in the task's own title, plain (issue #101); its step line the field", async () => {
		const { svc } = setup(file("- [ ] Read [[Deep Work]]\n- [ ] Trip 📁\n\t- [ ] Pack\n\t\t- [ ] Socks\n"));
		const read = await named(svc, "Read [[Deep Work]]");
		expect(read.firstStepCard).toEqual({ text: "", title: "", over: "first in „Read Deep Work“", step: null, inProgress: false, hasDescription: false, colors: [] });
		expect((await named(svc, "Trip")).firstStepCard.over).toBe("first in „Trip“");
		expect((await named(svc, "Pack")).firstStepCard.over).toBe("first in „Pack“");
	});

	it("for Subtask on a folded card names the step it goes in (issue #101); none for a task that shows no step", async () => {
		const { svc } = setup(file("- [ ] Read\n- [ ] Trip 📁\n\t- [ ] Pack\n\t\t- [ ] Socks\n"));
		expect((await named(svc, "Trip")).stepSubtaskCard).toEqual({ text: "", title: "", over: "first in „Socks“", step: null, inProgress: false, hasDescription: false, colors: [] });
		expect((await named(svc, "Read")).stepSubtaskCard).toBeNull();
		const view = await svc.screen(T);
		const trip = view.day.list.find((item) => item.text === "Trip")!;
		expect(svc.firstStepScreen(view, trip.key, true).day.list.find((item) => item.text === "Trip")).toMatchObject({ collapsed: true, card: { over: "first in „Socks“", text: "" } });
	});
});

describe("the screen while First step's field is open (Max, 11-15: the task folds at the tap, not at Enter)", () => {
	const ids = (items: readonly TaskItem[]): string[] => items.flatMap((item) => [item.text, ...(item.collapsed ? [] : ids(item.subtasks))]);

	it("draws an unfolded task with subtasks folded, its card the field's, its subtasks gone from the list", async () => {
		const { svc } = setup(file("- [ ] Trip\n\t- [ ] Pack\n\t- [ ] Fly\n- [ ] Other\n"));
		const view = await svc.screen(T);
		const trip = view.day.list[0];
		const typing = svc.firstStepScreen(view, trip.key);
		expect(ids(typing.day.list)).toEqual(["Trip", "Other"]);
		expect(typing.day.list[0]).toMatchObject({ collapsed: true, card: trip.firstStepCard });
		expect(typing.day.list[1]).toBe(view.day.list[1]);
	});

	it("draws a task without subtasks folded too, so its card shows the fold's edge", async () => {
		const { svc } = setup(file("- [ ] Taxes\n"));
		const view = await svc.screen(T);
		const typing = svc.firstStepScreen(view, view.day.list[0].key);
		expect(typing.day.list[0]).toMatchObject({ collapsed: true, card: { over: "first in „Taxes“", text: "", title: "", step: null } });
	});

	it("draws an already folded task with the field in place of its shown step", async () => {
		const { svc } = setup(file("- [ ] Trip 📁\n\t- [ ] Pack\n"));
		const view = await svc.screen(T);
		expect(view.day.list[0].card.text).toBe("Pack");
		const typing = svc.firstStepScreen(view, view.day.list[0].key);
		expect(typing.day.list[0]).toMatchObject({ collapsed: true, card: { over: "first in „Trip“", text: "", step: null } });
	});

	it("folds a subtask at depth, its task and the others as they were", async () => {
		const { svc } = setup(file("- [ ] Move\n\t- [ ] Kitchen\n\t\t- [ ] Boxes\n\t- [ ] Bath\n"));
		const view = await svc.screen(T);
		const kitchen = view.day.list[0].subtasks[0];
		const typing = svc.firstStepScreen(view, kitchen.key);
		expect(ids(typing.day.list)).toEqual(["Move", "Kitchen", "Bath"]);
		expect(typing.day.list[0].collapsed).toBe(false);
		expect(typing.day.list[0].subtasks[0]).toMatchObject({ collapsed: true, card: { over: "first in „Kitchen“", text: "" } });
		expect(typing.day.list[0].subtasks[1]).toBe(view.day.list[0].subtasks[1]);
	});

	it("folds the task in every list it is read in: Soon, Inbox, Backlog", async () => {
		const { svc } = setup("## Inbox\n\n- [ ] Idea\n\t- [ ] Think\n\n## Now\n\n## Soon\n\n- [ ] Later\n\t- [ ] Sub\n\n## Backlog\n\n- [ ] Some day\n\t- [ ] Sub\n\n## Done\n");
		const view = await svc.screen(T);
		for (const list of ["inbox", "soon", "backlog"] as const) {
			const typing = svc.firstStepScreen(view, view[list][0].key);
			expect(typing[list][0].collapsed).toBe(true);
			expect(typing[list][0].card.text).toBe("");
		}
	});

	it("draws the timeline's block of the task as the field's: no step line, no step", async () => {
		const { svc } = setup(file("- [ ] Call ⏰ 2026-10-30 10:00-11:00\n\t- [ ] Dial\n"));
		const view = await svc.screen(T);
		const call = view.day.slotted[0];
		const typing = svc.firstStepScreen(view, call.key);
		expect(typing.day.slotted[0]).toMatchObject({ collapsed: true, block: { text: "", title: "", step: null }, card: call.firstStepCard });
	});

	it("leaves out the rows of the task's subtasks on the Projects screen, its row and card folded", async () => {
		const { svc } = setup(file("- [ ] Trip\n\t- [ ] Pack\n\t\t- [ ] Socks\n- [ ] Other\n"));
		const view = await svc.projectsScreen("all");
		const rows = view.sections.flatMap((s) => s.rows);
		const trip = rows.find((r) => r.item.text === "Trip")!;
		expect(rows.map((r) => r.item.text)).toEqual(expect.arrayContaining(["Trip", "Pack", "Socks", "Other"]));
		const typing = svc.firstStepProjects(view, trip.item.key);
		const after = typing.sections.flatMap((s) => s.rows);
		expect(after.map((r) => r.item.text)).toEqual(rows.map((r) => r.item.text).filter((t) => t !== "Pack" && t !== "Socks"));
		const folded = after.find((r) => r.item.text === "Trip")!;
		expect(folded.item).toMatchObject({ collapsed: true, card: { over: "first in „Trip“", text: "" } });
		expect(folded.card?.item.collapsed).toBe(true);
		expect(typing.sections.flatMap((s) => s.cards).find((c) => c.item.text === "Trip")?.item.collapsed).toBe(true);
	});

	it("folds a subtask's row on the Projects screen and leaves out only the rows under it", async () => {
		const { svc } = setup(file("- [ ] Move\n\t- [ ] Kitchen\n\t\t- [ ] Boxes\n\t- [ ] Bath\n"));
		const view = await svc.projectsScreen("all");
		const kitchen = view.sections.flatMap((s) => s.rows).find((r) => r.item.text === "Kitchen")!;
		const typing = svc.firstStepProjects(view, kitchen.item.key);
		expect(typing.sections.flatMap((s) => s.rows).map((r) => r.item.text)).toEqual(["Move", "Kitchen", "Bath"]);
	});

	it("changes nothing for a key of no task on the screen", async () => {
		const { svc } = setup(file("- [ ] Trip\n\t- [ ] Pack\n"));
		const view = await svc.screen(T);
		const projects = await svc.projectsScreen("all");
		const gone = { section: "now", index: 9, path: [], raw: "- [ ] Gone" } as const;
		expect(svc.firstStepScreen(view, gone)).toBe(view);
		expect(svc.firstStepProjects(projects, gone)).toBe(projects);
		expect(await svc.screen(T)).toEqual(view);
	});
});

/** Max, issue #71: Subtask on a folded card goes under the step it shows, and the card stays folded, showing the new one. */
describe("stepSubtask writes under the shown step", () => {
	it("puts the text last under the shown step; the task stays folded and its card shows it", async () => {
		const { store, history, svc } = setup(file("- [ ] Repair 📁\n\t- [ ] Buy paint\n\t\t- [x] Ask the shop\n\t- [ ] Paint\n"));
		await svc.stepSubtask((await named(svc, "Repair")).key, "Pick a colour");
		expect(store.text).toBe(file("- [ ] Repair 📁\n\t- [ ] Buy paint\n\t\t- [x] Ask the shop\n\t\t- [ ] Pick a colour\n\t- [ ] Paint\n"));
		expect((await named(svc, "Repair")).card).toMatchObject({ over: "Repair › Buy paint", text: "Pick a colour" });
		await history.undo();
		expect(store.text).toBe(file("- [ ] Repair 📁\n\t- [ ] Buy paint\n\t\t- [x] Ask the shop\n\t- [ ] Paint\n"));
	});

	it("writes nothing for a blank text or a task that shows no step", async () => {
		const { store, svc } = setup(file("- [ ] Open\n\t- [ ] Step\n"));
		const before = store.text;
		await svc.stepSubtask((await named(svc, "Open")).key, "New");
		await svc.stepSubtask((await named(svc, "Open")).key, "  ");
		expect(store.text).toBe(before);
	});

	it("is what a folded card's menu offers for Subtask; any other card types under the task", async () => {
		const { svc } = setup(file("- [ ] Repair 📁\n\t- [ ] Buy paint\n- [ ] Plain\n\t- [ ] Step\n"));
		const screen = { today: T, day: T, offer: await svc.sectionOffer(T) };
		expect(svc.menu(await named(svc, "Repair"), "day", screen).subtaskOnStep).toBe(true);
		expect(svc.menu(await named(svc, "Repair"), "full", screen).subtaskOnStep).toBe(false);
		expect(svc.menu(await named(svc, "Plain"), "day", screen).subtaskOnStep).toBe(false);
	});
});
