import { describe, expect, it } from "vitest";
import { normalize } from "../../core/domain/normalize";
import * as ops from "../../core/domain/operations";
import { dayList, slottedOn, soonWithoutDate } from "../../core/domain/queries";
import { DEFAULT_REMINDER } from "../../core/domain/Task";
import { flatten, TaskDocument, type TaskEntry } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰", repeat: "🔁", collapsed: "📁", decideLater: "🤔" };
const SECTIONS = { inbox: "Inbox", backlog: "Backlog", now: "Now", soon: "Soon", done: "Done", ungrouped: "No section" };
const T = "2026-12-23";
const LATER = "2026-12-30";
const EVERY_DAY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;
const GROUPS = { presets: [], ungrouped: "No section" };

/** A put off task today and one on a later day, each among neighbours. */
const FILE = `## Inbox
- [ ] Idea

## Backlog

## Now
- [ ] First 📅 ${T}
- [ ] Today 🤔 3 📅 ${T}
	- [ ] Step
- [ ] Last 📅 ${T}
#### Evening
- [ ] Walk 📅 ${T}

## Soon
- [ ] Plain 📅 ${LATER}
- [ ] Later 🤔 7 📅 ${LATER}
	- [ ] Step
#### Evening
- [ ] Read 📅 ${LATER}

## Done
`;

const parse = (text: string) => TaskDocument.parse(text, SECTIONS, M);
const named = (doc: TaskDocument, text: string): TaskEntry => flatten(doc.allTasks()).find((e) => e.task.text === text)!;
const without = (text: string) => text.replace(/ 🤔 \d+/gu, "");

type Run = (doc: TaskDocument, entry: TaskEntry) => TaskDocument;

/** Every operation that places a task or gives it a rule: it leaves Decide later, even where it finds the task there already. */
const PLACES: Readonly<Record<string, readonly Run[]>> = {
	setDueDate: [(d, e) => ops.setDueDate(d, e, "2027-01-02"), (d, e) => ops.setDueDate(d, e, e.task.dueDate), (d, e) => ops.setDueDate(d, e, null)],
	moveBefore: [(d, e) => ops.moveBefore(d, e, named(d, "First"), T, T), (d, e) => ops.moveBefore(d, e, e, T, T), (d, e) => ops.moveBefore(d, e, null, LATER, T)],
	nest: [(d, e) => ops.nest(d, e, named(d, "First"), null)],
	placeTask: [(d, e) => ops.placeTask(d, e, { text: e.task.text, placement: { kind: "inbox" } }, T), (d, e) => ops.placeTask(d, e, { text: e.task.text, placement: ops.placementOfEntry(e, T), repeat: EVERY_DAY }, T)],
	sendTo: [(d, e) => ops.sendTo(d, e, { kind: "now" }, T), (d, e) => ops.sendTo(d, e, { kind: "soon" }, T), (d, e) => ops.sendTo(d, e, ops.placementOfEntry(e, T), T)],
	moveToGroup: [(d, e) => ops.moveToGroup(d, e, "now", null, null, T), (d, e) => ops.moveToGroup(d, e, "now", null, e, T), (d, e) => ops.moveToGroup(d, e, "soon", "Evening", null, T, LATER)],
	createGroup: [(d, e) => ops.createGroup(d, e, "now", "Home", GROUPS, T), (d, e) => ops.createGroup(d, e, "now", "No section", GROUPS, T)],
	setRepeat: [(d, e) => ops.setRepeat(d, e, EVERY_DAY, T), (d, e) => ops.setRepeat(d, e.subtasks[0], EVERY_DAY, T)],
	setSlot: [(d, e) => ops.setSlot(d, e, { date: T, start: 600, end: null }, T)],
	moveToList: [(d, e) => ops.moveToList(d, e, T, T), (d, e) => ops.moveToList(d, e, LATER, T)],
	moveToSoon: [(d, e) => ops.moveToSoon(d, e, T, T)],
	postpone: [(d, e) => ops.postpone(d, e, "2026-12-24", T), (d, e) => ops.postpone(d, e, e.task.dueDate!, T)],
	moveToEnd: [(d, e) => ops.moveToEnd(d, e, "backlog"), (d, e) => ops.moveToEnd(d, e, "soon")],
};

/** Every other operation on a task: where it stands is not what it says, so a task put off stays put off while it is open. */
const KEEPS: Readonly<Record<string, readonly Run[]>> = {
	placeTask: [(d, e) => ops.placeTask(d, e, { text: "Renamed", placement: ops.placementOfEntry(e, T) }, T)],
	reorder: [(d, e) => ops.reorder(d, e, null, named(d, "First"))],
	nest: [(d, e) => ops.nest(d, named(d, "Idea"), e, null), (d, e) => ops.nest(d, named(d, "Idea"), e, e.subtasks[0])],
	setRepeat: [(d, e) => ops.setRepeat(d, e, null, T)],
	rename: [(d, e) => ops.rename(d, e, "Renamed")],
	setLabels: [(d, e) => ops.setLabels(d, e, ["Fast"])],
	setProjects: [(d, e) => ops.setProjects(d, e, ["Home"])],
	setReminder: [(d, e) => ops.setReminder(d, e, "none")],
	clearSlot: [(d, e) => ops.clearSlot(d, e)],
	setCollapsed: [(d, e) => ops.setCollapsed(d, e, true)],
	unfoldAbove: [(d, e) => ops.unfoldAbove(d, e.subtasks[0])],
	setDescription: [(d, e) => ops.setDescription(d, e, "- a point")],
	editDescription: [(d, e) => ops.editDescription(d, e, { kind: "point", text: "a point" })],
	addContext: [(d, e) => ops.addContext(d, e, "context")],
	createSubtask: [(d, e) => ops.createSubtask(d, e, { text: "Sub", placement: { kind: "inbox" } }, T)],
	firstStep: [(d, e) => ops.firstStep(d, e, "First of all")],
	addSubtasks: [(d, e) => ops.addSubtasks(d, e, ["One", "Two"], T)],
	stepSubtask: [(d, e) => ops.stepSubtask(d, e, "Under")],
};

/** Operations that close the task or take it away, and the one that puts it off. */
const ENDS: ReadonlySet<string> = new Set(["setStatus", "pickStatus", "toggleDone", "stop", "remove", "decideLater"]);

/** Exports that change no task that stands in the file: they make a new one, move whole sections, or only read. */
const OTHERS: ReadonlySet<string> = new Set([
	"newTask", "dayOf", "isUndated", "createInList", "createInSoon", "createAtTime", "withProject", "hasOpenSubtask", "snoozedSlot", "placementOfTask", "placementOfEntry", "samePlacement",
	"groupIndex", "usablePresets", "presetPlace", "createInPlace", "createSection", "moveGroupTo", "renameGroup", "removeGroup",
]);

const cases = (table: Readonly<Record<string, readonly Run[]>>) => Object.entries(table).flatMap(([name, runs]) => runs.map((run, i) => ({ name: `${name} (${i + 1})`, run })));

describe("leaving Decide later", () => {
	it("knows every operation: a new one says here whether it places a task", () => {
		const known = new Set([...Object.keys(PLACES), ...Object.keys(KEEPS), ...ENDS, ...OTHERS]);
		expect(Object.keys(ops).filter((name) => !known.has(name))).toEqual([]);
	});

	it.each(cases(PLACES))("$name takes the task out of it, before the file is tidied", ({ run }) => {
		for (const text of ["Today", "Later"]) {
			const doc = parse(FILE);
			expect(named(run(doc, named(doc, text)), text).task.decideLater).toBeNull();
		}
	});

	it.each(cases(PLACES))("$name takes it out at once when a hand wrote the marker twice", ({ run }) => {
		for (const text of ["Today", "Later"]) {
			const doc = parse(FILE.replace(/🤔 \d+/gu, "🤔 14 $&"));
			const after = run(doc, named(doc, text));
			expect(named(after, text).task.decideLater).toBeNull();
			expect(after.serialize().split("\n").find((line) => line.includes(`] ${text}`))).not.toContain("🤔");
		}
	});

	it.each(cases(KEEPS))("$name leaves the task in it", ({ run }) => {
		for (const [text, interval] of [["Today", 3], ["Later", 7]] as const) {
			const doc = parse(FILE);
			const id = named(doc, text).id;
			expect(normalize(run(doc, named(doc, text)), T).byId(id)?.task.decideLater).toBe(interval);
		}
	});
});

/** Every open task a screen draws: the lists, each day's list and its timeline. */
function drawn(doc: TaskDocument): readonly string[] {
	const days = [...new Set(flatten(doc.allTasks()).flatMap((e) => [e.task.dueDate, e.task.slot?.date ?? null]).filter((d): d is string => d !== null))];
	const entries = [...doc.tasks("inbox"), ...doc.tasks("backlog"), ...doc.tasks("done"), ...soonWithoutDate(doc), ...new Set([T, ...days])].flatMap((e) => (typeof e === "string" ? [...dayList(doc, e, T), ...slottedOn(doc, e)] : [e]));
	return entries.map((e) => e.id);
}

describe("a write that forgets the marker cannot lose a task", () => {
	const all = [...cases(PLACES), ...cases(KEEPS), { name: "setStatus", run: ((d, e) => ops.setStatus(d, e, "done", T)) as Run }, { name: "stop", run: ((d, e) => ops.stop(d, e, T)) as Run }];

	it.each(all)("$name leaves every task where it would without the marker, on a screen", ({ run }) => {
		for (const text of ["Today", "Later"]) {
			const doc = parse(FILE);
			const plain = parse(without(FILE));
			const marked = normalize(run(doc, named(doc, text)), T);
			expect(without(marked.serialize())).toBe(normalize(run(plain, named(plain, text)), T).serialize());
			expect(new Set(drawn(marked)).size).toBe(marked.allTasks().length);
		}
	});

	it.each(all)("$name, the marker written back after it as a forgetful write would leave it, settles the same", ({ run }) => {
		for (const text of ["Today", "Later"]) {
			const plain = parse(without(FILE));
			const after = run(plain, named(plain, text));
			const id = named(plain, text).id;
			const entry = after.byId(id)!;
			const forgotten = normalize(after.replace(entry, { ...entry.task, decideLater: 7 }), T);
			expect(without(forgotten.serialize())).toBe(normalize(after, T).serialize());
			expect(new Set(drawn(forgotten)).size).toBe(forgotten.allTasks().length);
		}
	});
});

describe("decideLater", () => {
	const later = { date: "2027-01-02", interval: 7 };

	it("moves the task to the end of the tasks outside any section of Soon, its time and reminder gone, from anywhere", () => {
		for (const text of ["Idea", "Today", "Walk", "Plain", "Read"]) {
			const doc = parse(FILE.replace(`- [ ] Walk 📅 ${T}`, `- [ ] Walk 📅 ${T} ⏰ ${T} 10:00`));
			const after = ops.decideLater(doc, named(doc, text), later);
			const ungrouped = after.groups("soon")[0].entries;
			expect(ungrouped[ungrouped.length - 1].task).toMatchObject({ text, dueDate: later.date, decideLater: 7, slot: null, reminder: DEFAULT_REMINDER });
			const settled = normalize(after, T).groups("soon")[0].entries;
			expect(settled[settled.length - 1].task).toMatchObject({ text, decideLater: 7 });
		}
	});

	it("goes to the near part of a split Soon, from the far one too", () => {
		const doc = TaskDocument.parse(`## Now\n\n## Soon\n### This week\n- [ ] A 📅 ${LATER}\n### This month\n- [ ] B 📅 ${LATER}\n\n## Done\n`, { ...SECTIONS, soonNear: "This week", soonFar: "This month" }, M);
		const after = ops.decideLater(doc, named(doc, "B"), later);
		expect(after.tasks("soonNear").map((e) => e.task.text)).toEqual(["A", "B"]);
	});
});

describe("nesting a repeating task", () => {
	it("takes its rule in the same write", () => {
		const doc = parse(`## Now\n- [ ] A 📅 ${T}\n- [ ] B 📅 ${T} 🔁 every day\n`);
		expect(ops.nest(doc, named(doc, "B"), named(doc, "A"), null).serialize()).toBe(`## Now\n- [ ] A 📅 ${T}\n\t- [ ] B 📅 ${T}\n`);
	});
});
