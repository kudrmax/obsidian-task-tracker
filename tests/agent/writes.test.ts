import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { TaskItem, TaskKey, TaskService } from "../../core/application/contracts";
import { settingsFrom } from "../../core/settings";
import { memoryCore } from "../../obsidian/memoryCore";
import { makeVault, NOW, run, SETTINGS, T, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/**
 * Every write command (Jarvis spec, «Commands»): the file the program writes equals, byte for byte, the file the named
 * `TaskService` method writes over the same text at the same clock, and the answer says what changed.
 */


type Wired = { readonly ref: string; readonly title: string; readonly nextStep?: { readonly ref: string }; readonly descHash?: string };

/** The tasks the program reads, by title, and the refs of their next steps. */
async function refs(vault: string): Promise<Record<string, Wired>> {
	const all = (await run(vault, ["all"])).answer.tasks as Wired[];
	return Object.fromEntries(all.map((t) => [t.title, t]));
}

/** The same write by the core's own method over the same text at the same clock: the text it leaves. */
async function byCore(text: string, write: (tasks: TaskService, find: (title: string) => Promise<TaskItem>) => Promise<unknown>): Promise<string> {
	const { core, file } = memoryCore(text, { now: () => NOW }, settingsFrom(JSON.parse(SETTINGS)));
	await core.tasks.normalize();
	const find = async (title: string): Promise<TaskItem> => {
		const flat = (items: readonly TaskItem[]): TaskItem[] => items.flatMap((i) => [i, ...flat(i.allSubtasks)]);
		const items = flat([...(await core.tasks.openTasks()).map((t) => t.item), ...(await core.tasks.doneView())]);
		const found = items.find((i) => i.title === title);
		if (!found) throw new Error(`no ${title}`);
		return found;
	};
	await write(core.tasks, find);
	return file.text!;
}

/** The program's write over a fresh vault of `text`, and the core's: the two files, and the program's answer. */
async function both(text: string, argv: (r: Record<string, Wired>) => string[], write: (tasks: TaskService, find: (title: string) => Promise<TaskItem>) => Promise<unknown>) {
	const vault = makeVault({ tasks: text });
	const r = await refs(vault);
	const result = await run(vault, argv(r));
	return { program: tasksOf(vault), core: await byCore(text, write), ...result, vault };
}

const key = (item: TaskItem): TaskKey => item.key;

describe("each write is the core's write, byte for byte", () => {
	const cases: { name: string; argv: (r: Record<string, Wired>) => string[]; write: (t: TaskService, f: (title: string) => Promise<TaskItem>) => Promise<unknown>; changed?: string[] }[] = [
		{ name: "add to Inbox by default", argv: () => ["add", "Buy", "milk"], write: (t) => t.createWithId("Buy milk", { kind: "list", list: "inbox", group: null, before: null }) },
		{ name: "add to a section", argv: () => ["add", "Bake bread", "--section", "ideas"], write: (t) => t.createWithId("Bake bread", { kind: "list", list: "inbox", group: "Ideas", before: null }) },
		{ name: "add to Backlog with labels and projects", argv: () => ["add", "Paint", "--to", "backlog", "--label", "focus", "--project", "Дом", "--project", "Учёба"], write: (t) => t.createWithId("Paint", { kind: "list", list: "backlog", group: null, before: null }, null, ["Focus"], ["Дом", "Учёба"]) },
		{ name: "add to Soon's section", argv: () => ["add", "Post a letter", "--to", "soon", "--section", "Errands"], write: (t) => t.createWithId("Post a letter", { kind: "list", list: "soon", group: "Errands", before: null }) },
		{ name: "add to today", argv: () => ["add", "Stretch", "--to", "today"], write: (t) => t.createWithId("Stretch", { kind: "day", date: T, group: null, before: null }) },
		{ name: "add to a later day", argv: () => ["add", "Pay rent", "--to", "+3"], write: (t) => t.createWithId("Pay rent", { kind: "day", date: "2026-11-21", group: null, before: null }) },
		{ name: "add on the timeline", argv: () => ["add", "Gym", "--time", "18:00-19:00", "--to", "tomorrow"], write: (t) => t.createWithId("Gym", { kind: "slot", slot: { date: "2026-11-19", start: 18 * 60, end: 19 * 60 } }) },
		{ name: "add with a note", argv: () => ["add", "Call mom", "--note", "- about the weekend"], write: (t) => t.createWithId("Call mom", { kind: "list", list: "inbox", group: null, before: null }, null, [], undefined, null, "- about the weekend") },
		{ name: "add under a task", argv: (r) => ["add", "Pack bags", "--under", r["Plan the trip"].ref], write: async (t, f) => t.createWithId("Pack bags", { kind: "subtask", parent: key(await f("Plan the trip")), before: null }) },
		{ name: "rename, a link kept as typed", argv: (r) => ["rename", r["Read the notes"].ref, "Read [[Course notes|the notes]] twice"], write: async (t, f) => t.rename(key(await f("Read the notes")), "Read [[Course notes|the notes]] twice"), changed: ["title"] },
		{ name: "first-step", argv: (r) => ["first-step", r["Buy a gift"].ref, "Ask", "what", "she", "wants"], write: async (t, f) => t.firstStep(key(await f("Buy a gift")), "Ask what she wants"), changed: ["subtasks", "collapsed", "nextStep"] },
		{ name: "subtasks on a folded task stay folded", argv: (r) => ["subtasks", r["Plan the trip"].ref, "Buy tickets", "Rent a car"], write: async (t, f) => t.addSubtasks(key(await f("Plan the trip")), ["Buy tickets", "Rent a car"]), changed: ["subtasks"] },
		{ name: "unfold", argv: (r) => ["unfold", r["Plan the trip"].ref], write: async (t, f) => t.setCollapsed(key(await f("Plan the trip")), false), changed: ["subtasks", "collapsed", "nextStep"] },
		{ name: "move to Backlog", argv: (r) => ["move", r["Buy a gift"].ref, "backlog"], write: async (t, f) => t.sendTo([key(await f("Buy a gift"))], { kind: "backlog" }), changed: ["place"] },
		{ name: "move to a day", argv: (r) => ["move", r["Sort photos"].ref, "2026-11-25"], write: async (t, f) => t.postponeAll([key(await f("Sort photos"))], "2026-11-25"), changed: ["place", "date"] },
		{ name: "move to today", argv: (r) => ["move", r["Learn the guitar"].ref, "today"], write: async (t, f) => t.postponeAll([key(await f("Learn the guitar"))], T) },
		{ name: "move into a section", argv: (r) => ["move", r["Buy a gift"].ref, "soon", "--section", "errands"], write: async (t, f) => t.moveToGroup(key(await f("Buy a gift")), "soon", "Errands", null), changed: ["section"] },
		{ name: "time on the task's day", argv: (r) => ["time", r["Call the plumber"].ref, "09:30"], write: async (t, f) => t.setSlot(key(await f("Call the plumber")), { date: T, start: 9 * 60 + 30, end: null }), changed: ["time"] },
		{ name: "time after midnight: the night of the day, on the next date", argv: (r) => ["time", r["Call the plumber"].ref, "00:30"], write: async (t, f) => t.setSlot(key(await f("Call the plumber")), { date: "2026-11-19", start: 30, end: null }), changed: ["time"] },
		{ name: "time over midnight", argv: (r) => ["time", r["Call the plumber"].ref, "23:30-00:30"], write: async (t, f) => t.setSlot(key(await f("Call the plumber")), { date: T, start: 23 * 60 + 30, end: 24 * 60 + 30 }), changed: ["time"] },
		{ name: "undate", argv: (r) => ["undate", r["Dentist"].ref], write: async (t, f) => t.removeDue([key(await f("Dentist"))]) },
		{ name: "status in progress", argv: (r) => ["status", r["Sort photos"].ref, "in-progress"], write: async (t, f) => t.setStatus(key(await f("Sort photos")), "inProgress"), changed: ["status"] },
		{ name: "status done on a repeat writes its next copy", argv: (r) => ["status", r["Water plants"].ref, "done"], write: async (t, f) => t.setStatus(key(await f("Water plants")), "done") },
		{ name: "status wont-do", argv: (r) => ["status", r["Learn the guitar"].ref, "wont-do"], write: async (t, f) => t.setStatus(key(await f("Learn the guitar")), "cancelled") },
		{ name: "section into one", argv: (r) => ["section", r["Sort photos"].ref, "Ideas"], write: async (t, f) => t.toSection([key(await f("Sort photos"))], "Ideas"), changed: ["section"] },
		{ name: "section new", argv: (r) => ["section", r["Sort photos"].ref, "Later", "--new"], write: async (t, f) => t.toSection([key(await f("Sort photos"))], "Later") },
		{ name: "section none", argv: (r) => ["section", r["Return the book"].ref, "none"], write: async (t, f) => t.toSection([key(await f("Return the book"))], null) },
		{ name: "label on", argv: (r) => ["label", r["Sort photos"].ref, "Not", "now"], write: async (t, f) => t.toggleLabel([key(await f("Sort photos"))], "Not_now"), changed: ["labels"] },
		{ name: "label off", argv: (r) => ["label", r["Call the plumber"].ref, "Focus", "--off"], write: async (t, f) => t.toggleLabel([key(await f("Call the plumber"))], "Focus") },
		{ name: "assign a project", argv: (r) => ["assign", r["Sort photos"].ref, "Дом"], write: async (t, f) => t.toggleProject([key(await f("Sort photos"))], "Дом"), changed: ["projects"] },
		{ name: "assign off", argv: (r) => ["assign", r["Call the plumber"].ref, "Дом", "--off"], write: async (t, f) => t.toggleProject([key(await f("Call the plumber"))], "Дом") },
		{ name: "assign new", argv: (r) => ["assign", r["Sort photos"].ref, "Фото", "--new"], write: async (t, f) => t.newProject("Фото", [key(await f("Sort photos"))]) },
		{ name: "assign none", argv: (r) => ["assign", r["Call the plumber"].ref, "none"], write: async (t, f) => t.setProject([key(await f("Call the plumber"))], null) },
		{ name: "describe with the hash read", argv: (r) => ["describe", r["Write the essay"].ref, "- New plan", "--desc", r["Write the essay"].descHash!], write: async (t, f) => t.editDescription(key(await f("Write the essay")), { kind: "own", markdown: "- New plan" }), changed: ["description"] },
		{ name: "note without a hash", argv: (r) => ["note", r["Write the essay"].ref, "Ask", "for", "sources"], write: async (t, f) => t.editDescription(key(await f("Write the essay")), { kind: "point", text: "Ask for sources" }) },
		{ name: "context", argv: (r) => ["context", r["Sort photos"].ref, "the old phone too"], write: async (t, f) => t.editDescription(key(await f("Sort photos")), { kind: "context", text: "the old phone too" }) },
		{ name: "trace", argv: (r) => ["trace", r["Write the essay"].ref, "--dialog", "claude://two", "--result", "Essay - research", "--stopped", "the outline", "--desc", r["Write the essay"].descHash!], write: async (t, f) => t.editDescription(key(await f("Write the essay")), { kind: "trace", dialog: "claude://two", result: "Essay - research", stopped: "the outline" }) },
	];

	for (const c of cases) {
		it(c.name, async () => {
			const { program, core, answer, code } = await both(WRITE_TASKS, c.argv, c.write);
			expect({ code, error: answer.error }).toEqual({ code: 0, error: undefined });
			expect(program).toBe(core);
			expect(program).not.toBe(WRITE_TASKS);
			expect(answer.pack).toMatch(/^p\d{8}-\d{6}-[0-9a-f]{4}$/);
			const step = answer.items[0].steps[0];
			if (c.changed) expect(step.changed).toEqual(c.changed);
			expect(step.after).not.toBeNull();
		});
	}
});

describe("Soon split", () => {
	const SPLIT = JSON.stringify({ ...JSON.parse(SETTINGS), soonSplit: true });

	it("soon is its near part", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS, settings: SPLIT });
		const { answer } = await run(vault, ["add", "Soon thing", "--to", "soon"]);
		expect(answer.items[0].steps[0].after).toMatchObject({ place: "soon", part: "This week" });
		const far = await run(vault, ["add", "Far thing", "--to", "soon-far"]);
		expect(far.answer.items[0].steps[0].after).toMatchObject({ place: "soon", part: "This month" });
	});

	/** A task under a section of This month: «Fix the shelf» moved to today, «Glue the vase» dated, its day come (the day's tidy). */
	const SECTIONED = ["## Inbox", "", "## Now", "", "- [ ] Call the plumber", "#### Errands", "- [ ] Post a letter", "", "## Soon", "", "### This month", "", "- [ ] Paint the door", "#### Unsorted", "- [ ] Fix the shelf", "- [ ] Glue the vase 📅 2026-11-16", "", "### This week", "", "- [ ] Buy milk", "", "## Backlog", "", "## Done", ""].join("\n");

	it("a task of a section moved to today is the menu's move: the end of Now's tasks outside any section; only the day's tidy carries a section's name into Now", async () => {
		const vault = makeVault({ tasks: SECTIONED, settings: SPLIT });
		const shelf = (await refs(vault))["Fix the shelf"].ref;
		await run(vault, ["move", shelf, "today"]);
		const { core, file } = memoryCore(SECTIONED, { now: () => NOW }, settingsFrom(JSON.parse(SPLIT)));
		await core.tasks.normalize();
		const item = (await core.tasks.openTasks()).map((t) => t.item).find((i) => i.title === "Fix the shelf")!;
		await core.tasks.postponeAll([item.key], T);
		expect(tasksOf(vault)).toBe(file.text);
		const now = tasksOf(vault).split("## Soon")[0];
		expect(now).toContain(`- [ ] Call the plumber\n- [ ] Fix the shelf 📅 ${T}\n#### Errands`);
		expect(now).toContain(`#### Unsorted\n- [ ] Glue the vase 📅 ${T}`);
	});
});

describe("refusals", () => {
	it("a subtask is not moved; a folder project, an unknown one, a past day, a blank text, an unknown label or section", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const before = tasksOf(vault);
		const trip = (await run(vault, ["task", r["Plan the trip"].ref])).answer.task;
		const code = async (argv: string[]) => (await run(vault, argv)).answer.error;
		expect(await code(["move", trip.subtasks[0].ref, "backlog"])).toMatchObject({ code: "notAllowed" });
		expect(await code(["section", trip.subtasks[0].ref, "none"])).toMatchObject({ code: "notAllowed" });
		expect(await code(["section", (await run(vault, ["search", "Old thing"])).answer.groups[0].tasks[0].ref, "none"])).toMatchObject({ code: "notAllowed" });
		expect(await code(["assign", r["Sort photos"].ref, "Архив"])).toMatchObject({ code: "notAllowed" });
		expect(await code(["assign", r["Sort photos"].ref, "Домм"])).toMatchObject({ code: "unknownProject", candidates: expect.arrayContaining(["Дом"]) });
		expect(await code(["move", r["Sort photos"].ref, "2026-11-01"])).toMatchObject({ code: "badArgument" });
		expect(await code(["add", "  "])).toMatchObject({ code: "blank" });
		expect(await code(["label", r["Sort photos"].ref, "Urgent"])).toMatchObject({ code: "unknownLabel", candidates: ["Focus", "Not now"] });
		expect(await code(["add", "x", "--section", "Nope"])).toMatchObject({ code: "unknownSection", candidates: ["Ideas"] });
		expect(await code(["describe", r["Write the essay"].ref, "- x"])).toMatchObject({ code: "badArgument" });
		expect(await code(["describe", r["Write the essay"].ref, "- x", "--desc", "00000000"])).toMatchObject({ code: "staleTask" });
		expect(await code(["note", (await run(vault, ["search", "Old thing"])).answer.groups[0].tasks[0].ref, "x"])).toMatchObject({ code: "notAllowed" });
		expect(await code(["fold", r["Sort photos"].ref])).toMatchObject({ code: "notAllowed" });
		expect(await code(["undate", r["Sort photos"].ref])).toMatchObject({ code: "notAllowed" });
		expect(tasksOf(vault)).toBe(before);
	});

	it("a label already on writes nothing: changed [] with a note, no pack", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer } = await run(vault, ["label", r["Call the plumber"].ref, "Focus"]);
		expect(answer.items[0].steps[0]).toMatchObject({ changed: [], note: expect.any(String) });
		expect(answer).not.toHaveProperty("pack");
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("typed text never becomes structure: a field's marker in a title or a step is refused, naming the option; a checkbox in a note too", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const refused = async (argv: string[], option: string) => {
			const { answer, code } = await run(vault, argv);
			expect({ code, error: answer.error?.code }).toEqual({ code: 1, error: "badArgument" });
			expect(answer.error.message).toContain(option);
		};
		await refused(["add", "Fix the sink 🗂️ Дом"], "--project");
		await refused(["add", "Fix the sink #label/Focus"], "--label");
		await refused(["add", "Fix the sink 📅 2026-12-10"], "--to");
		await refused(["add", "Fix the sink ⏰ 2026-11-18 10:00"], "--time");
		await refused(["add", "Water 🔁 every day"], "repeat");
		await refused(["rename", r["Sort photos"].ref, "Sort photos 📁"], "fold");
		await refused(["rename", r["Sort photos"].ref, "[x] Sort photos"], "status");
		await refused(["first-step", r["Buy a gift"].ref, "Ask 📅 2026-11-20"], "--to");
		await refused(["subtasks", r["Plan the trip"].ref, "Buy tickets", "Rent a car 🗂️ Учёба"], "--project");
		await refused(["add", "Call mom", "--note", "- [ ] ask about the weekend"], "subtasks");
		await refused(["note", r["Write the essay"].ref, "[ ] check sources"], "subtasks");
		await refused(["describe", r["Write the essay"].ref, "- plan\n\t- [ ] step", "--desc", r["Write the essay"].descHash!], "subtasks");
		const pack = await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ item: 1, do: "add", as: "n", text: "New thing" }, { item: 1, do: "first-step", task: "@n", text: "Step #label/Focus" }] }) });
		expect(pack.answer.error).toMatchObject({ code: "badArgument", item: 1, step: 1 });
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
		const plain = await run(vault, ["add", "Read [[Course notes]] and https://example.com/a#b #reading", "--note", "- see [the docs](https://example.com) 📅 later"]);
		expect(plain.code).toBe(0);
	});

	it("section --new reuses a section of that name in another case: no second section", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer, code } = await run(vault, ["section", r["Buy a gift"].ref, "ERRANDS", "--new"]);
		expect(code).toBe(0);
		expect(answer.items[0].steps[0].after).toMatchObject({ section: "Errands" });
		expect(tasksOf(vault).match(/^#### /gim)).toHaveLength(2);
		expect(tasksOf(vault)).toContain("#### Errands\n- [ ] Return the book\n- [ ] Buy a gift\n");
	});

	it("a write that only moves the task's line says so: changed [] with the moved note, a pack", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer } = await run(vault, ["move", r["Call the plumber"].ref, "today"]);
		expect(answer.items[0].steps[0]).toMatchObject({ changed: [], note: "only the task's line moved: its place and its fields are the same, its order in the list may differ" });
		expect(answer).toHaveProperty("pack");
		expect(tasksOf(vault)).not.toBe(WRITE_TASKS);
	});

	it("a timed task is not moved to a list: refused, clear its time first; nothing written, no pack", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		await run(vault, ["add", "Timed today", "--time", "18:00-19:00"]);
		const timed = (await run(vault, ["search", "Timed today"])).answer.groups[0].tasks[0];
		const was = tasksOf(vault);
		const journal = readFileSync(join(vault, "Jarvis", "journal.json"), "utf8");
		for (const argv of [["soon"], ["inbox"], ["backlog"], ["soon", "--section", "Errands"]]) {
			const { answer, code } = await run(vault, ["move", timed.ref, ...argv]);
			expect(code).toBe(1);
			expect(answer.error).toMatchObject({ code: "notAllowed", message: expect.stringContaining(`time <ref> none`) });
		}
		expect(tasksOf(vault)).toBe(was);
		expect(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8")).toBe(journal);
		const day = await run(vault, ["move", timed.ref, "tomorrow"]);
		expect(day.code).toBe(0);
	});

	it("time none on a task on no time writes nothing: changed [] with a note, no pack", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer } = await run(vault, ["time", r["Sort photos"].ref, "none"]);
		expect(answer.items[0].steps[0]).toMatchObject({ changed: [], note: expect.any(String) });
		expect(answer).not.toHaveProperty("pack");
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("status on a folded task writes the task; on its nextStep's ref, the step", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		await run(vault, ["status", r["Plan the trip"].nextStep!.ref, "done"]);
		expect(tasksOf(vault)).toContain("- [ ] Plan the trip 📁\n\t- [x] Pick dates ✅ 2026-11-18\n");
		const again = await refs(vault);
		await run(vault, ["status", again["Plan the trip"].ref, "in-progress"]);
		expect(tasksOf(vault)).toContain("- [/] Plan the trip 📁\n");
	});

	it("--dry-run answers what the write would and leaves the file", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const dry = await run(vault, ["rename", r["Sort photos"].ref, "Sort old photos", "--dry-run"]);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
		const real = await run(vault, ["rename", r["Sort photos"].ref, "Sort old photos"]);
		const { pack, dryRun, ...rest } = real.answer;
		expect(dry.answer).toEqual({ ...rest, dryRun: true });
		expect(pack).toBeDefined();
		expect(dryRun).toBe(false);
	});
});
