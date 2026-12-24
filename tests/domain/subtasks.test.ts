import { describe, expect, it } from "vitest";
import { normalize } from "../../core/domain/normalize";
import { createSubtask, moveBefore, newTask, moveToList, moveToSoon, nest, placeTask, postpone, remove, setSlot, setStatus } from "../../core/domain/operations";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰" };
const SECTIONS = { inbox: "Inbox", now: "Now", soon: "Soon", done: "Done" };
const T = "2026-10-30";
const D = "2026-11-03";
const TRIP = "## Now\n- [ ] Trip 📅 2026-11-03\n\t- [x] Compare\n\t- [/] Seats\n\t\t- [ ] Window\n\t\tnote\n\t- [ ] Pay\n- [ ] Call\n\n## Soon\n- [ ] Later\n\n## Done\n";

function parse(text: string): TaskDocument {
	return TaskDocument.parse(text, SECTIONS, M);
}

describe("the subtask tree", () => {
	const doc = parse(TRIP);
	const trip = doc.tasks("now")[0];

	it("reads the task lines under a task as its subtasks, at any depth, keeping the file as it is", () => {
		expect(trip.subtasks.map((s) => s.task.text)).toEqual(["Compare", "Seats", "Pay"]);
		expect(trip.subtasks[1].subtasks.map((s) => s.task.text)).toEqual(["Window"]);
		expect(doc.tasks("now").map((e) => e.task.text)).toEqual(["Trip", "Call"]);
		expect(doc.serialize()).toBe(TRIP);
	});

	it("places a subtask by its task's index and the path down to it", () => {
		expect(trip.subtasks[1].subtasks[0]).toMatchObject({ section: "now", index: 0, path: [1, 0], raw: "\t\t- [ ] Window" });
		expect(doc.find("now", 0, [1, 0])?.task.text).toBe("Window");
		expect(doc.find("now", 0, [5])).toBeUndefined();
	});

	it("keeps the notes under a subtask with it", () => {
		expect(trip.subtasks[1].task.children).toEqual(["\t\t- [ ] Window", "\t\tnote"]);
	});
});

describe("changing a subtask", () => {
	it("rewrites its own line only", () => {
		const doc = parse(TRIP);
		const out = setStatus(doc, doc.find("now", 0, [1, 0])!, "done", "2026-11-01").serialize();
		expect(out).toBe(TRIP.replace("\t\t- [ ] Window", "\t\t- [x] Window ✅ 2026-11-01"));
	});

	it("is removed with its own subtasks", () => {
		const doc = parse(TRIP);
		expect(remove(doc, doc.find("now", 0, [1])!).serialize()).toBe("## Now\n- [ ] Trip 📅 2026-11-03\n\t- [x] Compare\n\t- [ ] Pay\n- [ ] Call\n\n## Soon\n- [ ] Later\n\n## Done\n");
	});

	it("stays under its task when it is done: only the task goes to Done, with all of them", () => {
		const doc = parse(TRIP);
		const done = normalize(setStatus(doc, doc.find("now", 0, [2])!, "done", "2026-11-01"), T);
		expect(done.tasks("now")[0].subtasks[2].task.status).toBe("done");
		const all = normalize(setStatus(done, done.tasks("now")[0], "done", "2026-11-01"), T).serialize();
		expect(all).toContain("## Done\n\n- [x] Trip 📅 2026-11-03 ✅ 2026-11-01\n\t- [x] Compare\n\t- [/] Seats\n\t\t- [ ] Window\n\t\tnote\n\t- [x] Pay ✅ 2026-11-01\n");
	});
});

describe("adding a subtask", () => {
	const draft = (placement: Parameters<typeof placeTask>[2]["placement"]) => ({ text: " Bag ", placement });

	it("puts it last under the task, at its subtasks' indent", () => {
		const doc = parse(TRIP);
		const out = createSubtask(doc, doc.tasks("now")[0], draft({ kind: "date", date: D }), T).serialize();
		expect(out).toContain("\t- [ ] Pay\n\t- [ ] Bag\n- [ ] Call\n");
	});

	it("goes one level deeper by the file's own step under a task without subtasks", () => {
		const doc = parse("## Now\n- [ ] A\n    - [ ] B\n- [ ] C\n");
		expect(createSubtask(doc, doc.tasks("now")[1], draft({ kind: "now" }), T).serialize()).toBe("## Now\n- [ ] A\n    - [ ] B\n- [ ] C\n    - [ ] Bag\n");
		const plain = parse("## Now\n- [ ] C\n");
		expect(createSubtask(plain, plain.tasks("now")[0], draft({ kind: "now" }), T).serialize()).toBe("## Now\n- [ ] C\n\t- [ ] Bag\n");
	});

	it("takes a due date only for a placement other than its task's", () => {
		const doc = parse("## Now\n- [ ] C\n\n## Soon\n- [ ] S\n");
		const now = doc.tasks("now")[0];
		const soon = doc.tasks("soon")[0];
		expect(createSubtask(doc, now, draft({ kind: "now" }), T).serialize()).toContain("\t- [ ] Bag\n");
		expect(createSubtask(doc, now, draft({ kind: "date", date: D }), T).serialize()).toContain("\t- [ ] Bag 📅 2026-11-03\n");
		expect(createSubtask(doc, soon, draft({ kind: "now" }), T).serialize()).toContain("\t- [ ] Bag 📅 2026-10-30\n");
		expect(createSubtask(doc, soon, draft({ kind: "inbox" }), T).serialize()).toContain("- [ ] S\n\t- [ ] Bag\n");
	});

	it("edited on the sheet, a subtask keeps its place and only its due date follows the placement", () => {
		const doc = parse("## Soon\n- [ ] S\n\t- [ ] Bag 📅 2026-11-03\n");
		const bag = doc.find("soon", 0, [0])!;
		expect(placeTask(doc, bag, { text: "Bag2", placement: { kind: "date", date: D } }, T).serialize()).toBe("## Soon\n- [ ] S\n\t- [ ] Bag2 📅 2026-11-03\n");
		expect(placeTask(doc, bag, { text: "Bag", placement: { kind: "now" } }, T).serialize()).toBe("## Soon\n- [ ] S\n\t- [ ] Bag 📅 2026-10-30\n");
		expect(placeTask(doc, bag, { text: "Bag", placement: { kind: "inbox" } }, T).serialize()).toBe("## Soon\n- [ ] S\n\t- [ ] Bag\n");
	});
});

describe("moving under a task and out", () => {
	it("nests a task, its own subtasks and notes going one level deeper with it", () => {
		const doc = parse("## Now\n- [ ] A\n\t- [ ] A1\n- [ ] B\n\t- [ ] B1\n\tnote\n");
		const out = nest(doc, doc.tasks("now")[1], doc.tasks("now")[0], null).serialize();
		expect(out).toBe("## Now\n- [ ] A\n\t- [ ] A1\n\t- [ ] B\n\t\t- [ ] B1\n\t\tnote\n");
	});

	it("nests right before a subtask, from above or below", () => {
		const doc = parse("## Now\n- [ ] X\n- [ ] A\n\t- [ ] A1\n\t- [ ] A2\n- [ ] Y\n");
		const a = doc.tasks("now")[1];
		expect(nest(doc, doc.tasks("now")[0], a, a.subtasks[1]).serialize()).toBe("## Now\n- [ ] A\n\t- [ ] A1\n\t- [ ] X\n\t- [ ] A2\n- [ ] Y\n");
		expect(nest(doc, doc.tasks("now")[2], a, a.subtasks[0]).serialize()).toBe("## Now\n- [ ] X\n- [ ] A\n\t- [ ] Y\n\t- [ ] A1\n\t- [ ] A2\n");
	});

	it("reorders the subtasks of one task", () => {
		const doc = parse("## Now\n- [ ] A\n\t- [ ] A1\n\t- [ ] A2\n\t- [ ] A3\n");
		const a = doc.tasks("now")[0];
		expect(nest(doc, a.subtasks[0], a, null).serialize()).toBe("## Now\n- [ ] A\n\t- [ ] A2\n\t- [ ] A3\n\t- [ ] A1\n");
		expect(nest(doc, a.subtasks[2], a, a.subtasks[0]).serialize()).toBe("## Now\n- [ ] A\n\t- [ ] A3\n\t- [ ] A1\n\t- [ ] A2\n");
		expect(nest(doc, a.subtasks[1], a, a.subtasks[1])).toBe(doc);
	});

	it("never puts a task under itself or under one of its own subtasks", () => {
		const doc = parse(TRIP);
		const trip = doc.tasks("now")[0];
		expect(() => nest(doc, trip, trip.subtasks[1], null)).toThrow();
		expect(() => nest(doc, trip, trip, null)).toThrow();
	});

	it("takes a subtask out to the list as a task before another task", () => {
		const doc = parse(TRIP);
		const out = moveBefore(doc, doc.find("now", 0, [1])!, doc.tasks("now")[1], T, T).serialize();
		expect(out).toBe("## Now\n- [ ] Trip 📅 2026-11-03\n\t- [x] Compare\n\t- [ ] Pay\n- [/] Seats 📅 2026-10-30\n\t- [ ] Window\n\tnote\n- [ ] Call\n\n## Soon\n- [ ] Later\n\n## Done\n");
	});

	it("lets a subtask go to another column or the timeline as a task", () => {
		const doc = parse(TRIP);
		const pay = () => doc.find("now", 0, [2])!;
		expect(moveToSoon(doc, pay(), T, T).tasks("soon").map((e) => e.task.text)).toEqual(["Later", "Pay"]);
		expect(postpone(doc, pay(), D, T).tasks("soon").map((e) => [e.task.text, e.task.dueDate])).toEqual([["Later", null], ["Pay", D]]);
		expect(moveToList(doc, pay(), D, T).tasks("now").map((e) => [e.task.text, e.task.dueDate])).toEqual([["Trip", D], ["Call", null], ["Pay", D]]);
		const slotted = setSlot(doc, pay(), { date: T, start: 600, end: 660 }, T);
		expect(slotted.tasks("now")[2]).toMatchObject({ path: [], raw: "- [ ] Pay ⏰ 2026-10-30 10:00-11:00" });
		expect(slotted.tasks("now")[0].subtasks.map((s) => s.task.text)).toEqual(["Compare", "Seats"]);
	});
});

describe("a closed subtask", () => {
	it("stays under its task: no day, time or list takes it out (#205)", () => {
		for (const status of ["x", "-"]) {
			const doc = parse(TRIP.replace("[x] Compare", `[${status}] Compare`));
			const compare = doc.find("now", 0, [0])!;
			const slot = { date: D, start: 600, end: 660 };
			for (const after of [postpone(doc, compare, D, T), moveToList(doc, compare, T, T), moveToSoon(doc, compare, D, T), setSlot(doc, compare, slot, T)]) expect(after.serialize()).toBe(doc.serialize());
		}
	});
});

describe("insertUnder with before", () => {
	it("puts the new subtask right above `before`, whose own subtree stays after it", () => {
		const doc = parse(TRIP);
		const trip = doc.tasks("now")[0];
		const out = doc.insertUnder(trip, newTask("New"), trip.subtasks[1]).serialize();
		expect(out).toBe("## Now\n- [ ] Trip 📅 2026-11-03\n\t- [x] Compare\n\t- [ ] New\n\t- [/] Seats\n\t\t- [ ] Window\n\t\tnote\n\t- [ ] Pay\n- [ ] Call\n\n## Soon\n- [ ] Later\n\n## Done\n");
	});

	it("without `before` still adds the last subtask", () => {
		const doc = parse(TRIP);
		const trip = doc.tasks("now")[0];
		expect(doc.insertUnder(trip, newTask("New"), null).serialize()).toBe(doc.insertUnder(trip, newTask("New")).serialize());
	});
});

describe("a task left indented with no task above it", () => {
	const ORPHAN = "## Now\n\n\t- [ ] Left\n\t\tits note\n\n## Soon\n\n- [ ] Today 📅 2026-10-30\n\n## Done\n";
	const lists = (doc: TaskDocument) => doc.allTasks().map((e) => [e.section, e.task.text, e.subtasks.map((s) => s.task.text)]);

	it("stays a task of its own when another one is put above it", () => {
		const doc = normalize(parse(ORPHAN), T);
		expect(doc.serialize()).toBe("## Now\n\n- [ ] Today 📅 2026-10-30\n\n\t- [ ] Left\n\t\tits note\n\n## Soon\n\n## Done\n");
		expect(lists(doc)).toEqual([["now", "Today", []], ["now", "Left", []]]);
		const done = normalize(setStatus(doc, doc.tasks("now")[0], "done", T), T);
		expect(lists(done)).toEqual([["now", "Left", []], ["done", "Today", []]]);
	});

	it("stays one when a new task is written above it", () => {
		const doc = parse("## Now\n\t- [ ] Left\n\n## Soon\n\n## Done\n");
		expect(lists(doc.insert("now", "start", newTask("New")))).toEqual([["now", "New", []], ["now", "Left", []]]);
	});

	it("stays one when its section joins another", () => {
		const doc = TaskDocument.parse("## Now\n- [ ] A\n#### Evening\n\t- [ ] Left\n\n## Soon\n\n## Done\n", { ...SECTIONS, ungrouped: "No section" }, M);
		expect(lists(doc.mergeGroup("now", 1, 0, "end"))).toEqual([["now", "A", []], ["now", "Left", []]]);
	});

	it("gets no blank line where nothing would take it", () => {
		const doc = parse("## Now\n- [ ] A\n- [ ] B\n\n## Soon\n- [ ] C\n\t- [ ] c\n\n## Done\n");
		expect(moveToList(doc, doc.tasks("soon")[0], T, T).serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n- [ ] C 📅 2026-10-30\n\t- [ ] c\n\n## Soon\n\n## Done\n");
	});
});

describe("subtasks indented unevenly, by spaces and by tabs", () => {
	const UNEVEN = "## Now\n- [ ] Trip\n    - [ ] Seats\n\t- [ ] Pay\n- [ ] Call\n\t- [ ] Dial\n\t  - [ ] Zero\n\n## Soon\n\n## Done\n";
	const under = (doc: TaskDocument, i: number) => doc.tasks("now")[i].subtasks.map((s) => [s.task.text, s.subtasks.map((x) => x.task.text)]);

	it("a new last subtask goes under the task, not under its last subtask", () => {
		const doc = parse(UNEVEN);
		expect(under(doc.insertUnder(doc.tasks("now")[0], newTask("Bag")), 0)).toEqual([["Seats", []], ["Pay", []], ["Bag", []]]);
		expect(under(nest(doc, doc.tasks("now")[1], doc.tasks("now")[0], null), 0)).toEqual([["Seats", []], ["Pay", []], ["Call", ["Dial"]]]);
	});

	it("a new subtask before another one takes no other with it", () => {
		const doc = parse(UNEVEN);
		const trip = doc.tasks("now")[0];
		expect(under(doc.insertUnder(trip, newTask("Bag"), trip.subtasks[1]), 0)).toEqual([["Seats", []], ["Bag", []], ["Pay", []]]);
	});

	it("a moved task keeps its own subtasks under it, whatever they are indented by", () => {
		const doc = parse("## Now\n- [ ] Trip\n    - [ ] Seats\n- [ ] Call\n\t- [ ] Dial\n  - [ ] Zero\n\n## Soon\n\n## Done\n");
		const dial = doc.tasks("now")[1].subtasks[0];
		expect(dial.subtasks.map((s) => s.task.text)).toEqual(["Zero"]);
		expect(under(nest(doc, dial, doc.tasks("now")[0], null), 0)).toEqual([["Seats", []], ["Dial", ["Zero"]]]);
	});
});
