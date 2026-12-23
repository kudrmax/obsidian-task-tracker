import { describe, expect, it } from "vitest";
import { type RepeatRule, repeatDraft, type TaskItem, type TaskService } from "../../core/application/contracts";
import { settingsFrom } from "../../core/settings";
import { memoryCore } from "../../obsidian/memoryCore";
import { makeVault, NOW, run, SETTINGS, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/**
 * `repeat <ref> <rule|none>` and the pack step `{ do: "repeat", task, rule }`: the task menu's Repeat page, through the
 * very write it makes (`TaskService.setRepeat`, the rule without its anchor, which the core sets at the task's day).
 */

type Wired = { readonly ref: string; readonly title: string; readonly repeat?: string; readonly subtasks?: readonly Wired[] };

async function refs(vault: string): Promise<Record<string, Wired>> {
	const all = (await run(vault, ["all"])).answer.tasks as Wired[];
	return Object.fromEntries(all.map((t) => [t.title, t]));
}

const rule = (over: Partial<RepeatRule>): RepeatRule => ({ kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null, ...over });

/** The core's own write over the same text at the same clock: the text it leaves. */
async function byCore(write: (tasks: TaskService, find: (title: string) => Promise<TaskItem>) => Promise<unknown>): Promise<string> {
	const { core, file } = memoryCore(WRITE_TASKS, { now: () => NOW }, settingsFrom(JSON.parse(SETTINGS)));
	await core.tasks.normalize();
	const find = async (title: string): Promise<TaskItem> => {
		const flat = (items: readonly TaskItem[]): TaskItem[] => items.flatMap((i) => [i, ...flat(i.allSubtasks)]);
		const found = flat([...(await core.tasks.openTasks()).map((t) => t.item), ...(await core.tasks.doneView())]).find((i) => i.title === title);
		if (!found) throw new Error(`no ${title}`);
		return found;
	};
	await write(core.tasks, find);
	return file.text!;
}

describe("repeat: the Repeat page's write, byte for byte", () => {
	const cases: { name: string; argv: (r: Record<string, Wired>) => string[]; write: (t: TaskService, f: (title: string) => Promise<TaskItem>) => Promise<unknown>; repeat: string | undefined }[] = [
		{
			name: "every week on an undated task: the page's new rule, on the day's weekday; the core dates it",
			argv: (r) => ["repeat", r["Sort photos"].ref, "every", "week"],
			write: async (t, f) => {
				const item = await f("Sort photos");
				return t.setRepeat(item.key, repeatDraft(item.repeatDay, null).rule);
			},
			repeat: "Every week on Wed",
		},
		{ name: "every 2 weeks on Mon, Fri on a dated task: anchored at its day", argv: (r) => ["repeat", r["Dentist"].ref, "every 2 weeks on Mon, Fri"], write: async (t, f) => t.setRepeat((await f("Dentist")).key, rule({ every: 2, unit: "week", days: [0, 4] })), repeat: "Every 2 weeks on Mon, Fri" },
		{ name: "a repeat changed", argv: (r) => ["repeat", r["Water plants"].ref, "every 3 days when done"], write: async (t, f) => t.setRepeat((await f("Water plants")).key, rule({ kind: "afterDone", every: 3 })), repeat: "Every 3 days after done" },
		{ name: "a repeat taken off", argv: (r) => ["repeat", r["Water plants"].ref, "none"], write: async (t, f) => t.setRepeat((await f("Water plants")).key, null), repeat: undefined },
		{ name: "the words the program answers in: On the 5th", argv: (r) => ["repeat", r["Learn the guitar"].ref, "On", "the", "5th"], write: async (t, f) => t.setRepeat((await f("Learn the guitar")).key, rule({ unit: "month", dayOfMonth: 5 })), repeat: "On the 5th" },
	];

	for (const c of cases) {
		it(c.name, async () => {
			const vault = makeVault({ tasks: WRITE_TASKS });
			const { answer, code } = await run(vault, c.argv(await refs(vault)));
			expect({ code, error: answer.error }).toEqual({ code: 0, error: undefined });
			expect(tasksOf(vault)).toBe(await byCore(c.write));
			expect(answer.pack).toMatch(/^p\d{8}-\d{6}-[0-9a-f]{4}$/);
			const step = answer.items[0].steps[0];
			expect(step.do).toBe("repeat");
			expect(step.changed).toContain("repeat");
			expect(step.after.repeat).toBe(c.repeat);
		});
	}

	it("on a step it sets the whole task's repeat, as the page does", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const trip = (await run(vault, ["task", (await refs(vault))["Plan the trip"].ref])).answer.task;
		const { answer, code } = await run(vault, ["repeat", trip.subtasks[0].ref, "every day"]);
		expect(code).toBe(0);
		expect(answer.error).toBeUndefined();
		expect(tasksOf(vault)).toBe(await byCore(async (t, f) => t.setRepeat((await f("Plan the trip")).key, rule({}))));
		const whole = (await run(vault, ["task", (await refs(vault))["Plan the trip"].ref])).answer.task;
		expect(whole).toMatchObject({ title: "Plan the trip", repeat: "Every day" });
		expect(whole.subtasks[0]).not.toHaveProperty("repeat");
	});
});

describe("repeat in a pack: dry run, undo, journal", () => {
	it("rule null takes it off, a rule sets it; dry run writes nothing and answers as the real run; undo puts the file back", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const pack = JSON.stringify({ steps: [{ item: 1, do: "repeat", task: r["Water plants"].ref, rule: null }, { item: 2, do: "repeat", task: r["Buy a gift"].ref, rule: "every month on the 1st" }] });
		const dry = await run(vault, ["apply", "-", "--dry-run"], NOW, { stdin: pack });
		expect(dry.code).toBe(0);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
		const real = await run(vault, ["apply", "-"], NOW, { stdin: pack });
		const { pack: id, dryRun, ...rest } = real.answer;
		expect(dry.answer).toEqual({ ...rest, dryRun: true });
		expect(dryRun).toBe(false);
		expect(real.answer.items.map((i: { steps: { after: Wired }[] }) => i.steps[0].after.repeat)).toEqual([undefined, "On the 1st"]);
		expect(tasksOf(vault)).not.toBe(WRITE_TASKS);
		const journal = await run(vault, ["journal"]);
		expect(journal.answer.packs[0]).toMatchObject({ id, items: [{ item: 1, steps: [{ do: "repeat", title: "Water plants", changed: expect.arrayContaining(["repeat"]) }] }, { item: 2, steps: [{ do: "repeat", title: "Buy a gift" }] }] });
		const undone = await run(vault, ["undo", id]);
		expect(undone.code).toBe(0);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("the same rule again writes nothing: changed [] with a note, no pack; none on a task without a repeat too", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		for (const words of [["every 3 days"], ["Every", "3", "days"]]) {
			const { answer } = await run(vault, ["repeat", r["Water plants"].ref, ...words]);
			expect(answer.items[0].steps[0]).toMatchObject({ changed: [], note: expect.stringContaining("already") });
			expect(answer).not.toHaveProperty("pack");
		}
		const off = await run(vault, ["repeat", r["Sort photos"].ref, "none"]);
		expect(off.answer.items[0].steps[0]).toMatchObject({ changed: [], note: expect.stringContaining("already") });
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});
});

describe("repeat refused", () => {
	it("a rule the product does not take: badArgument listing the forms; nothing written", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		for (const words of [["every", "blue", "moon"], ["every week on Funday"], ["every 3 days from 2026-11-01"], ["every day on Mon"]]) {
			const { answer, code } = await run(vault, ["repeat", r["Sort photos"].ref, ...words]);
			expect(code).toBe(1);
			expect(answer.error).toMatchObject({ code: "badArgument", message: expect.stringContaining("every 2 weeks on Mon, Fri") });
			expect(answer.error.message).toContain("when done");
		}
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("a closed task repeats no more: notAllowed; a pack step without rule, or a rule not a text: badArgument", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const old = (await run(vault, ["search", "Old thing"])).answer.groups[0].tasks[0].ref;
		expect((await run(vault, ["repeat", old, "every day"])).answer.error).toMatchObject({ code: "notAllowed" });
		const ref = (await refs(vault))["Sort photos"].ref;
		expect((await run(vault, ["repeat", ref])).answer.error).toMatchObject({ code: "badArgument" });
		expect((await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ do: "repeat", task: ref }] }) })).answer.error).toMatchObject({ code: "badArgument", step: 0 });
		expect((await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ do: "repeat", task: ref, rule: 3 }] }) })).answer.error).toMatchObject({ code: "badArgument" });
		expect((await run(vault, ["apply", "-"], NOW, { stdin: JSON.stringify({ steps: [{ do: "rename", task: ref, text: "x", rule: "every day" }] }) })).answer.error).toMatchObject({ code: "badArgument" });
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});
});
