import { describe, expect, it } from "vitest";
import { SyncConflicts } from "../../core/application/syncConflicts";
import { TaskRules } from "../../core/application/TaskRules";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";

const NOW = new Date(2026, 10, 30, 15, 0);

const file = (...lines: string[]) => `${lines.join("\n")}\n`;

const BASE = file(
	"## Inbox",
	"",
	"- [ ] Idea",
	"",
	"## Now",
	"",
	"- [ ] Позвонить бабушке",
	"- [ ] Купить молоко 📅 2026-11-30",
	"#### Evening",
	"- [ ] Read book",
	"",
	"## Soon",
	"",
	"- [ ] Plan trip",
	"- [ ] Fix bike",
	"\t- [ ] Buy tube",
	"",
	"## Backlog",
	"",
	"## Done",
	"",
	"- [x] Old",
);

const NOW_FILE = file(
	"## Inbox",
	"",
	"- [ ] Idea",
	"- [ ] New on the Mac",
	"",
	"## Now",
	"",
	"- [ ] Купить молоко 📅 2026-11-30",
	"- [ ] Plan trip 📅 2026-11-30",
	"#### Evening",
	"- [ ] Read book",
	"",
	"## Soon",
	"",
	"- [ ] Позвонить бабушке 📅 2026-12-01",
	"- [ ] Fix bike",
	"\t- [ ] Buy tube",
	"",
	"## Backlog",
	"",
	"## Done",
	"",
	"- [x] Old",
);

const edit = (text: string, from: string, to: string) => {
	expect(text).toContain(from);
	return text.replace(from, to);
};

function conflicts() {
	return new SyncConflicts(new TaskRules(new FakeSettingsStore(), { now: () => NOW }));
}

describe("a conflict copy's name", () => {
	it("names the device, two spaces after it or one, and the minute", () => {
		const rules = conflicts();
		expect(rules.copyNamed("TODOs Tasks (Conflicted copy iphone  202611301401).md", "TODOs Tasks.md")).toEqual({
			file: "TODOs Tasks (Conflicted copy iphone  202611301401).md",
			device: "iphone",
			at: new Date(2026, 10, 30, 14, 1),
		});
		expect(rules.copyNamed("TODOs Tasks (Conflicted copy work's macbook 202611231641).md", "TODOs Tasks.md")?.device).toBe("work's macbook");
	});

	it("is the tasks file's own, in its folder", () => {
		const rules = conflicts();
		expect(rules.copyNamed("Plan (Conflicted copy iphone  202611301401).md", "Tasks/Plan.md")?.device).toBe("iphone");
		expect(rules.copyNamed("Other (Conflicted copy iphone  202611301401).md", "TODOs Tasks.md")).toBeNull();
		expect(rules.copyNamed("TODOs Tasks.md", "TODOs Tasks.md")).toBeNull();
		expect(rules.copyNamed("TODOs Tasks (Conflicted copy iphone 2026113014).md", "TODOs Tasks.md")).toBeNull();
	});
});

describe("the base of a copy", () => {
	it("is the version with the fewest tasks apart from the copy, the latest of equals", () => {
		const rules = conflicts();
		const older = { at: new Date(2026, 10, 30, 1, 1), text: edit(BASE, "- [ ] Idea\n", "") };
		const base = { at: new Date(2026, 10, 30, 5, 3), text: BASE };
		const same = { at: new Date(2026, 10, 30, 5, 53), text: BASE };
		const copy = edit(BASE, "- [ ] Fix bike", "- [x] Fix bike");
		expect(rules.baseOf(copy, [older, base])).toBe(base);
		expect(rules.baseOf(copy, [older, base, same])).toBe(same);
		expect(rules.baseOf(copy, [])).toBeNull();
	});

	it("counts the tasks apart, a task whose label or date changed counting once", () => {
		const rules = conflicts();
		expect(rules.apart(BASE, BASE)).toBe(0);
		expect(rules.apart(BASE, edit(BASE, "- [ ] Plan trip", "- [ ] Plan trip 📅 2026-12-05"))).toBe(1);
		expect(rules.apart(BASE, NOW_FILE)).toBe(3);
	});
});

describe("a copy's changes", () => {
	it("none for a copy equal to an hours-old version: Max did everything after it on the Mac", () => {
		expect(conflicts().changes(BASE, BASE, NOW_FILE)).toEqual([]);
	});

	it("applies a task the phone marked done while the Mac moved other tasks", () => {
		const copy = edit(BASE, "- [ ] Fix bike\n\t- [ ] Buy tube\n", "").replace("## Done\n\n", "## Done\n\n- [x] Fix bike\n\t- [ ] Buy tube\n");
		const changes = conflicts().changes(BASE, copy, NOW_FILE);
		expect(changes).toHaveLength(1);
		expect(changes[0]).toMatchObject({
			verdict: "apply",
			kinds: ["done"],
			base: { title: "Fix bike", status: "todo", key: { section: "soon" } },
			copy: { title: "Fix bike", status: "done", key: { section: "done" } },
			now: { title: "Fix bike", status: "todo" },
			lines: ["- [x] Fix bike", "\t- [ ] Buy tube"],
		});
	});

	it("asks about a task changed on both sides, otherwise", () => {
		const copy = edit(BASE, "- [ ] Позвонить бабушке\n", "").replace("## Done\n\n", "## Done\n\n- [x] Позвонить бабушке\n");
		const [change] = conflicts().changes(BASE, copy, NOW_FILE);
		expect(change).toMatchObject({ verdict: "ask", kinds: ["done"], base: { title: "Позвонить бабушке" }, copy: { status: "done" }, now: { title: "Позвонить бабушке", key: { section: "soon" } } });
	});

	it("leaves out a change the tasks file already has", () => {
		const copy = edit(BASE, "- [ ] Plan trip\n", "").replace("- [ ] Купить молоко 📅 2026-11-30\n", "- [ ] Купить молоко 📅 2026-11-30\n- [ ] Plan trip 📅 2026-11-30\n");
		expect(conflicts().changes(BASE, copy, NOW_FILE)).toEqual([]);
	});

	it("applies a task added on the phone and one removed there that the Mac left alone", () => {
		const copy = edit(edit(BASE, "- [ ] Idea\n", "- [ ] Idea\n- [ ] Buy bread\n"), "#### Evening\n- [ ] Read book\n", "#### Evening\n");
		const changes = conflicts().changes(BASE, copy, NOW_FILE);
		expect(changes.map((c) => [c.verdict, c.kinds, (c.copy ?? c.base)?.title])).toEqual([
			["apply", ["removed"], "Read book"],
			["apply", ["added"], "Buy bread"],
		]);
		expect(changes[1]).toMatchObject({ base: null, now: null, lines: ["- [ ] Buy bread"] });
		expect(changes[0]).toMatchObject({ copy: null, lines: null, now: { title: "Read book" } });
	});

	it("knows a task by who it is: a label, a date, a repeat or a rename in place keeps it the same", () => {
		const copy = edit(edit(BASE, "- [ ] Idea", "- [ ] Idea for the trip"), "- [ ] Read book", "- [ ] Read book 📅 2026-12-04 🔁 every 3 days");
		const changes = conflicts().changes(BASE, copy, NOW_FILE);
		expect(changes.map((c) => [c.verdict, c.kinds, c.base?.title, c.copy?.title])).toEqual([
			["apply", ["edited"], "Idea", "Idea for the trip"],
			["apply", ["moved", "edited"], "Read book", "Read book"],
		]);
	});

	it("sees no change between two days gone by: the screen shows both as today", () => {
		const base = edit(BASE, "- [ ] Read book", "- [ ] Read book 📅 2026-11-16 📌 2026-11-16 23:00");
		const copy = edit(BASE, "- [ ] Read book", "- [ ] Read book 📅 2026-11-17 📌 2026-11-17 00:40");
		expect(conflicts().apart(base, copy)).toBe(0);
		expect(conflicts().changes(base, copy, NOW_FILE)).toEqual([]);
		const tomorrow = edit(BASE, "- [ ] Read book", "- [ ] Read book 📅 2026-12-01");
		expect(conflicts().changes(base, tomorrow, NOW_FILE)).toMatchObject([{ verdict: "ask", kinds: ["moved"] }]);
	});

	it("tells a task put off from the same task on the same day, and its interval from another", () => {
		const day = "- [ ] Plan trip 📅 2026-12-05";
		const put = "- [ ] Plan trip 🤔 7 📅 2026-12-05";
		const [base, copy] = [edit(BASE, "- [ ] Plan trip", day), edit(BASE, "- [ ] Plan trip", put)];
		expect(conflicts().changes(base, copy, base)).toMatchObject([{ verdict: "apply", kinds: ["moved"] }]);
		expect(conflicts().changes(base, copy, copy)).toEqual([]);
		expect(conflicts().apart(copy, edit(BASE, "- [ ] Plan trip", put.replace("7", "14")))).toBe(1);
	});

	it("names every kind a change has: moved, edited and subtasks together", () => {
		const copy = edit(BASE, "- [ ] Fix bike\n\t- [ ] Buy tube", "- [ ] p1 Fix bike 📅 2026-12-03\n\t- [x] Buy tube");
		const [change] = conflicts().changes(BASE, copy, NOW_FILE);
		expect(change).toMatchObject({ verdict: "apply", kinds: ["moved", "edited", "subtasks"] });
	});

	it("without a base, asks about every difference from the tasks file", () => {
		const copy = edit(BASE, "- [ ] Fix bike", "- [x] Fix bike");
		const changes = conflicts().changes(null, copy, NOW_FILE);
		expect(changes.every((c) => c.verdict === "ask" && c.base === null)).toBe(true);
		expect(changes.map((c) => [c.kinds, (c.copy ?? c.now)?.title])).toEqual([
			[["moved"], "Позвонить бабушке"],
			[["moved"], "Plan trip"],
			[["done"], "Fix bike"],
			[["removed"], "New on the Mac"],
		]);
	});

	it("leaves out an edit the tasks file has too: a recording transcribed into its text on both sides", () => {
		const base = edit(BASE, "- [ ] Read book", "- [ ] Recording 0012 #transcribe");
		const copy = edit(BASE, "- [ ] Read book", "- [ ] Позвонить в банк и спросить про карту");
		const now = edit(NOW_FILE, "- [ ] Read book", "- [ ] Позвонить в банк и спросить про карту");
		expect(conflicts().changes(base, copy, now)).toEqual([]);
	});

	it("compares an edit with the task the tasks file has under the copy's title, the open one before a done one", () => {
		const base = edit(BASE, "- [ ] Read book", "- [ ] Заполнить [[Причины]]");
		const copy = edit(BASE, "- [ ] Read book", "- [ ] Заполнить [[noAI - Причины]] 📅 2026-12-05");
		const now = edit(edit(NOW_FILE, "- [ ] Read book", "- [ ] Заполнить [[noAI - Причины]] 📅 2026-12-02"), "## Done\n\n", "## Done\n\n- [x] Заполнить [[noAI - Причины]]\n");
		const changes = conflicts().changes(base, copy, now);
		expect(changes).toHaveLength(1);
		expect(changes[0]).toMatchObject({ verdict: "ask", base: { title: "Заполнить Причины" }, now: { status: "todo", key: { section: "now" } } });
	});

	it("takes the open task of a repeat for the file's side, never a done copy of it in Done", () => {
		const repeat = (line: string) => (text: string) => edit(text, "- [ ] Read book", line);
		const base = repeat("- [ ] Выключить свет 📌 2026-11-30 22:30 🔁 every day")(BASE);
		const copy = repeat("- [ ] Выключить свет 📌 2026-11-30 23:00 🔁 every day")(BASE);
		const now = edit(repeat("- [ ] Выключить свет 📌 2026-11-30 22:30 🔁 every day")(NOW_FILE), "## Done\n\n", "## Done\n\n- [x] Выключить свет 📅 2026-11-29\n- [x] Выключить свет 📅 2026-11-28\n");
		expect(conflicts().changes(base, copy, now)).toMatchObject([{ verdict: "apply", kinds: ["moved"], now: { status: "todo", key: { section: "now" } } }]);
	});

	it("leaves out an edit the tasks file has, though the Mac moved the task since and gave it a repeat and a subtask", () => {
		const base = edit(BASE, "- [ ] Read book", "- [ ] Recording 0012 #transcribe");
		const copy = edit(BASE, "- [ ] Read book", "- [ ] Позвонить в банк");
		const now = edit(edit(NOW_FILE, "#### Evening\n- [ ] Read book\n", "#### Evening\n"), "- [ ] Fix bike\n", "- [ ] Позвонить в банк 📁 🔁 every day\n\t- [ ] Найти номер\n- [ ] Fix bike\n");
		expect(conflicts().changes(base, copy, now)).toEqual([]);
	});

	it("applies a task added on the phone where the Mac added another: one place in the list makes them no one task", () => {
		const copy = edit(BASE, "- [ ] Idea\n", "- [ ] Idea\n- [ ] Buy bread\n");
		const added = (title: string) => edit(BASE, "- [ ] Idea\n", `- [ ] Idea\n- [ ] ${title}\n`);
		expect(conflicts().changes(BASE, copy, added("Call the dentist"))).toMatchObject([{ verdict: "apply", kinds: ["added"], copy: { title: "Buy bread" }, now: null }]);
		for (const typed of ["Buy", "Buy white bread"]) expect(conflicts().changes(BASE, copy, added(typed))).toMatchObject([{ verdict: "ask", copy: { title: "Buy bread" }, now: { title: typed } }]);
	});

	it("leaves out a task the phone added that the tasks file has under its title, open as well", () => {
		const copy = edit(BASE, "- [ ] Idea\n", "- [ ] Idea\n- [ ] Сайт маме 📌 2026-11-30 22:30\n");
		expect(conflicts().changes(BASE, copy, edit(NOW_FILE, "- [ ] Idea\n", "- [ ] Idea\n- [ ] Сайт маме 📅 2026-12-01\n"))).toEqual([]);
		expect(conflicts().changes(BASE, copy, edit(NOW_FILE, "## Done\n\n", "## Done\n\n- [x] Сайт маме\n"))).toMatchObject([{ verdict: "ask", kinds: ["added"], now: { status: "done" } }]);
	});
});

describe("when the tasks file changed a task the copy asks about", () => {
	const copy = edit(BASE, "- [ ] Позвонить бабушке\n", "").replace("## Done\n\n", "## Done\n\n- [x] Позвонить бабушке\n");
	const base = { at: new Date(2026, 10, 30, 5, 3), text: BASE };
	const asked = () => {
		const rules = conflicts();
		const [change] = rules.changes(base.text, copy, NOW_FILE);
		expect(change.verdict).toBe("ask");
		return { rules, change };
	};

	it("is the first saved version of the last run where the task is as the file has it now, after the last one where it isn't", () => {
		const { rules, change } = asked();
		const elsewhere = edit(NOW_FILE, "Позвонить бабушке 📅 2026-12-01", "Позвонить бабушке 📅 2026-12-05");
		const later = [
			{ at: new Date(2026, 10, 30, 9, 0), text: edit(BASE, "- [ ] Idea\n", "") },
			{ at: new Date(2026, 10, 30, 11, 0), text: NOW_FILE },
			{ at: new Date(2026, 10, 30, 13, 0), text: elsewhere },
			{ at: new Date(2026, 10, 30, 14, 0), text: NOW_FILE },
			{ at: new Date(2026, 10, 30, 14, 48), text: NOW_FILE },
		];
		expect(rules.fileChange(change, base, later)).toEqual({ before: new Date(2026, 10, 30, 13, 0), changedAt: new Date(2026, 10, 30, 14, 0) });
		expect(rules.fileChange(change, base, later.slice(0, 2))).toEqual({ before: new Date(2026, 10, 30, 9, 0), changedAt: new Date(2026, 10, 30, 11, 0) });
	});

	it("is after every saved version when none has the task as now yet: only the file has it", () => {
		const { rules, change } = asked();
		expect(rules.fileChange(change, base, [{ at: new Date(2026, 10, 30, 9, 0), text: BASE }])).toEqual({ before: new Date(2026, 10, 30, 9, 0), changedAt: null });
		expect(rules.fileChange(change, base, [])).toEqual({ before: base.at, changedAt: null });
	});

	it("for a task the copy added, is the first version that has a task of its title", () => {
		const added = edit(BASE, "- [ ] Idea\n", "- [ ] Idea\n- [ ] Сайт маме 📅 2026-12-03\n");
		const now = edit(NOW_FILE, "## Done\n\n", "## Done\n\n- [x] Сайт маме\n");
		const rules = conflicts();
		const [change] = rules.changes(base.text, added, now);
		expect(change).toMatchObject({ verdict: "ask", kinds: ["added"] });
		const later = [
			{ at: new Date(2026, 10, 30, 9, 0), text: BASE },
			{ at: new Date(2026, 10, 30, 13, 0), text: now },
		];
		expect(rules.fileChange(change, base, later)).toEqual({ before: new Date(2026, 10, 30, 9, 0), changedAt: new Date(2026, 10, 30, 13, 0) });
	});
});

describe("a side's stored line", () => {
	it("is the task's line in its own text as stored, whatever today's reading made of it", () => {
		const copy = edit(BASE, "- [ ] Fix bike\n\t- [ ] Buy tube\n", "").replace("## Done\n\n", "## Done\n\n- [x] Fix bike\n\t- [ ] Buy tube\n");
		const [change] = conflicts().changes(BASE, copy, NOW_FILE);
		expect(copy.split("\n")[change.copy!.line!]).toBe("- [x] Fix bike");
		expect(BASE.split("\n")[change.base!.line!]).toBe("- [ ] Fix bike");
	});
});

describe("a repeating task", () => {
	it("is never one of the copies it left in Done: gone from the file, it is removed there, when its open line went", () => {
		const repeat = "- [ ] Выключить свет 📌 2026-11-30 22:30 🔁 every day";
		const base = { at: new Date(2026, 10, 30, 5, 3), text: edit(BASE, "- [ ] Read book", repeat) };
		const copy = edit(base.text, repeat, "- [ ] Выключить свет 📌 2026-11-30 23:15 🔁 every day");
		const now = edit(edit(NOW_FILE, "- [ ] Read book\n", ""), "## Done\n\n", "## Done\n\n- [x] Выключить свет 📅 2026-11-29 📌 2026-11-29 22:30\n");
		const rules = conflicts();
		const [change] = rules.changes(base.text, copy, now);
		expect(change).toMatchObject({ verdict: "ask", kinds: ["moved"], now: null });
		const later = [
			{ at: new Date(2026, 10, 30, 12, 0), text: base.text },
			{ at: new Date(2026, 10, 30, 16, 0), text: now },
		];
		expect(rules.fileChange(change, base, later)).toEqual({ before: new Date(2026, 10, 30, 12, 0), changedAt: new Date(2026, 10, 30, 16, 0) });
	});
});

