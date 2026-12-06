import { describe, expect, it } from "vitest";
import { isRef, type ReadTask, RefBook, shortRef } from "../../core/application/agent/agentWire";
import type { TaskKey } from "../../core/application/contracts";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeVault, run, TASKS } from "./vault";

/** A ref is short (`t` and 8 hex digits), the same for the same task in every run, and never names two tasks of a file. */

const key = (raw: string, index = 0, path: number[] = []): TaskKey => ({ section: "now", index, path, raw });

/** The tasks of one read, each with its parents' lines: the keys before it of the same section and index, each a shorter path. */
function read(keys: readonly TaskKey[]): ReadTask[] {
	return keys.map((k) => ({
		key: k,
		parents: k.path.map((_, depth) => keys.find((p) => p.section === k.section && p.index === k.index && p.path.length === depth && p.path.every((n, i) => n === k.path[i]))?.raw ?? "?"),
	}));
}

/** Two keys of one file whose short refs are alike: the first such pair of `- [ ] Task <n>` lines in Now, found once by trying them in turn. */
function twins(): [TaskKey, TaskKey] {
	return [key("- [ ] Task 539599", 0), key("- [ ] Task 722382", 1)];
}

describe("refs", () => {
	it("round-trip: each task's ref resolves to its key, a ref of no task to none", () => {
		const keys = [key("- [ ] A"), key("- [ ] B", 1), key("\t- [ ] A", 0, [0]), { section: "soon" as const, index: 0, path: [], raw: "- [ ] A" }];
		const book = new RefBook(read(keys));
		for (const k of keys) {
			expect(book.refOf(k)).toMatch(/^t[0-9a-f]{8}$/);
			expect(book.keyOf(book.refOf(k))).toEqual(k);
		}
		expect(new Set(keys.map((k) => book.refOf(k))).size).toBe(keys.length);
		expect(book.keyOf("t00000000")).toBeNull();
		expect(book.refOf(key("- [ ] A"))).toBe(shortRef(key("- [ ] A")));
	});

	it("tasks of one file whose short refs are alike both get long ones, and each resolves to its own", () => {
		const [a, b] = twins();
		expect(shortRef(a)).toBe(shortRef(b));
		const book = new RefBook(read([a, b, key("- [ ] Other", 2)]));
		expect(book.refOf(a)).toMatch(/^t[0-9a-f]{16}$/);
		expect(book.refOf(b)).toMatch(/^t[0-9a-f]{16}$/);
		expect(book.refOf(a)).not.toBe(book.refOf(b));
		expect(book.keyOf(book.refOf(a))).toEqual(a);
		expect(book.keyOf(book.refOf(b))).toEqual(b);
		expect(book.keyOf(shortRef(a))).toBeNull();
		expect(book.refOf(key("- [ ] Other", 2))).toMatch(/^t[0-9a-f]{8}$/);
	});

	it("are of their shape and nothing else", () => {
		expect(isRef("t0123abcd")).toBe(true);
		expect(isRef("t0123abcd0123abcd")).toBe(true);
		for (const bad of ["0123abcd", "t0123abc", "t0123abcde", "t0123ABCD", "t0123abcg", "inbox"]) expect(isRef(bad)).toBe(false);
	});

	it("the same task has the same ref in every run; task <ref> reads it back", async () => {
		const vault = makeVault();
		const first = (await run(vault, ["all"])).answer.tasks;
		const second = (await run(vault, ["all"])).answer.tasks;
		expect(second.map((t: { ref: string }) => t.ref)).toEqual(first.map((t: { ref: string }) => t.ref));
		for (const task of first) expect((await run(vault, ["task", task.ref])).answer.task).toMatchObject({ ref: task.ref, title: task.title });
	});

	it("leave out every number: a task added above, or a subtask added above a subtask, leaves the ref", () => {
		const parent = key("- [ ] Parent", 3);
		const step = key("\t- [ ] Step", 3, [1]);
		const before = new RefBook(read([key("- [ ] A", 0), parent, key("\t- [ ] First", 3, [0]), step]));
		const after = new RefBook(read([key("- [ ] New", 0), key("- [ ] A", 1), key("- [ ] Parent", 4), key("\t- [ ] Added", 4, [0]), key("\t- [ ] First", 4, [1]), key("\t- [ ] Step", 4, [2])]));
		expect(after.refOf(key("\t- [ ] Step", 4, [2]))).toBe(before.refOf(step));
		expect(after.keyOf(before.refOf(step))).toEqual(key("\t- [ ] Step", 4, [2]));
		expect(after.keyOf(before.refOf(parent))).toEqual(key("- [ ] Parent", 4));
	});

	it("a subtask's ref goes stale when its parent's line changed", () => {
		const step = key("\t- [ ] Step", 0, [0]);
		const before = new RefBook(read([key("- [ ] Parent", 0), step]));
		const renamed = new RefBook(read([key("- [ ] Parent renamed", 0), step]));
		expect(renamed.keyOf(before.refOf(step))).toBeNull();
	});

	it("the same line twice under one parent: two long refs, each resolving to its own", () => {
		const a = key("\t- [ ] Same", 0, [0]);
		const b = key("\t- [ ] Same", 0, [1]);
		const book = new RefBook(read([key("- [ ] Parent", 0), a, b]));
		expect(book.refOf(a)).toMatch(/^t[0-9a-f]{16}$/);
		expect(book.refOf(a)).not.toBe(book.refOf(b));
		expect(book.keyOf(book.refOf(b))).toEqual(b);
	});

	it("over the program: a task added above leaves every ref read before", async () => {
		const vault = makeVault();
		const before = (await run(vault, ["all"])).answer.tasks;
		writeFileSync(join(vault, "TODOs Tasks.md"), TASKS.replace("## Now\n\n", "## Now\n\n- [ ] Added above\n").replace("\t- [ ] Slides\n", "\t- [ ] Added step\n\t- [ ] Slides\n"));
		const talk = before.find((t: { title: string }) => t.title === "Prepare talk");
		for (const task of before) expect((await run(vault, ["task", task.ref])).answer.task.title).toBe(task.title);
		expect((await run(vault, ["task", talk.nextStep.ref])).answer.task.title).toBe("Gather numbers");
	});

	it("--brief: no description or subtasks, the cheap fields kept; full reads carry descHash and text", async () => {
		const vault = makeVault({ tasks: TASKS.replace("- [ ] Undated 🗂️ Квартальный", "- [ ] Read [[Notes|the notes]] 🗂️ Квартальный") });
		const brief = (await run(vault, ["all", "--brief"])).answer.tasks;
		const full = (await run(vault, ["all"])).answer.tasks;
		const talk = brief.find((t: { title: string }) => t.title === "Prepare talk");
		expect(talk).toMatchObject({ collapsed: true, nextStep: { title: "Gather numbers" }, progress: { done: 1, total: 2 } });
		for (const task of brief) for (const field of ["description", "subtasks", "descHash"]) expect(task).not.toHaveProperty(field);
		const report = full.find((t: { title: string }) => t.title === "Write report");
		expect(report).toMatchObject({ description: "Keep it short.", descHash: expect.stringMatching(/^[0-9a-f]{8}$/) });
		expect(full.find((t: { title: string }) => t.title === "Standup").descHash).toMatch(/^[0-9a-f]{8}$/);
		expect(full.find((t: { title: string }) => t.title === "Read the notes")).toMatchObject({ text: "Read [[Notes|the notes]]" });
		expect(full.find((t: { title: string }) => t.title === "Standup")).not.toHaveProperty("text");
		expect((await run(vault, ["task", "--brief", talk.ref])).answer.error.code).toBe("badArgument");
		expect((await run(vault, ["search", "talk", "--brief"])).answer.groups[0].tasks[0]).not.toHaveProperty("subtasks");
	});

	it("trace: the core's reading of the work trace, on brief and full reads alike", async () => {
		const vault = makeVault({ tasks: TASKS.replace("\tKeep it short.", "\tKeep it short.\n\t- Результаты:\n\t\t- [[Report - research]]\n\t- Остановился: the outline") });
		for (const argv of [["all", "--brief"], ["all"]]) {
			const report = (await run(vault, argv)).answer.tasks.find((t: { title: string }) => t.title === "Write report");
			expect(report.trace).toEqual({ results: 1, stopped: "the outline" });
		}
	});
});
