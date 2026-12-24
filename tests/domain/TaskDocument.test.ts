import { describe, expect, it } from "vitest";
import type { Task } from "../../core/domain/Task";
import { TaskDocument, ungroupedIndex } from "../../core/domain/TaskDocument";
import type { Markers } from "../../core/domain/TaskLine";

const M: Markers = { dueDate: "📅", slot: "⏰" };
const SECTIONS = { inbox: "Inbox", backlog: "Backlog", now: "Now", soon: "Soon", done: "Done" };
const ALL = ["Inbox", "Now", "Soon", "Backlog", "Done"];
const TEXT = `---\ntags: [todo]\n---\n# Список\n\n## Inbox\n- [ ] В инбоксе\n\n## Now\n- [ ] Первая\n- [/] Вторая ⏰ 2026-10-30 14:00-15:00\n  - заметка\n  - [ ] подпункт\n## Soon\n- [ ] Третья 📅 2026-11-03\nПросто текст\n\n## Backlog\n- [ ] Бэклог\n\n## Done\n- [x] Готово\n`;

function parse(text: string): TaskDocument {
	return TaskDocument.parse(text, SECTIONS, M);
}

function task(text: string, patch: Partial<Task> = {}): Task {
	return { status: "todo", statusChar: " ", text, dueDate: null, slot: null, reminder: "notification", repeat: null, labels: [], projects: [], collapsed: false, decideLater: null, closedOn: null, children: [], ...patch };
}

describe("TaskDocument.parse", () => {
	it("round-trips byte for byte", () => {
		expect(parse(TEXT).serialize()).toBe(TEXT);
		expect(parse("").serialize()).toBe("");
		expect(parse("## Now\n- [ ] A").serialize()).toBe("## Now\n- [ ] A");
		expect(parse("## Now\r\n- [ ] A\r\n").serialize()).toBe("## Now\r\n- [ ] A\r\n");
	});

	it("reads a file with both line endings, each line without its own, and writes it with one", () => {
		const doc = parse("## Now\n- [ ] A\r\n- [ ] B\n\r\n## Done\n");
		expect(doc.tasks("now").map((e) => e.task.text)).toEqual(["A", "B"]);
		expect(doc.hasSection("done")).toBe(true);
		expect(doc.serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n\n## Done\n");
		expect(parse("## Now\n- [ ] A\r\n").serialize()).toBe("## Now\n- [ ] A\n");
	});

	it("reads tasks of the five sections", () => {
		const d = parse(TEXT);
		expect(d.tasks("inbox").map((e) => e.task.text)).toEqual(["В инбоксе"]);
		expect(d.tasks("backlog").map((e) => e.task.text)).toEqual(["Бэклог"]);
		expect(d.tasks("now").map((e) => e.task.text)).toEqual(["Первая", "Вторая"]);
		expect(d.tasks("now")[1].task.children).toEqual(["  - заметка", "  - [ ] подпункт"]);
		expect(d.tasks("soon").map((e) => e.task.text)).toEqual(["Третья"]);
		expect(d.tasks("done")).toHaveLength(1);
	});

	it("gives every entry its section, index and raw line", () => {
		const d = parse(TEXT);
		expect(d.tasks("now")[1]).toMatchObject({ section: "now", index: 1, raw: "- [/] Вторая ⏰ 2026-10-30 14:00-15:00", indent: "", bullet: "-" });
		expect(d.allTasks().map((e) => [e.section, e.index])).toEqual([["inbox", 0], ["backlog", 0], ["now", 0], ["now", 1], ["soon", 0], ["done", 0]]);
	});

	it("knows which sections exist", () => {
		const d = parse("## Now\n- [ ] A\n");
		expect(d.hasSection("now")).toBe(true);
		expect(d.hasSection("soon")).toBe(false);
		expect(d.tasks("soon")).toEqual([]);
	});

	it("ignores a task-like line outside the three sections", () => {
		expect(parse("- [ ] outside\n## Now\n").allTasks()).toHaveLength(0);
	});

	it("ends a section at a first or second level heading and matches the name after trim", () => {
		const d = parse("##  Now  \n- [ ] A\n# Top\n- [ ] not now\n## Soon\n- [ ] S\n#### Sub\n- [ ] in a group of Soon\n## Done\n");
		expect(d.tasks("now").map((e) => e.task.text)).toEqual(["A"]);
		expect(d.tasks("soon").map((e) => e.task.text)).toEqual(["S", "in a group of Soon"]);
	});

	it("stops the children at a blank line or a shallower line", () => {
		const d = parse("## Now\n- [ ] A\n\tdeep\n\n\tnot a child\n- [ ] B\n  - child of B\nplain\n");
		expect(d.tasks("now")[0].task.children).toEqual(["\tdeep"]);
		expect(d.tasks("now")[1].task.children).toEqual(["  - child of B"]);
		expect(d.tasks("now")).toHaveLength(2);
	});

	it("does not treat a child task line as a task of the section", () => {
		expect(parse("## Now\n- [ ] A\n  - [ ] child\n").tasks("now")).toHaveLength(1);
	});
});

describe("TaskDocument operations", () => {
	it("moves a task with its children to the start of Done without touching the next heading", () => {
		const d = parse(TEXT);
		const out = d.moveEntry(d.tasks("now")[1], "done", "start").serialize();
		expect(out).toContain("## Now\n- [ ] Первая\n## Soon\n");
		expect(out).toContain("## Done\n- [/] Вторая ⏰ 2026-10-30 14:00-15:00\n  - заметка\n  - [ ] подпункт\n- [x] Готово\n");
	});

	it("moves to the end of another section", () => {
		const d = parse("## Now\n- [ ] A\n- [ ] B\n\n## Soon\n- [ ] C\n");
		expect(d.moveEntry(d.tasks("now")[0], "soon", "end").serialize()).toBe("## Now\n- [ ] B\n\n## Soon\n- [ ] C\n- [ ] A\n");
	});

	it("moves before a later task of the same section by its current index", () => {
		const d = parse("## Now\n- [ ] A\n- [ ] B\n- [ ] C\n");
		expect(d.moveEntry(d.tasks("now")[0], "now", 2).serialize()).toBe("## Now\n- [ ] B\n- [ ] A\n- [ ] C\n");
		expect(d.moveEntry(d.tasks("now")[2], "now", 0).serialize()).toBe("## Now\n- [ ] C\n- [ ] A\n- [ ] B\n");
	});

	it("moves into an empty section right after its heading", () => {
		const d = parse("## Now\n- [ ] A\n\n## Soon\n\n## Done\n");
		expect(d.moveEntry(d.tasks("now")[0], "done", "start").serialize()).toBe("## Now\n\n## Soon\n\n## Done\n- [ ] A\n");
	});

	it("inserts at the end of a section before the blank line that separates sections", () => {
		const d = parse("## Now\n- [ ] A\n\n## Soon\n");
		expect(d.insert("now", "end", task("B")).serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n\n## Soon\n");
		expect(d.insert("soon", "end", task("B")).serialize()).toBe("## Now\n- [ ] A\n\n## Soon\n- [ ] B\n");
	});

	it("inserts before the task at a numeric position", () => {
		const d = parse("## Now\n- [ ] A\n- [ ] B\n");
		expect(d.insert("now", 0, task("X")).serialize()).toBe("## Now\n- [ ] X\n- [ ] A\n- [ ] B\n");
		expect(d.insert("now", 1, task("X", { dueDate: "2026-11-03" })).serialize()).toBe("## Now\n- [ ] A\n- [ ] X 📅 2026-11-03\n- [ ] B\n");
		expect(d.insert("now", 5, task("X")).serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n- [ ] X\n");
	});

	it("inserts into a file without a trailing newline", () => {
		expect(parse("## Now\n- [ ] A").insert("now", "end", task("B")).serialize()).toBe("## Now\n- [ ] A\n- [ ] B");
	});

	it("throws when inserting into a missing section", () => {
		expect(() => parse("## Now\n").insert("soon", "end", task("B"))).toThrow();
	});

	it("keeps raw when the task did not change", () => {
		const d = parse("## Now\n-   [ ]   A  \n");
		const e = d.tasks("now")[0];
		expect(d.replace(e, e.task).serialize()).toBe("## Now\n-   [ ]   A  \n");
		expect(d.replace(e, { ...e.task, status: "done", statusChar: "x" }).serialize()).toBe("## Now\n- [x] A\n");
	});

	it("replace writes a change of the reminder kind alone", () => {
		const R = { ...M, alarmSlot: "🚨" };
		const d = TaskDocument.parse("## Now\n- [ ] A ⏰ 2026-10-30 10:00\n", SECTIONS, R);
		const e = d.tasks("now")[0];
		expect(d.replace(e, { ...e.task, reminder: "alarm" }).serialize()).toBe("## Now\n- [ ] A 🚨 2026-10-30 10:00\n");
	});

	it("replace keeps the children and the position", () => {
		const d = parse("## Now\n- [ ] A\n  - note\n- [ ] B\n");
		const e = d.tasks("now")[0];
		expect(d.replace(e, { ...e.task, text: "A2" }).serialize()).toBe("## Now\n- [ ] A2\n  - note\n- [ ] B\n");
	});

	it("removes an entry with its children", () => {
		const d = parse("## Now\n- [ ] A\n  - x\n- [ ] B\n## Soon\n");
		expect(d.removeEntry(d.tasks("now")[0]).serialize()).toBe("## Now\n- [ ] B\n## Soon\n");
		expect(d.removeEntry(d.tasks("now")[1]).serialize()).toBe("## Now\n- [ ] A\n  - x\n## Soon\n");
	});

	it("rejects an entry that no longer matches the document", () => {
		const d = parse("## Now\n- [ ] A\n");
		const e = parse("## Now\n- [ ] Other\n").tasks("now")[0];
		expect(() => d.removeEntry(e)).toThrow();
	});

	it("adds missing sections at the end", () => {
		expect(parse("## Now\n- [ ] A\n").ensureSections(ALL).serialize()).toBe("## Now\n- [ ] A\n\n## Inbox\n\n## Soon\n\n## Backlog\n\n## Done\n");
		expect(parse("## Now\n- [ ] A").ensureSections(["Now", "Soon"]).serialize()).toBe("## Now\n- [ ] A\n\n## Soon\n");
		expect(parse("## Now\n\n").ensureSections(["Now", "Soon"]).serialize()).toBe("## Now\n\n## Soon\n");
	});

	it("returns the same document when every section exists", () => {
		const d = parse(TEXT);
		expect(d.ensureSections(ALL)).toBe(d);
	});

	it("builds an empty file with every section", () => {
		expect(TaskDocument.empty(ALL)).toBe("## Inbox\n\n## Now\n\n## Soon\n\n## Backlog\n\n## Done\n");
	});
});

describe("groups inside a list", () => {
	const G = { ...SECTIONS, ungrouped: "No section" };
	const parseG = (text: string) => TaskDocument.parse(text, G, M);
	const shape = (d: TaskDocument) => d.groups("now").map((g) => ({ name: g.name, heading: g.heading, tasks: g.entries.map((e) => e.task.text) }));

	it("reads a `###` line in a list as text: its tasks are the list's, outside any section", () => {
		const text = "## Now\n### Вечер\n- [ ] A\n#### Утро\n- [ ] B\n## Soon\n### Later\n- [ ] C\n";
		const d = parseG(text);
		expect(d.tasks("now").map((e) => [e.task.text, e.group])).toEqual([["A", null], ["B", "Утро"]]);
		expect(d.tasks("soon").map((e) => [e.task.text, e.group])).toEqual([["C", null]]);
		expect(d.groups("soon").map((g) => g.name)).toEqual([null]);
		expect(d.serialize()).toBe(text);
	});

	it("keeps reading a list past ####", () => {
		const text = "## Now\n- [ ] A\n#### Вечер\n- [ ] B\n##### note\n- [ ] C\n## Soon\n";
		const d = parseG(text);
		expect(d.tasks("now").map((e) => e.task.text)).toEqual(["A", "B", "C"]);
		expect(d.tasks("now").map((e) => e.group)).toEqual([null, "Вечер", "Вечер"]);
		expect(d.tasks("soon")).toHaveLength(0);
		expect(d.serialize()).toBe(text);
	});

	it("reads the ungrouped heading as null", () => {
		const d = parseG("## Now\n#### Morning\n- [ ] A\n#### No section\n- [ ] B\n");
		expect(shape(d)).toEqual([
			{ name: null, heading: false, tasks: [] },
			{ name: "Morning", heading: true, tasks: ["A"] },
			{ name: null, heading: true, tasks: ["B"] },
		]);
		expect(ungroupedIndex(d.groups("now"))).toBe(2);
		expect(d.tasks("now").map((e) => e.group)).toEqual(["Morning", null]);
	});

	it("reads every #### as a named group without an ungrouped name", () => {
		const d = TaskDocument.parse("## Now\n#### No section\n- [ ] B\n", SECTIONS, M);
		expect(d.tasks("now")[0].group).toBe("No section");
	});

	it("trims heading names", () => {
		expect(parseG("## Now\n#### Вечер  \n- [ ] A\n").tasks("now")[0].group).toBe("Вечер");
	});

	it("names are case-sensitive", () => {
		const d = parseG("## Now\n#### Evening\n- [ ] A\n#### evening\n- [ ] B\n");
		expect(d.groups("now").map((g) => g.name)).toEqual([null, "Evening", "evening"]);
	});

	it("a heading ends a task's children", () => {
		const d = parseG("## Now\n- [ ] A\n  - child\n#### X\n- [ ] B\n");
		expect(d.tasks("now")[0].task.children).toEqual(["  - child"]);
		expect(d.tasks("now")[1].group).toBe("X");
	});

	it("inserts at start and end of the ungrouped group", () => {
		expect(parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n").insert("now", "end", task("N")).serialize()).toBe("## Now\n- [ ] A\n- [ ] N\n#### X\n- [ ] B\n");
		expect(parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n").insert("now", "start", task("N")).serialize()).toBe("## Now\n- [ ] N\n- [ ] A\n#### X\n- [ ] B\n");
		expect(parseG("## Now\n#### X\n- [ ] B\n").insert("now", "end", task("N")).serialize()).toBe("## Now\n- [ ] N\n#### X\n- [ ] B\n");
		expect(parseG("## Now\n#### X\n- [ ] B\n#### No section\n- [ ] C\n\n## Soon\n").insert("now", "end", task("N")).serialize()).toBe(
			"## Now\n#### X\n- [ ] B\n#### No section\n- [ ] C\n- [ ] N\n\n## Soon\n",
		);
		expect(parseG("## Now\n#### X\n- [ ] B\n#### No section\n- [ ] C\n").insert("now", "start", task("N")).serialize()).toBe(
			"## Now\n#### X\n- [ ] B\n#### No section\n- [ ] N\n- [ ] C\n",
		);
	});

	it("moves a task to the end of the ungrouped group, out of its group", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n- [ ] C\n");
		expect(d.moveEntry(d.tasks("now")[1], "now", "end").serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n#### X\n- [ ] C\n");
	});

	it("inserts at the end of a group", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n- [ ] C\n");
		expect(d.insert("now", { endOf: 1 }, task("N")).serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] B\n- [ ] N\n#### Y\n- [ ] C\n");
		expect(parseG("## Now\n#### X\n\n#### Y\n").insert("now", { endOf: 1 }, task("N")).serialize()).toBe("## Now\n#### X\n- [ ] N\n\n#### Y\n");
	});

	it("a number inserts before that task, inside its group", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n");
		expect(d.insert("now", 1, task("N")).serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] N\n- [ ] B\n");
	});

	it("marks a group with only blank lines as blank", () => {
		const d = parseG("## Now\n#### X\n\n#### Y\ntext\n#### Z\n- [ ] A\n");
		expect(d.groups("now").map((g) => [g.name, g.blank])).toEqual([[null, true], ["X", true], ["Y", false], ["Z", false]]);
	});
});

describe("group blocks", () => {
	const G = { ...SECTIONS, ungrouped: "No section" };
	const parseG = (text: string) => TaskDocument.parse(text, G, M);

	it("adds a group before another and at the end", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n\n## Soon\n");
		expect(d.addGroup("now", "Y", 2).serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n\n## Soon\n");
		expect(d.addGroup("now", "Y", 1).serialize()).toBe("## Now\n- [ ] A\n#### Y\n#### X\n- [ ] B\n\n## Soon\n");
		expect(parseG("## Now\n\n## Soon\n").addGroup("now", "Y", 1).serialize()).toBe("## Now\n#### Y\n\n## Soon\n");
		expect(() => d.addGroup("now", "Y", 0)).toThrow();
	});

	it("moves the headless top block down under the ungrouped heading", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n");
		expect(d.moveGroup("now", 0, 2).serialize()).toBe("## Now\n#### X\n- [ ] B\n#### No section\n- [ ] A\n");
	});

	it("moves a group up, children and text with it", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n- [ ] C\n  - child\nnote\n\n## Soon\n");
		expect(d.moveGroup("now", 2, 1).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n  - child\nnote\n#### X\n- [ ] B\n\n## Soon\n");
		expect(d.moveGroup("now", 1, 3).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n  - child\nnote\n#### X\n- [ ] B\n\n## Soon\n");
		expect(d.moveGroup("now", 1, 2).serialize()).toBe(d.serialize());
	});

	it("merges a group into the end of another and drops its heading", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n- [ ] C\n- [ ] D\n\n## Soon\n");
		expect(d.mergeGroup("now", 2, 1, "end").serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] B\n- [ ] C\n- [ ] D\n\n## Soon\n");
		expect(d.mergeGroup("now", 1, 0, "end").serialize()).toBe("## Now\n- [ ] A\n- [ ] B\n#### Y\n- [ ] C\n- [ ] D\n\n## Soon\n");
	});

	it("merges the top tasks into the start of the ungrouped heading group", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### No section\n- [ ] C\n");
		expect(d.mergeGroup("now", 0, 2, "start").serialize()).toBe("## Now\n#### X\n- [ ] B\n#### No section\n- [ ] A\n- [ ] C\n");
	});

	it("renames a group's heading", () => {
		expect(parseG("## Now\n#### X\n- [ ] B\n").renameGroup("now", 1, "Вечер").serialize()).toBe("## Now\n#### Вечер\n- [ ] B\n");
	});

	it("deletes a blank group with its blank lines; refuses one with text", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n\n#### Y\n- [ ] B\n#### Z\n\n## Soon\n");
		expect(d.deleteGroup("now", 1).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] B\n#### Z\n\n## Soon\n");
		expect(d.deleteGroup("now", 3).serialize()).toBe("## Now\n- [ ] A\n#### X\n\n#### Y\n- [ ] B\n\n## Soon\n");
		expect(() => d.deleteGroup("now", 2)).toThrow();
	});
});

describe("TaskDocument.replaceAll", () => {
	const TEXT3 = "## Now\n- [ ] A\n- [/] B 📅 2026-11-03\n\tОписание\n\t- [ ] B1\n\t\t- [ ] B11\n- [ ] C ⏰ 2026-11-03 10:00\n\n## Done\n- [x] D\n";

	it("rewrites the tasks as one replace after another would", () => {
		const doc = parse(TEXT3);
		const [a, b, c] = doc.tasks("now");
		const changes = [
			[c, { ...c.task, text: "C2", slot: null }],
			[a, { ...a.task, status: "done", statusChar: "x" }],
			[b, { ...b.task, text: "B2", dueDate: null, children: ["\tДругое", "\tописание", ...b.task.children.slice(1)] }],
		] as const;
		let sequential = doc;
		for (const [entry, next] of changes) sequential = sequential.replace(sequential.find(entry.section, entry.index, entry.path)!, next);
		expect(doc.replaceAll(changes).serialize()).toBe(sequential.serialize());
		expect(doc.replaceAll(changes).serialize()).toBe(
			"## Now\n- [x] A\n- [/] B2\n\tДругое\n\tописание\n\t- [ ] B1\n\t\t- [ ] B11\n- [ ] C2\n\n## Done\n- [x] D\n",
		);
	});

	it("rewrites a task and its subtasks together when only their own lines change", () => {
		const doc = parse(TEXT3);
		const b = doc.tasks("now")[1];
		const b1 = b.subtasks[0];
		const b11 = b1.subtasks[0];
		const changes = [
			[b11, { ...b11.task, text: "B11!" }],
			[b, { ...b.task, text: "B!" }],
			[b1, { ...b1.task, text: "B1!" }],
		] as const;
		let sequential = doc;
		for (const [entry, next] of changes) {
			const fresh = sequential.find(entry.section, entry.index, entry.path)!;
			sequential = sequential.replace(fresh, { ...fresh.task, text: next.text });
		}
		expect(doc.replaceAll(changes).serialize()).toBe(sequential.serialize());
		expect(doc.replaceAll(changes).serialize()).toBe("## Now\n- [ ] A\n- [/] B! 📅 2026-11-03\n\tОписание\n\t- [ ] B1!\n\t\t- [ ] B11!\n- [ ] C ⏰ 2026-11-03 10:00\n\n## Done\n- [x] D\n");
	});

	it("refuses to rewrite the lines under a task along with one of its subtasks", () => {
		const doc = parse(TEXT3);
		const b = doc.tasks("now")[1];
		const b1 = b.subtasks[0];
		expect(() => doc.replaceAll([[b, { ...b.task, children: [] }], [b1, { ...b1.task, text: "B1!" }]])).toThrow(/overlap/);
		expect(() => doc.replaceAll([[b1, { ...b1.task, text: "X" }], [b1, { ...b1.task, text: "Y" }]])).toThrow(/overlap/);
	});

	it("keeps the file's line ends", () => {
		const doc = parse("## Now\r\n- [ ] A\r\n- [ ] B");
		const [a, b] = doc.tasks("now");
		expect(doc.replaceAll([[a, { ...a.task, text: "A2" }], [b, { ...b.task, text: "B2" }]]).serialize()).toBe("## Now\r\n- [ ] A2\r\n- [ ] B2");
	});

	it("gives back the document itself when nothing changes", () => {
		const doc = parse(TEXT3);
		const a = doc.tasks("now")[0];
		expect(doc.replaceAll([])).toBe(doc);
		expect(doc.replaceAll([[a, { ...a.task }]])).toBe(doc);
	});

	it("refuses a task of another document", () => {
		const doc = parse(TEXT3);
		const a = doc.tasks("now")[0];
		const other = doc.replace(a, { ...a.task, text: "A2" });
		expect(() => other.replaceAll([[a, { ...a.task, text: "A3" }]])).toThrow(/Task not found/);
	});
});

describe("the last task taken out of a section", () => {
	const G = { ...SECTIONS, ungrouped: "No section" };
	const parseG = (text: string) => TaskDocument.parse(text, G, M);
	const names = (d: TaskDocument) => d.groups("now").map((g) => g.name);

	it("moveEntry to another section, another list or the end takes the section away, blank lines as deleteGroup leaves them", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n\n#### Y\n- [ ] C\n\n## Soon\n- [ ] S\n");
		expect(d.moveEntry(d.tasks("now")[1], "now", { endOf: 2 }).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n- [ ] B\n\n## Soon\n- [ ] S\n");
		expect(d.moveEntry(d.tasks("now")[1], "soon", "end").serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n\n## Soon\n- [ ] S\n- [ ] B\n");
		expect(d.moveEntry(d.tasks("now")[2], "now", "end").serialize()).toBe("## Now\n- [ ] A\n- [ ] C\n#### X\n- [ ] B\n\n## Soon\n- [ ] S\n");
	});

	it("moveEntry within the same section keeps it, its only task too", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n- [ ] C\n");
		expect(d.moveEntry(d.tasks("now")[2], "now", 1).serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] C\n- [ ] B\n");
		const only = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n");
		expect(only.moveEntry(only.tasks("now")[1], "now", { endOf: 1 }).serialize()).toBe(only.serialize());
	});

	it("a subtask taken out of a section keeps it", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n  - [ ] b\n");
		expect(d.moveEntry(d.find("now", 1, [0])!, "now", "end").serialize()).toBe("## Now\n- [ ] A\n- [ ] b\n#### X\n- [ ] B\n");
	});

	it("removeEntry of the last task takes the section away", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n- [ ] C\n");
		expect(d.removeEntry(d.tasks("now")[1]).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n");
		expect(names(d.removeEntry(d.tasks("now")[0]))).toEqual([null, "X", "Y"]);
	});

	it("nestEntry of the last task under a task of another section takes it away, under one of the same keeps it", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n#### Y\n- [ ] C\n");
		expect(d.nestEntry(d.tasks("now")[1], d.tasks("now")[2], null).serialize()).toBe("## Now\n- [ ] A\n#### Y\n- [ ] C\n\t- [ ] B\n");
		const same = parseG("## Now\n#### X\n- [ ] B\n- [ ] C\n");
		expect(same.nestEntry(same.tasks("now")[1], same.tasks("now")[0], null).serialize()).toBe("## Now\n#### X\n- [ ] B\n\t- [ ] C\n");
	});

	it("a section with text stays when its last task goes", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\nnote\n- [ ] B\n");
		expect(d.removeEntry(d.tasks("now")[1]).serialize()).toBe("## Now\n- [ ] A\n#### X\nnote\n");
	});

	it("an emptied No section heading is left to rule 8", () => {
		const d = parseG("## Now\n#### X\n- [ ] A\n#### No section\n- [ ] B\n");
		expect(d.moveEntry(d.tasks("now")[1], "now", { endOf: 1 }).serialize()).toBe("## Now\n#### X\n- [ ] A\n- [ ] B\n#### No section\n");
	});
});

describe("splitGroup", () => {
	const G = { ...SECTIONS, ungrouped: "No section" };
	const parseG = (text: string) => TaskDocument.parse(text, G, M);

	it("takes the given tasks with their subtasks into a new section right after the group; text and the others stay", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n- [ ] C\n  - [ ] c\nnote\n- [ ] D\n\n#### Y\n- [ ] E\n");
		const [, b, c, dd] = d.tasks("now");
		expect(d.splitGroup("now", 1, "Z", [c, dd]).serialize()).toBe("## Now\n- [ ] A\n#### X\n- [ ] B\nnote\n#### Z\n- [ ] C\n  - [ ] c\n- [ ] D\n\n#### Y\n- [ ] E\n");
		expect(d.splitGroup("now", 1, "Z", [b, c, dd]).serialize()).toBe("## Now\n- [ ] A\n#### X\nnote\n#### Z\n- [ ] B\n- [ ] C\n  - [ ] c\n- [ ] D\n\n#### Y\n- [ ] E\n");
	});

	it("leaves the group it emptied", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n");
		expect(d.splitGroup("now", 1, "Z", [d.tasks("now")[1]]).serialize()).toBe("## Now\n- [ ] A\n#### X\n#### Z\n- [ ] B\n");
	});

	it("from the top block, the new section is the first heading", () => {
		const d = parseG("## Now\n- [ ] A\n- [ ] B\n#### X\n- [ ] C\n");
		expect(d.splitGroup("now", 0, "Z", [d.tasks("now")[1]]).serialize()).toBe("## Now\n- [ ] A\n#### Z\n- [ ] B\n#### X\n- [ ] C\n");
		expect(d.splitGroup("now", 0, "Z", d.tasks("now").slice(0, 2)).serialize()).toBe("## Now\n#### Z\n- [ ] A\n- [ ] B\n#### X\n- [ ] C\n");
	});

	it("with nothing to take is addGroup after the group", () => {
		const d = parseG("## Now\n- [ ] A\n#### X\n- [ ] B\n\n## Soon\n");
		expect(d.splitGroup("now", 1, "Z", []).serialize()).toBe(d.addGroup("now", "Z", 2).serialize());
		expect(d.splitGroup("now", 0, "Z", []).serialize()).toBe(d.addGroup("now", "Z", 1).serialize());
	});
});
