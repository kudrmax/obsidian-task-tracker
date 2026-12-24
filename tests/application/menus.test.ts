import { describe, expect, it } from "vitest";
import type { SectionOffer, TaskItem, TaskKey } from "../../core/application/contracts";
import { canPick, carriedWith, labelOn, menuOffer, quickMoves, taskMenu, tileStatus, toggledLabels } from "../../core/application/menus";
import { addDays } from "../../core/domain/LocalDate";
import { onDay } from "../fakes/itemOnDay";

const T = "2026-11-03";
let n = 0;
const item = (extra: Partial<TaskItem> = {}): TaskItem => {
	const i = n++;
	return onDay({ key: { section: "now", index: i, path: [], raw: `- [ ] T${i}` }, text: `T${i}`, status: "todo", dueDate: null, slot: null, reminder: "notification", repeat: null, open: true, repeatable: true, subtasks: [], progress: null, parentText: null, description: null, group: null, list: extra.key?.section ?? "now", isSubtask: (extra.key?.path.length ?? 0) > 0, ...extra }, T);
};
const soon = (extra: Partial<TaskItem> = {}) => item({ key: { section: "soon", index: n, path: [], raw: `- [ ] S${n}` }, ...extra });
const RED = { name: "Важное", color: "red", titlePrefix: "" } as const;
const BLUE = { name: "Срочное", color: "blue", titlePrefix: "" } as const;
const LABELS = [RED, BLUE];
const ids = (task: TaskItem) => quickMoves(task, T).map((move) => move.id);

describe("the quick moves", () => {
	it("offer Today, Tomorrow and Pick a date to a task on no day, with the days they put it off to", () => {
		expect(quickMoves(soon(), T)).toEqual([
			{ id: "today", date: T },
			{ id: "tomorrow", date: "2026-11-04" },
			{ id: "pick", date: null },
		]);
	});

	it("leave out Today for a task already on today: in Now, or on today's timeline", () => {
		expect(ids(item())).toEqual(["tomorrow", "pick"]);
		expect(ids(soon({ slot: { date: T, start: 600, end: 660 } }))).toEqual(["tomorrow", "pick"]);
	});

	it("leave out Tomorrow for a task due tomorrow, and keep both for one due on a later day", () => {
		expect(ids(soon({ dueDate: "2026-11-04" }))).toEqual(["today", "pick"]);
		expect(ids(soon({ dueDate: "2026-11-09" }))).toEqual(["today", "tomorrow", "pick"]);
	});

	it("leave out the day the item says it stands on, whatever its fields", () => {
		expect(ids(soon({ day: "2026-11-04" }))).toEqual(["today", "pick"]);
		expect(ids(item({ day: null }))).toEqual(["today", "tomorrow", "pick"]);
	});

	it("put off nowhere a task the item says may not be put off, a done one among them", () => {
		expect(ids(item({ can: { ...item().can, postpone: false } }))).toEqual([]);
		expect(ids(item({ key: { section: "done", index: 0, path: [], raw: "- [x] A" }, status: "done" }))).toEqual([]);
	});

	it("of several tasks: each move any of them has, Today left out only when every one stands on today", () => {
		expect(taskMenu([item(), item()], T, [], null).moves.map((m) => m.id)).toEqual(["tomorrow", "pick"]);
		expect(taskMenu([item(), soon()], T, [], null).moves.map((m) => m.id)).toEqual(["today", "tomorrow", "pick"]);
	});
});

describe("the labels", () => {
	it("of one task: its own on; a tap puts one last beside the others and takes one it has off", () => {
		const one = [item({ labels: [BLUE] })];
		expect(taskMenu(one, T, LABELS, null).labels.tiles.map((t) => [t.label.name, t.on])).toEqual([["Важное", false], ["Срочное", true]]);
		expect(toggledLabels(one, "Важное").map((s) => s.labels)).toEqual([["Срочное", "Важное"]]);
		expect(toggledLabels([item({ labels: [RED, BLUE] })], "Важное").map((s) => s.labels)).toEqual([["Срочное"]]);
	});

	it("carry a clear label's colour as it is, for the frontends to draw untinted", () => {
		const skip = { name: "Skip", color: "clear", titlePrefix: "" } as const;
		expect(taskMenu([item({ labels: [skip] })], T, [skip, RED], null).labels.tiles).toEqual([{ label: skip, on: true }, { label: RED, on: false }]);
	});

	it("of several: on when every task has it (issue #73: every task may carry labels)", () => {
		const tasks = [item({ labels: [RED] }), item({ text: "p1 X" })];
		expect(taskMenu(tasks, T, LABELS, null).labels).toEqual({ tiles: [{ label: RED, on: false }, { label: BLUE, on: false }] });
		expect(taskMenu([item({ labels: [RED] }), item({ labels: [RED, BLUE] })], T, LABELS, null).labels).toEqual({ tiles: [{ label: RED, on: true }, { label: BLUE, on: false }] });
		expect(labelOn([], "Важное")).toBe(false);
	});

	it("go on each task without it, or off all that have it", () => {
		expect(toggledLabels([item({ labels: [RED] }), item(), item({ text: "p1 X" })], "Важное").map((s) => s.labels)).toEqual([["Важное"], ["Важное"], ["Важное"]]);
		expect(toggledLabels([item({ labels: [RED] }), item({ labels: [RED, BLUE] })], "Важное").map((s) => s.labels)).toEqual([[], ["Срочное"]]);
	});

	it("of a folded card: on when its task or its shown step has it, off from both; put on the task (Max, issue #89)", () => {
		const step = item({ text: "Step", labels: [BLUE] });
		const folded = item({ text: "Task", labels: [RED] });
		const card = { ...folded, card: { ...folded.card, step } };
		expect(taskMenu([card], T, LABELS, null).labels.tiles.map((t) => t.on)).toEqual([true, true]);
		expect(toggledLabels([card], "Срочное")).toEqual([{ key: card.key, labels: ["Важное"] }, { key: step.key, labels: [] }]);
		const bare = { ...card, labels: [] };
		expect(toggledLabels([{ ...bare, card: { ...bare.card, step: { ...step, labels: [] } } }], "Важное")).toEqual([{ key: card.key, labels: ["Важное"] }]);
	});

	it("are the only marks the menu offers: no priority group (issue #73)", () => {
		const menu = taskMenu([item()], T, LABELS, null);
		expect(menu.groups).toEqual(["statuses", "labels", "moves", "edits", "opens", "remove"]);
		expect(menu).not.toHaveProperty("levels");
		expect(menu.layout.map((group) => group.group)).not.toContain("levels");
	});
});

describe("the rest of the menu", () => {
	it("offers In progress unless every task already is, then Stop progress, which takes them back to todo", () => {
		expect(taskMenu([item({ status: "inProgress" }), item()], T, [], null).statuses[1].id).toBe("inProgress");
		expect(taskMenu([item({ status: "inProgress" })], T, [], null).statuses[1].id).toBe("stopProgress");
		expect(tileStatus("stopProgress")).toBe("todo");
		expect(tileStatus("inProgress")).toBe("inProgress");
	});

	it("offers Remove due date when some task may lose its date, as the item tells", () => {
		expect(taskMenu([soon({ dueDate: T })], T, [], null).removeDue).toBe(false);
		expect(taskMenu([soon({ dueDate: T }), soon({ dueDate: "2026-11-05" })], T, [], null).removeDue).toBe(true);
		expect(taskMenu([soon({ dueDate: "2026-11-05", can: { ...item().can, removeDue: false } })], T, [], null).removeDue).toBe(false);
	});

	it("offers the Reminder page's kinds, Off last, the task's own checked; none without the Reminder row", () => {
		const slot = { date: T, start: 600, end: null };
		expect(taskMenu([item({ slot, reminder: "alarm" })], T, [], null, { kind: "task", from: "timeline" }).reminders).toEqual([
			{ kind: "live", checked: false },
			{ kind: "notification", checked: false },
			{ kind: "alarm", checked: true },
			{ kind: "none", checked: false },
		]);
		expect(taskMenu([item()], T, [], null, { kind: "task", from: "day" }).reminders).toEqual([]);
		expect(taskMenu([item({ slot }), item({ slot })], T, [], null, { kind: "bulk" }).reminders).toEqual([]);
	});

	it("shows picked the due date every task has, none when they differ", () => {
		expect(taskMenu([soon({ dueDate: "2026-11-05" }), soon({ dueDate: "2026-11-05" })], T, [], null).dueDate).toBe("2026-11-05");
		expect(taskMenu([soon({ dueDate: "2026-11-05" }), soon()], T, [], null).dueDate).toBeNull();
	});

	it("offers the sections of the tasks' one list, checked only when they all stand in one, and none without an offer", () => {
		const offer: SectionOffer = { lists: { now: ["Work", "Home"], soon: [], inbox: [], backlog: [] }, ungrouped: "No section" };
		expect(taskMenu([item({ group: "Work" }), item({ group: "Work" })], T, [], offer, { kind: "bulk" }).sections).toEqual({
			choice: { names: ["Work", "Home"], current: "Work", ungrouped: "No section" },
			options: [{ name: "Work", checked: true }, { name: "Home", checked: false }, { name: null, checked: false }],
			create: false,
		});
		expect(taskMenu([item({ group: "Work" }), item({ group: null })], T, [], offer, { kind: "bulk" }).sections?.options.some((o) => o.checked)).toBe(false);
		expect(taskMenu([item({ group: null })], T, [], offer).sections?.options[2]).toEqual({ name: null, checked: true });
		expect(taskMenu([item({ group: "Work" })], T, [], offer).sections?.create).toBe(true);
		expect(taskMenu([item(), soon()], T, [], offer).sections).toBeNull();
		expect(taskMenu([item()], T, [], null).sections).toBeNull();
	});
});

describe("the status group", () => {
	const statuses = (items: TaskItem[], of: Parameters<typeof taskMenu>[4] = { kind: "task", from: "day" }) => taskMenu(items, T, [], null, of).statuses;
	const EVERY_DAY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;

	it("offers one task Done, In progress and Won’t do, asking before Won’t do; a task done too; one given up opens again unasked (#178)", () => {
		const expected = [{ id: "done", confirm: false }, { id: "inProgress", confirm: false }, { id: "wontDo", confirm: true }];
		expect(statuses([item()])).toEqual(expected);
		expect(statuses([item({ status: "done", open: false, list: "done" })])).toEqual(expected);
		expect(statuses([item({ status: "cancelled", open: false, list: "done" })])).toEqual(expected.map((one) => ({ ...one, confirm: false })));
	});

	it("adds Stop last for one task that may be stopped, and asks before it", () => {
		expect(statuses([item({ repeat: EVERY_DAY, can: { ...item().can, stop: true } })])[3]).toEqual({ id: "stop", confirm: true });
		expect(statuses([item({ repeat: EVERY_DAY, can: { ...item().can, stop: false } })]).map((s) => s.id)).not.toContain("stop");
	});

	it("offers the picked tasks no Stop, and asks before nothing", () => {
		const can = { ...item().can, stop: true };
		expect(statuses([item({ can }), item({ can })], { kind: "bulk" })).toEqual([{ id: "done", confirm: false }, { id: "inProgress", confirm: false }, { id: "wontDo", confirm: false }]);
	});

	it("writes Done, In progress, todo again and given up; Stop stops", () => {
		expect((["done", "inProgress", "stopProgress", "wontDo", "stop"] as const).map(tileStatus)).toEqual(["done", "inProgress", "todo", "cancelled", null]);
	});
});

describe("the edit group", () => {
	const offer: SectionOffer = { lists: { now: ["Work"], soon: [], inbox: [], backlog: [] }, ungrouped: "No section" };
	const edits = (task: TaskItem, of: Parameters<typeof taskMenu>[4] = { kind: "task", from: "day" }, sections: SectionOffer | null = null) => taskMenu([task], T, [], sections, of).edits;

	it("offers Rename, Add description, Repeat, Project and Add subtask to a task without a time or a description", () => {
		expect(edits(item())).toEqual(["rename", "description", "repeat", "project", "subtask", "firstStep"]);
	});

	it("offers the reminder of a task on a time, after Rename, by what the task may have", () => {
		expect(edits(item({ description: "- note", can: { ...item().can, remind: true, addDescription: false } }))).toEqual(["rename", "reminder", "repeat", "project", "subtask", "firstStep"]);
	});

	it("offers no Add description to a task that has one, no Repeat to one that may not repeat", () => {
		expect(edits(item({ can: { ...item().can, addDescription: false }, repeatable: false }))).toEqual(["rename", "project", "subtask", "firstStep"]);
	});

	it("offers Section, then Project, before Add subtask where the sections are offered", () => {
		expect(edits(item({ description: "- note", can: { ...item().can, addDescription: false } }), { kind: "task", from: "day" }, offer)).toEqual(["rename", "repeat", "section", "project", "subtask", "firstStep"]);
	});

	it("offers no Add subtask to a subtask opened from a timeline card's stack", () => {
		const sub = item({ key: { section: "now", index: 0, path: [0], raw: "  - [ ] S" } });
		expect(edits(sub, { kind: "task", from: "stack" })).not.toContain("subtask");
		expect(edits(sub, { kind: "task", from: "timeline" })).toContain("subtask");
		expect(edits(sub, { kind: "task", from: "full" })).toContain("subtask");
	});

	it("words the task's rule on the Repeat row, and the picked tasks' rule only while they share it", () => {
		const every3 = () => item({ repeat: { kind: "schedule", every: 3, unit: "day", days: [], dayOfMonth: null, from: T } });
		expect(taskMenu([every3()], T, [], null, { kind: "task", from: "day" }).repeat).toEqual({ value: "Every 3 days", days: null });
		expect(taskMenu([item()], T, [], null, { kind: "task", from: "day" }).repeat).toEqual({ value: "", days: null });
		expect(taskMenu([every3(), every3()], T, [], null, { kind: "bulk" }).repeat).toEqual({ value: "Every 3 days", days: null });
		expect(taskMenu([every3(), item()], T, [], null, { kind: "bulk" }).repeat).toEqual({ value: "", days: null });
	});

	it("gives the picked tasks Repeat while one of them may repeat, Section where it is offered, and Project", () => {
		expect(edits(item(), { kind: "bulk" })).toEqual(["repeat", "project"]);
		expect(edits(item(), { kind: "bulk" }, offer)).toEqual(["repeat", "section", "project"]);
		expect(edits(item({ repeatable: false }), { kind: "bulk" })).toEqual(["project"]);
	});
});

describe("Select tasks", () => {
	it("picks the cards of the list columns, never the timeline's, Done's, a stack's or the whole screen's", () => {
		expect((["day", "soon", "inbox", "backlog"] as const).map(canPick)).toEqual([true, true, true, true]);
		expect((["timeline", "done", "stack", "full"] as const).map(canPick)).toEqual([false, false, false, false]);
	});
});

describe("Delete", () => {
	it("asks first in one task's menu, not in the bulk menu", () => {
		expect(taskMenu([item()], T, [], null).remove).toEqual({ confirm: true });
		expect(taskMenu([item(), item()], T, [], null, { kind: "bulk" }).remove).toEqual({ confirm: false });
	});
});

describe("where a menu offers sections", () => {
	const offer: SectionOffer = { lists: { now: ["Work"], soon: [], inbox: [], backlog: [] }, ungrouped: "No section" };
	const screen = { today: T, day: T, offer };
	const sectioned = (column: string) => (column === "day" ? null : { list: "soon" as const, date: null });

	it("from cards that all stand in columns showing their list's sections", () => {
		expect(menuOffer(["soon", "inbox"], screen, sectioned)).toBe(offer);
		expect(menuOffer(["soon", "day"], screen, sectioned)).toBeNull();
	});

	it("never from the timeline, Done, a stack or the whole screen", () => {
		for (const from of ["timeline", "done", "stack", "full"] as const) expect(menuOffer([from], screen, () => ({ list: "soon", date: null }))).toBeNull();
	});
});

describe("the picked tasks carried along", () => {
	const key = (index: number, path: number[] = []): TaskKey => ({ section: "now", index, path, raw: `- [ ] ${index}.${path.join(".")}` });

	it("are the others, without a picked subtask under a picked task: it goes with its task", () => {
		const [a, a1, b, a11] = [key(0), key(0, [0]), key(1), key(0, [0, 0])];
		expect(carriedWith(b, [a, a1, b, a11])).toEqual([a]);
		expect(carriedWith(a1, [a1, a11, b])).toEqual([b]);
		expect(carriedWith(a, [a, b])).toEqual([b]);
	});

	it("are none when the lifted card is not one of them: it goes alone", () => {
		const [a, b, c] = [key(0), key(1), key(2)];
		expect(carriedWith(c, [a, b])).toEqual([]);
	});
});

describe("the order of the groups", () => {
	it("is the same for every menu, statuses on top and Delete last, so both frontends draw one order", () => {
		const order = ["statuses", "labels", "moves", "edits", "opens", "remove"];
		expect(taskMenu([item()], T, [], null).groups).toEqual(order);
		expect(taskMenu([item(), item()], T, [], null, { kind: "bulk" }).groups).toEqual(order);
	});
});

describe("the notes by one task's menu", () => {
	it("stand by its copy, but not in the menu of the task the full screen shows, whose notes stand on the screen", () => {
		const task = item({ description: "- заметка" });
		expect(taskMenu([task], T, [], null, { kind: "task", from: "day" }).peek?.id).toBe(task.id);
		expect(taskMenu([task], T, [], null, { kind: "task", from: "fullSubtask" }).peek?.id).toBe(task.id);
		expect(taskMenu([task], T, [], null, { kind: "task", from: "full" }).peek).toBeNull();
	});
});

describe("Decide later and Repeat in a task's menu", () => {
	const EVERY_DAY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;
	const step = (more: Partial<TaskItem> = {}) => item({ isSubtask: true, repeatable: false, whole: { repeat: EVERY_DAY, repeatDay: "2026-12-30", repeatable: true }, ...more });
	const when = (items: TaskItem[], of: Parameters<typeof taskMenu>[4]) => taskMenu(items, T, [], null, of).layout.find((g) => g.group === "when")?.actions.map((a) => a.id) ?? [];
	const one = { kind: "task", from: "day" } as const;
	const bulk = { kind: "bulk" } as const;
	const not = () => item({ can: { ...item().can, decideLater: false } });

	it("offers Decide later right after Repeat to a task that may be put off, to several while one may", () => {
		expect(when([item()], one).slice(-2)).toEqual(["repeat", "decideLater"]);
		expect(when([not()], one)).not.toContain("decideLater");
		expect(when([item(), not()], bulk)).toContain("decideLater");
		expect(when([not(), not()], bulk)).not.toContain("decideLater");
	});

	it("gives its page the Automatically tile and tomorrow as the first day; none where it is not offered", () => {
		expect(taskMenu([item()], T, [], null, one).decideLater).toEqual({ automatic: "Automatically", firstDay: addDays(T, 1) });
		expect(taskMenu([not()], T, [], null, one).decideLater).toBeNull();
	});

	it("names no Decide later among the older menu's rows", () => {
		const menu = taskMenu([item()], T, [], null, one);
		expect(JSON.stringify([menu.moves, menu.edits, menu.opens, menu.groups])).not.toContain("decideLater");
	});

	it("offers Repeat on a step as on its whole task, with that task's rule and day; the older menu does not", () => {
		const menu = taskMenu([step()], T, [], null, one);
		expect(when([step()], one)).toContain("repeat");
		expect(menu.repeatOf).toEqual({ repeat: EVERY_DAY, repeatDay: "2026-12-30" });
		expect(menu.repeat).toEqual({ value: "Every day", days: null });
		expect(menu.edits).not.toContain("repeat");
		expect(when([step({ whole: { repeat: null, repeatDay: T, repeatable: false } })], one)).not.toContain("repeat");
		expect(taskMenu([step(), item()], T, [], null, bulk).edits).not.toContain("repeat");
	});

	it("marks no section as the place of a task put off", () => {
		const offer = { lists: { now: ["Home"], soon: [], inbox: [], backlog: [] }, ungrouped: "No section" };
		const options = (of: TaskItem) => taskMenu([of], T, [], offer, one).sections!.options.map((o) => [o.name, o.checked]);
		expect(options(item({ list: "now", group: null }))).toEqual([["Home", false], [null, true]]);
		expect(options(item({ list: "now", group: null, decideLater: 3 }))).toEqual([["Home", false], [null, false]]);
	});
});
