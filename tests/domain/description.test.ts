import { describe, expect, it } from "vitest";
import { descriptionMarkdown, descriptionTrace, editedDescription, withContext } from "../../core/domain/description";
import { DayBoundary } from "../../core/domain/DayBoundary";
import { createInPlace, placeTask, setDescription } from "../../core/domain/operations";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰" };
const SECTIONS = { inbox: "Inbox", now: "Now", soon: "Soon", done: "Done" };
const MIXED = [
	"## Now",
	"- [ ] Задача 1",
	"\t- Описание её",
	"\t- Ещё её описание",
	"\t- [ ] Задача 2 (подзадача)",
	"\t\t- Описание подзадачи",
	"\t- Снова описание задачи 1",
	"- [ ] Другая",
	"",
	"## Soon",
	"",
	"## Done",
	"",
].join("\n");

function parse(text: string): TaskDocument {
	return TaskDocument.parse(text, SECTIONS, M);
}

function nowLines(doc: TaskDocument): string[] {
	const text = doc.serialize();
	return text.slice(0, text.indexOf("\n\n## Soon")).split("\n").slice(1);
}

describe("a task's description", () => {
	const doc = parse(MIXED);
	const task = doc.tasks("now")[0];

	it("is the task's lines without a checkbox, in file order, wherever they stand among its subtasks", () => {
		expect(descriptionMarkdown(task)).toBe("- Описание её\n- Ещё её описание\n- Снова описание задачи 1");
	});

	it("leaves the lines under a subtask to the subtask", () => {
		expect(descriptionMarkdown(task.subtasks[0])).toBe("- Описание подзадачи");
	});

	it("is null for a task without such lines", () => {
		expect(descriptionMarkdown(doc.tasks("now")[1])).toBeNull();
	});

	it("keeps the depth of its nested lines below its first level", () => {
		const nested = parse("## Now\n- [ ] Trip\n\t- Багаж\n\t\t- чемодан\n\t\t\t> цитата\n");
		expect(descriptionMarkdown(nested.tasks("now")[0])).toBe("- Багаж\n\t- чемодан\n\t\t> цитата");
	});

	it("is written as one block right under the task, before its subtasks, which keep their own lines", () => {
		expect(nowLines(setDescription(doc, task, "- Новое\n\t- глубже"))).toEqual([
			"- [ ] Задача 1",
			"\t- Новое",
			"\t\t- глубже",
			"\t- [ ] Задача 2 (подзадача)",
			"\t\t- Описание подзадачи",
			"- [ ] Другая",
		]);
	});

	it("changes nothing when it is saved as it was", () => {
		expect(setDescription(doc, task, "- Описание её\n- Ещё её описание\n- Снова описание задачи 1")).toBe(doc);
		expect(setDescription(doc, doc.tasks("now")[1], "  \n")).toBe(doc);
	});

	it("goes away when emptied, leaving the subtasks", () => {
		for (const empty of ["", "\n  \n"]) {
			expect(nowLines(setDescription(doc, task, empty))).toEqual(["- [ ] Задача 1", "\t- [ ] Задача 2 (подзадача)", "\t\t- Описание подзадачи", "- [ ] Другая"]);
		}
	});

	it("reads a lone empty point as none: it goes away, and a task without one gets nothing", () => {
		for (const point of ["- ", "  -  \n"]) {
			expect(nowLines(setDescription(doc, task, point))).toEqual(["- [ ] Задача 1", "\t- [ ] Задача 2 (подзадача)", "\t\t- Описание подзадачи", "- [ ] Другая"]);
			expect(setDescription(doc, doc.tasks("now")[1], point)).toBe(doc);
		}
		expect(nowLines(setDescription(doc, doc.tasks("now")[1], "- a")).slice(-2)).toEqual(["- [ ] Другая", "\t- a"]);
	});

	it("drops blank lines, which would end the task in the file", () => {
		expect(nowLines(setDescription(doc, doc.tasks("now")[1], "- a\n\n- b\n"))).toContain("\t- b");
		expect(nowLines(setDescription(doc, doc.tasks("now")[1], "- a\n\n- b\n")).slice(-3)).toEqual(["- [ ] Другая", "\t- a", "\t- b"]);
	});

	it("takes the indent of the task's subtasks, else the file's step, else a tab", () => {
		const spaces = parse("## Now\n- [ ] A\n    - [ ] sub\n- [ ] B\n\n## Soon\n\n## Done\n");
		expect(nowLines(setDescription(spaces, spaces.tasks("now")[1], "- x"))).toEqual(["- [ ] A", "    - [ ] sub", "- [ ] B", "    - x"]);
		const flat = parse("## Now\n- [ ] B\n\n## Soon\n\n## Done\n");
		expect(nowLines(setDescription(flat, flat.tasks("now")[0], "- x"))).toEqual(["- [ ] B", "\t- x"]);
	});

	it("keeps a task line nested under a description line as a subtask when the description changes", () => {
		const odd = parse("## Now\n- [ ] A\n\t- note\n\t\t- [ ] deep\n\t\t\tits line\n\n## Soon\n\n## Done\n");
		const a = odd.tasks("now")[0];
		expect(descriptionMarkdown(a)).toBe("- note");
		expect(nowLines(setDescription(odd, a, "- other"))).toEqual(["- [ ] A", "\t- other", "\t\t- [ ] deep", "\t\t\tits line"]);
	});
});

describe("a description and the tasks typed in place", () => {
	const TODAY = "2026-11-01";
	const doc = parse(MIXED);
	const [first, other] = doc.tasks("now");
	const inNow = (before: typeof first | null) => ({ kind: "list", list: "now", group: null, before, date: null }) as const;

	it("a new task right before a task with a description goes above its line, the description staying under it", () => {
		const lines = nowLines(createInPlace(doc, "X", inNow(first), TODAY, DayBoundary.MIDNIGHT));
		expect(lines).toEqual(["- [ ] X 📅 2026-11-01", ...MIXED.split("\n").slice(1, 8)]);
	});

	it("a new task right after a task with a description goes under the whole description", () => {
		const lines = nowLines(createInPlace(doc, "X", inNow(other), TODAY, DayBoundary.MIDNIGHT));
		expect(lines).toEqual([...MIXED.split("\n").slice(1, 7), "- [ ] X 📅 2026-11-01", "- [ ] Другая"]);
	});

	it("a new subtask right before a subtask with a description leaves both descriptions where they were", () => {
		const place = { kind: "subtask", parent: first, before: first.subtasks[0] } as const;
		const created = createInPlace(doc, "X", place, TODAY, DayBoundary.MIDNIGHT);
		expect(nowLines(created)).toEqual(["- [ ] Задача 1", "\t- Описание её", "\t- Ещё её описание", "\t- [ ] X", "\t- [ ] Задача 2 (подзадача)", "\t\t- Описание подзадачи", "\t- Снова описание задачи 1", "- [ ] Другая"]);
		expect(descriptionMarkdown(created.tasks("now")[0])).toBe(descriptionMarkdown(first));
		expect(descriptionMarkdown(created.tasks("now")[0].subtasks[1])).toBe("- Описание подзадачи");
	});

	it("a new last subtask leaves the description with its task", () => {
		const created = createInPlace(doc, "X", { kind: "subtask", parent: first, before: null }, TODAY, DayBoundary.MIDNIGHT);
		expect(descriptionMarkdown(created.tasks("now")[0])).toBe(descriptionMarkdown(first));
		expect(created.tasks("now")[0].subtasks.map((s) => s.task.text)).toEqual(["Задача 2 (подзадача)", "X"]);
	});

	it("a rename in place keeps the task's description and subtasks", () => {
		const renamed = placeTask(doc, first, { text: "Новое имя", placement: { kind: "soon" } }, TODAY);
		const moved = renamed.tasks("soon")[0];
		expect(moved.task.text).toBe("Новое имя");
		expect(descriptionMarkdown(moved)).toBe(descriptionMarkdown(first));
		expect(moved.subtasks.map((s) => s.task.text)).toEqual(["Задача 2 (подзадача)"]);
		const same = placeTask(doc, first, { text: "Новое имя", placement: { kind: "now" } }, TODAY);
		expect(descriptionMarkdown(same.tasks("now")[0])).toBe(descriptionMarkdown(first));
	});
});

describe("editedDescription: an edit touches only blocks of its kind", () => {
	const MD = [
		"Plain text first",
		"- A point",
		"\t- under the point",
		"- Диалоги:",
		"\t- claude://one",
		"- Остановился: on the intro",
		"- Контекст: from Max",
		"> a quote",
	].join("\n");

	it("own: the new lines take the first own block's place, the other own blocks go; trace and context stay", () => {
		expect(editedDescription(MD, { kind: "own", markdown: "- New\n\t- deeper" })).toBe(
			["- New", "\t- deeper", "- Диалоги:", "\t- claude://one", "- Остановился: on the intro", "- Контекст: from Max"].join("\n"),
		);
		expect(editedDescription("- Контекст: c", { kind: "own", markdown: "Mine" })).toBe("Mine\n- Контекст: c");
		expect(editedDescription(MD, { kind: "own", markdown: "" })).toBe(["- Диалоги:", "\t- claude://one", "- Остановился: on the intro", "- Контекст: from Max"].join("\n"));
	});

	it("point: a text of several lines stays one point with its lines as typed, a brief in a block of code too", () => {
		const brief = "```\nРади чего: поездка\n\nЧто известно:\n- бюджет\n\t- на двоих\n```\n";
		const point = "- ```\n  Ради чего: поездка\n  Что известно:\n  - бюджет\n  \t- на двоих\n  ```";
		expect(editedDescription("- a\n- Контекст: c", { kind: "point", text: brief })).toBe(`- a\n${point}\n- Контекст: c`);
		expect(editedDescription(`- a\n${point}`, { kind: "point", text: "next" })).toBe(`- a\n${point}\n- next`);
	});

	it("point: after the last own block; plain text and a deeper line kept as own blocks", () => {
		expect(editedDescription(MD, { kind: "point", text: " one  more " })).toBe([...MD.split("\n"), "- one more"].join("\n"));
		expect(editedDescription("\t- deeper first\n- Контекст: c", { kind: "point", text: "p" })).toBe("\t- deeper first\n- p\n- Контекст: c");
		expect(editedDescription(null, { kind: "point", text: "p" })).toBe("- p");
		expect(editedDescription("- Диалоги:\n\t- l", { kind: "point", text: "p" })).toBe("- p\n- Диалоги:\n\t- l");
	});

	it("context: the context line last, as withContext writes it", () => {
		expect(editedDescription(MD, { kind: "context", text: "more" })).toBe(withContext(MD, "more"));
		expect(editedDescription(null, { kind: "context", text: "c" })).toBe("- Контекст: c");
	});

	it("trace: a link under Диалоги, never twice; a result wrapped; Остановился replaced in place", () => {
		expect(editedDescription(MD, { kind: "trace", dialog: "claude://two" })).toBe(MD.replace("\t- claude://one", "\t- claude://one\n\t- claude://two"));
		expect(editedDescription(MD, { kind: "trace", dialog: "claude://one" })).toBe(MD);
		expect(editedDescription(MD, { kind: "trace", stopped: "the outline\nis done" })).toBe(MD.replace("- Остановился: on the intro", "- Остановился: the outline is done"));
		expect(editedDescription(MD, { kind: "trace", result: "Topic - research" })).toBe(MD.replace("- Остановился:", "- Результаты:\n\t- [[Topic - research]]\n- Остановился:"));
		expect(editedDescription(MD, { kind: "trace", result: "[[Topic - research]]" })).toBe(MD.replace("- Остановился:", "- Результаты:\n\t- [[Topic - research]]\n- Остановился:"));
	});

	it("trace with none yet: before the first context block, else last; items in their order", () => {
		expect(editedDescription("- p\n- Контекст: c", { kind: "trace", dialog: "d", result: "r", stopped: "s" })).toBe(
			["- p", "- Диалоги:", "\t- d", "- Результаты:", "\t- [[r]]", "- Остановился: s", "- Контекст: c"].join("\n"),
		);
		expect(editedDescription("- p", { kind: "trace", stopped: "s" })).toBe("- p\n- Остановился: s");
		expect(editedDescription("- Остановился: s", { kind: "trace", dialog: "d" })).toBe("- Диалоги:\n\t- d\n- Остановился: s");
	});

	it("an edit that changes nothing gives the markdown back", () => {
		expect(editedDescription(MD, { kind: "trace" })).toBe(MD);
		expect(editedDescription(MD, { kind: "point", text: "  " })).toBe(MD);
	});
});

describe("descriptionTrace", () => {
	it("reads the trace's summary: dialogs, the number of results, where it stopped", () => {
		expect(descriptionTrace("- p\n- Диалоги:\n\t- a\n- Результаты:\n\t- [[x]]\n\t- [[y]]\n- Остановился: here")).toEqual({ dialogs: true, results: 2, stopped: "here" });
		expect(descriptionTrace("- Результаты:\n\t- [[x]]")).toEqual({ results: 1 });
		expect(descriptionTrace("- p\n- Контекст: c")).toBeNull();
		expect(descriptionTrace(null)).toBeNull();
	});
});
