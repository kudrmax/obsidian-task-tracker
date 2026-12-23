import { describe, expect, it } from "vitest";
import type { TaskItem, TaskService } from "../../core/application/contracts";
import { memoryCore } from "../../obsidian/memoryCore";

const T = "2026-12-23";
const clock = { now: () => new Date(2026, 11, 23, 12, 0) };
const FILE = `## Inbox\n\n- [ ] Idea\n\n## Projects\n\n- House\n\n## Now\n\n- [ ] Plain 📅 ${T}\n- [ ] Muse 🤔 7 📅 ${T}\n\n## Soon\n\n## Done\n`;

/** What the eye sees: an emoji's variation selector draws nothing. */
const seen = (text: string) => text.replace(/\uFE0F/gu, "");
const TYPED = ["Оценка 🤔 3", "🤔 3", "A 🤔 3 🤔 7", "A 🤔", "A 🤔 0", "Думать 🤔 3 раза", "A 🤔 3 #дом", "🤔 3 раза, потом 🤔 5"];

type Find = (title: string) => Promise<TaskItem>;
const WAYS: Readonly<Record<string, (tasks: TaskService, find: Find, text: string) => Promise<unknown>>> = {
	"a new task in Inbox": (t, _, text) => t.createInPlace(text, { kind: "list", list: "inbox", group: null, before: null }),
	"a new task of today": (t, _, text) => t.createInPlace(text, { kind: "day", date: T, group: null, before: null }),
	"a new task of a later day": (t, _, text) => t.createInPlace(text, { kind: "day", date: "2026-12-30", group: null, before: null }),
	"a new task on a time": (t, _, text) => t.createInPlace(text, { kind: "slot", slot: { date: T, start: 600, end: null } }),
	"a new task of a project": (t, _, text) => t.createWithId(text, { kind: "day", date: T, group: null, before: null }, null, [], ["House"], null, null),
	"a new subtask": async (t, find, text) => t.createInPlace(text, { kind: "subtask", parent: (await find("Plain")).key, before: null }),
	"a first step": async (t, find, text) => t.firstStep((await find("Plain")).key, text),
	"a rename in Inbox": async (t, find, text) => t.rename((await find("Idea")).key, text),
	"a rename of today's task": async (t, find, text) => t.rename((await find("Plain")).key, text),
};

const setup = () => {
	const { core, file } = memoryCore(FILE, clock);
	const all = async (): Promise<TaskItem[]> => (await core.tasks.openTasks()).flatMap(({ item }) => [item, ...item.allSubtasks]);
	const find: Find = async (title) => (await all()).find((item) => item.title === title)!;
	return { tasks: core.tasks, file, all, find };
};

describe("🤔 N typed as text", () => {
	it.each(Object.entries(WAYS).flatMap(([way, write]) => TYPED.map((text) => ({ way, write, text }))))("$way: «$text» stays the title as typed, and puts nothing off", async ({ write, text }) => {
		const { tasks, file, all, find } = setup();
		await write(tasks, find, text);
		await tasks.normalize();
		const items = await all();
		expect(items.map((item) => seen(item.title))).toContain(text);
		expect(items.filter((item) => item.decideLater !== null).map((item) => item.title)).toEqual(["Muse"]);
		const again = memoryCore(file.text!, clock).core.tasks;
		expect((await again.openTasks()).filter(({ item }) => item.decideLater !== null).map(({ item }) => item.title)).toEqual(["Muse"]);
	});

	it("before another field typed with it, stays text while that one is read as ever", async () => {
		const { tasks, all } = setup();
		await tasks.createInPlace("A 🤔 3 📅 2026-12-30", { kind: "list", list: "inbox", group: null, before: null });
		await tasks.normalize();
		expect((await all()).find((item) => item.title.startsWith("A"))).toMatchObject({ day: "2026-12-30", decideLater: null });
		expect((await all()).map((item) => seen(item.title))).toContain("A 🤔 3");
	});

	it("a task put off keeps its own interval under such a title, and a rename to it again writes nothing", async () => {
		const { tasks, file, find, all } = setup();
		await tasks.rename((await find("Muse")).key, "A 🤔 5");
		const renamed = (await all()).find((item) => item.decideLater !== null)!;
		expect([seen(renamed.title), renamed.decideLater]).toEqual(["A 🤔 5", 7]);
		const before = file.text;
		await tasks.rename(renamed.key, renamed.text);
		expect(file.text).toBe(before);
	});
});
