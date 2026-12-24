import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type DropTo, originOf, type TaskItem, type TaskService } from "../../core/application/contracts";
import { settingsFrom } from "../../core/settings";
import { memoryCore } from "../../obsidian/memoryCore";
import { makeVault, NOW, run, SETTINGS, T, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/**
 * `nest` and `lift` (Jarvis spec, «Bringing tasks together»): the screen's drag into a card and out of one, through the
 * core's own check (`takes`) and write (`drop`); the file the program writes equals the one the core's drop writes.
 */

type Wired = { readonly ref: string; readonly title: string; readonly subtasks?: readonly Wired[]; readonly meta?: Record<string, unknown> };

async function refs(vault: string): Promise<Record<string, Wired>> {
	const all = (await run(vault, ["all"])).answer.tasks as Wired[];
	const flat = (tasks: readonly Wired[]): Wired[] => tasks.flatMap((t) => [t, ...flat(t.subtasks ?? [])]);
	const full: Wired[] = [];
	for (const task of all) full.push((await run(vault, ["task", task.ref])).answer.task);
	return Object.fromEntries(flat(full).map((t) => [t.title, t]));
}

/** The screen's drop by the core over the same text at the same clock: the text it leaves. */
async function dropped(text: string, title: string, to: (find: (title: string) => Promise<TaskItem>, tasks: TaskService) => Promise<DropTo>, day = T): Promise<string> {
	const { core, file } = memoryCore(text, { now: () => NOW }, settingsFrom(JSON.parse(SETTINGS)));
	await core.tasks.normalize();
	const find = async (name: string): Promise<TaskItem> => {
		const flat = (items: readonly TaskItem[]): TaskItem[] => items.flatMap((i) => [i, ...flat(i.allSubtasks)]);
		const found = flat((await core.tasks.openTasks()).map((t) => t.item)).find((i) => i.title === name);
		if (!found) throw new Error(`no ${name}`);
		return found;
	};
	const item = await find(title);
	const target = await to(find, core.tasks);
	expect(await core.tasks.takes([originOf(item)!], target)).toBe(true);
	await core.tasks.drop([{ key: item.key, from: originOf(item)! }], target, day);
	return file.text!;
}

describe("nest", () => {
	it("puts a task under another as the screen's drop does: its projects go, the folded parent opens, the answer says both", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer, code } = await run(vault, ["nest", r["Call the plumber"].ref, r["Plan the trip"].ref]);
		expect(code).toBe(0);
		expect(tasksOf(vault)).toBe(await dropped(WRITE_TASKS, "Call the plumber", async (f) => ({ kind: "nest", parent: (await f("Plan the trip")).key, before: null })));
		const step = answer.items[0].steps[0];
		expect(step.effects).toEqual({ projectsRemoved: ["Дом"], parentUnfolded: true });
		expect(step.parent.subtasks.map((s: Wired) => s.title)).toEqual(["Pick dates", "Book hotel", "Call the plumber"]);
		expect(step.parent.collapsed).toBeFalsy();
		expect(step.after.labels).toEqual(["Focus"]);
		expect(tasksOf(vault)).toContain("\t- [ ] Call the plumber #label/Focus\n");
	});

	it("puts it right before a step, and reorders the parent's own steps", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		let r = await refs(vault);
		await run(vault, ["nest", r["Sort photos"].ref, r["Plan the trip"].ref, "--before", r["Book hotel"].ref]);
		expect(tasksOf(vault)).toBe(await dropped(WRITE_TASKS, "Sort photos", async (f) => ({ kind: "nest", parent: (await f("Plan the trip")).key, before: (await f("Book hotel")).key })));
		r = await refs(vault);
		const { answer } = await run(vault, ["nest", r["Book hotel"].ref, r["Plan the trip"].ref, "--before", r["Pick dates"].ref]);
		expect(answer.items[0].steps[0].parent.subtasks.map((s: Wired) => s.title)).toEqual(["Book hotel", "Pick dates", "Sort photos"]);
		expect(answer.items[0].steps[0].effects).toBeUndefined();
	});

	const SAME_LIST = "## Inbox\n\n- [ ] Whole 📁\n\t- [ ] First\n- [ ] Loose\n\n## Now\n\n## Soon\n\n## Backlog\n\n## Done\n";

	it("into a task of its own list says what changed, with the parent opened, and keeps its metadata", async () => {
		const vault = makeVault({ tasks: SAME_LIST });
		let r = await refs(vault);
		await run(vault, ["meta", "set", r["Loose"].ref, "--minutes", "30"]);
		const nested = (await run(vault, ["nest", r["Loose"].ref, r["Whole"].ref])).answer.items[0].steps[0];
		expect(nested.changed).toEqual(["parent"]);
		expect(nested.note).toBeUndefined();
		expect(nested.effects).toEqual({ parentUnfolded: true });
		expect(JSON.parse(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8")).tasks["Loose"]).toMatchObject({ minutes: 30, nested: true });

		r = await refs(vault);
		const reordered = (await run(vault, ["nest", r["Loose"].ref, r["Whole"].ref, "--before", r["First"].ref])).answer.items[0].steps[0];
		expect(reordered).toMatchObject({ changed: [], note: "the step stands elsewhere among its task's steps" });

		r = await refs(vault);
		const lifted = (await run(vault, ["lift", r["Loose"].ref, "inbox"])).answer.items[0].steps[0];
		expect(lifted.changed).toEqual(["parent"]);
	});

	it("refuses where the screen refuses, and a task on a time naming time none first", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const before = tasksOf(vault);
		const dated = await run(vault, ["nest", r["Dentist"].ref, r["Sort photos"].ref]);
		expect(dated.answer.error).toMatchObject({ code: "notAllowed" });
		expect((await run(vault, ["nest", r["Plan the trip"].ref, r["Pick dates"].ref])).answer.error.code).toBe("notAllowed");
		expect((await run(vault, ["nest", r["Plan the trip"].ref, r["Plan the trip"].ref])).answer.error.code).toBe("notAllowed");
		expect((await run(vault, ["nest", r["Sort photos"].ref, r["Plan the trip"].ref, "--before", r["Buy a gift"].ref])).answer.error.code).toBe("badArgument");
		expect(tasksOf(vault)).toBe(before);
		await run(vault, ["time", r["Buy a gift"].ref, "18:00"]);
		const timed = (await run(vault, ["all"])).answer.tasks.find((t: Wired) => t.title === "Buy a gift");
		const refused = await run(vault, ["nest", timed.ref, r["Plan the trip"].ref]);
		expect(refused.answer.error.code).toBe("notAllowed");
		expect(refused.answer.error.message).toContain("time <ref> none");
	});

	it("in a pack: a result task made with its project, tasks nested under it by @alias, folded after", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const pack = { steps: [
			{ do: "add", text: "Trip ready", to: "soon", project: ["Дом"], as: "trip" },
			{ do: "nest", task: r["Buy a gift"].ref, under: "@trip" },
			{ do: "nest", task: r["Return the book"].ref, under: "@trip" },
			{ do: "fold", task: "@trip" },
		] };
		const { answer, code } = await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify(pack) });
		expect(code).toBe(0);
		const trip = (await run(vault, ["all"])).answer.tasks.find((t: Wired) => t.title === "Trip ready");
		expect(trip).toMatchObject({ projects: ["Дом"], collapsed: true, nextStep: { title: "Buy a gift" } });
		const undone = await run(vault, ["undo", answer.pack]);
		expect(undone.code).toBe(0);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("rejects pack fields that do not go with nest", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const bad = await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ do: "nest", task: r["Sort photos"].ref }] }) });
		expect(bad.answer.error.code).toBe("badArgument");
		const stray = await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ do: "rename", task: r["Sort photos"].ref, text: "x", before: r["Buy a gift"].ref }] }) });
		expect(stray.answer.error.code).toBe("badArgument");
	});
});

describe("lift", () => {
	it("takes a step out to a day, to a list's section, as the screen's drag out of a card; it takes its task's projects", async () => {
		const withProject = WRITE_TASKS.replace("- [ ] Plan the trip 📁", "- [ ] Plan the trip 🗂️ Дом 📁");
		const vault = makeVault({ tasks: withProject });
		const r = await refs(vault);
		const { answer, code } = await run(vault, ["lift", r["Pick dates"].ref, "today"]);
		expect(code).toBe(0);
		expect(tasksOf(vault)).toBe(await dropped(withProject, "Pick dates", async (_f, t) => (await t.screen(T)).titleDrops.day));
		expect(answer.items[0].steps[0].after).toMatchObject({ title: "Pick dates", place: "today", projects: ["Дом"] });

		const other = makeVault({ tasks: withProject });
		const o = await refs(other);
		await run(other, ["lift", o["Book hotel"].ref, "soon", "--section", "errands"]);
		expect(tasksOf(other)).toBe(await dropped(withProject, "Book hotel", async () => ({ kind: "group", list: "soon", date: null, group: "Errands", before: null })));
	});

	it("refuses a task, and a list the screen refuses for that step", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		expect((await run(vault, ["lift", r["Sort photos"].ref, "today"])).answer.error.code).toBe("notAllowed");
		const inbox = await run(vault, ["lift", r["Pick dates"].ref, "inbox"]);
		expect(inbox.answer.error.code).toBe("notAllowed");
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});
});

describe("time of a closed step", () => {
	it("is refused: the step stays under its task (#205)", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS.replace("- [ ] Pick dates", "- [x] Pick dates") });
		const r = await refs(vault);
		const before = tasksOf(vault);
		expect((await run(vault, ["time", r["Pick dates"].ref, "18:00"])).answer.error.code).toBe("notAllowed");
		expect(tasksOf(vault)).toBe(before);
	});
});

describe("metadata through nest and lift", () => {
	it("keeps the nested task's entry through meta sync, and joins it again once lifted or undone", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		let r = await refs(vault);
		await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "30", "--by", "max"]);
		const meta = () => JSON.parse(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8"));
		const seen = meta().tasks["Buy a gift"].seen;
		const nest = await run(vault, ["nest", r["Buy a gift"].ref, r["Plan the trip"].ref]);
		expect(meta().tasks["Buy a gift"]).toMatchObject({ minutes: 30, nested: true });
		await run(vault, ["meta", "sync"]);
		expect(meta().tasks["Buy a gift"]).toMatchObject({ minutes: 30, nested: true, seen });
		await run(vault, ["undo", nest.answer.pack]);
		const back = (await run(vault, ["all"])).answer.tasks.find((t: Wired) => t.title === "Buy a gift");
		expect(back.meta).toMatchObject({ minutes: 30, byMax: ["minutes"], seen });
		await run(vault, ["meta", "sync"]);
		expect(meta().tasks["Buy a gift"].nested).toBeUndefined();

		r = await refs(vault);
		await run(vault, ["nest", r["Buy a gift"].ref, r["Plan the trip"].ref]);
		r = await refs(vault);
		await run(vault, ["lift", r["Buy a gift"].ref, "soon"]);
		const lifted = (await run(vault, ["all"])).answer.tasks.find((t: Wired) => t.title === "Buy a gift");
		expect(lifted.meta).toMatchObject({ minutes: 30, seen });
	});

	it("a step whose task closed loses the entry at the next sync, as entries never revive", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		let r = await refs(vault);
		await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "30"]);
		await run(vault, ["nest", r["Buy a gift"].ref, r["Plan the trip"].ref]);
		r = await refs(vault);
		await run(vault, ["status", r["Buy a gift"].ref, "done"]);
		await run(vault, ["meta", "sync"]);
		const meta = JSON.parse(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8"));
		expect(meta.tasks["Buy a gift"]).toBeUndefined();
	});
});
