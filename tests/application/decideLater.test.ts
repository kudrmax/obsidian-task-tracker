import { describe, expect, it } from "vitest";
import type { TaskItem } from "../../core/application/contracts";
import { callDoor } from "../../core/application/PhoneCalls";
import { memoryCore } from "../../obsidian/memoryCore";

const T = "2026-12-23";
const clock = { now: () => new Date(2026, 11, 23, 12, 0) };
const EVERY_DAY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;

const FILE = `## Inbox

- [ ] Idea

## Backlog

## Now

- [ ] Trip 📅 ${T}
	- [ ] Tickets
		- [ ] Compare
	- [ ] Hotel
- [ ] Meet 📅 ${T} 🚨 ${T} 15:00
- [ ] Gym 📅 ${T} 🔁 every day
	- [ ] Warm up

## Soon

## Done
`;

function setup(text = FILE, draws: number[] = []) {
	const made = memoryCore(text, clock, {}, [], undefined, undefined, { next: () => draws.shift() ?? 0.5 });
	const item = async (title: string): Promise<TaskItem> => {
		await made.core.tasks.normalize();
		return (await made.core.tasks.search(title)).flatMap((group) => group.hits).find((hit) => hit.item.title === title)!.item;
	};
	const notices: string[] = [];
	made.core.tasks.onNotice((text) => notices.push(text));
	return { ...made, item, notices, line: (title: string) => made.file.text!.split("\n").find((l) => l.includes(`] ${title}`))! };
}

describe("tasks.decideLater", () => {
	it("Automatically puts a task off by the next step, spread, and undo brings it back whole", async () => {
		const { core, file, item, line } = setup();
		const before = file.text;
		await core.tasks.decideLater([(await item("Meet")).key], null);
		expect(line("Meet")).toBe("- [ ] Meet 🤔 3 📅 2026-12-26");
		await core.undo.undo();
		expect(file.text).toBe(before);
	});

	it("goes on from the interval the line keeps: a day picked, then the ladder", async () => {
		const { core, item, line } = setup();
		await core.tasks.decideLater([(await item("Idea")).key], "2026-12-28");
		expect(line("Idea")).toBe("- [ ] Idea 🤔 5 📅 2026-12-28");
		await core.tasks.decideLater([(await item("Idea")).key], null);
		expect(line("Idea")).toBe("- [ ] Idea 🤔 7 📅 2026-12-30");
	});

	it("puts off the whole task of a step, once however many of its steps are picked, each task by its own draw", async () => {
		const { core, item, line, file } = setup(FILE, [0, 0.99, 0.99, 0.99]);
		const before = file.text;
		const keys = [];
		for (const title of ["Compare", "Hotel", "Idea"]) keys.push((await item(title)).key);
		await core.tasks.decideLater(keys, null);
		expect([line("Trip"), line("Idea")]).toEqual(["- [ ] Trip 🤔 3 📅 2026-12-27", "- [ ] Idea 🤔 3 📅 2026-12-25"]);
		expect(file.text).toContain("- [ ] Trip 🤔 3 📅 2026-12-27\n\t- [ ] Tickets\n\t\t- [ ] Compare\n\t- [ ] Hotel");
		await core.undo.undo();
		expect(file.text).toBe(before);
	});

	it("leaves a repeating task, its steps, and a day before tomorrow alone", async () => {
		const { core, item, file } = setup();
		const before = file.text;
		await core.tasks.decideLater([(await item("Gym")).key, (await item("Warm up")).key], null);
		await core.tasks.decideLater([(await item("Idea")).key], T);
		await core.tasks.decideLater([], null);
		expect(file.text).toBe(before);
	});

	it("choosing No section takes a task put off out of it, where another in no section stays", async () => {
		const text = `## Now\n- [ ] A 🤔 3 📅 ${T}\n- [ ] B 📅 ${T}\n`;
		const { core, item, line } = setup(text);
		await core.tasks.toSection([(await item("A")).key], null);
		expect(line("A")).toBe(`- [ ] A 📅 ${T}`);
	});
});

describe("a repeat set on a step", () => {
	it("is the whole task's, in the bulk page once for each", async () => {
		const { core, item, line, file } = setup();
		const before = file.text;
		await core.tasks.setRepeatAll([(await item("Compare")).key, (await item("Hotel")).key, (await item("Idea")).key], EVERY_DAY);
		expect([line("Trip"), line("Idea")]).toEqual([`- [ ] Trip 📅 ${T} 🔁 every day`, `- [ ] Idea 📅 ${T} 🔁 every day`]);
		expect(line("Compare")).toBe("\t\t- [ ] Compare");
		await core.undo.undo();
		expect(file.text).toBe(before);
	});
});

describe("Repeat removed", () => {
	it("is said once when a repeating task goes under another, by a drop as by nest, and one undo brings back the place and the rule", async () => {
		const { core, item, file, notices } = setup();
		const before = file.text;
		await core.tasks.nest((await item("Gym")).key, (await item("Trip")).key, null);
		expect(file.text).toContain(`\t- [ ] Gym 📅 ${T}\n`);
		expect(notices).toEqual(["Repeat removed"]);
		await core.undo.undo();
		expect(file.text).toBe(before);
		await core.tasks.drop([{ key: (await item("Gym")).key, from: "day" }], { kind: "nest", parent: (await item("Trip")).key, before: null }, T);
		expect(notices).toEqual(["Repeat removed", "Repeat removed"]);
	});

	it("is not said for a plain task or one put off, nor for a repeating task that only moves or closes", async () => {
		const { core, item, notices, line } = setup();
		await core.tasks.decideLater([(await item("Idea")).key], null);
		await core.tasks.nest((await item("Idea")).key, (await item("Trip")).key, null);
		expect(line("Idea")).toBe(`\t- [ ] Idea 📅 2026-12-26`);
		await core.tasks.moveToEnd((await item("Gym")).key, "backlog");
		await core.tasks.setStatus((await item("Gym")).key, "done");
		expect(notices).toEqual([]);
	});

	it("comes in the door's answer, and the door draws the chance it is handed", async () => {
		const context = { tasks: FILE, nowMs: clock.now().getTime() };
		const { item } = setup();
		const nested = callDoor("tasks.nest", [(await item("Gym")).key, (await item("Trip")).key, null], context);
		expect(nested).toMatchObject({ ok: true, result: null, notice: "Repeat removed" });
		const put = callDoor("tasks.decideLater", [[(await item("Idea")).key], null], { ...context, random: [0] });
		expect(put).toMatchObject({ ok: true, step: true });
		expect(put).not.toHaveProperty("notice");
		expect((put as { tasks: string }).tasks).toContain("- [ ] Idea 🤔 3 📅 2026-12-25");
	});
});
