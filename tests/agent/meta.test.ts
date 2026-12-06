import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, NOW, run, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/** Jarvis's metadata (Jarvis spec, «Metadata»): a sidecar keyed by the title, joined on the reads, never on a screen. */

type Wired = { readonly ref: string; readonly title: string; readonly meta?: Record<string, unknown>; readonly nextStep?: { readonly ref: string } };

async function tasks(vault: string, now = NOW): Promise<Record<string, Wired>> {
	const all = (await run(vault, ["all", "--brief"], now)).answer.tasks as Wired[];
	return Object.fromEntries(all.map((t) => [t.title, t]));
}

const metaOf = (vault: string) => JSON.parse(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8"));
const later = (days: number) => new Date(2026, 10, 18 + days, 13, 5);

describe("meta", () => {
	it("set, read back on every read; sync registers seen today and lists what is missing in all's order", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		const set = await run(vault, ["meta", "set", r["Sort photos"].ref, "--minutes", "15", "--energy", "low", "--place", "phone", "--who", "max"]);
		expect(set.answer.tasks[0]).toMatchObject({ title: "Sort photos", meta: { minutes: 15, energy: "low", place: "phone", who: "max", seen: "2026-11-18" } });
		expect((await tasks(vault))["Sort photos"].meta).toEqual({ minutes: 15, energy: "low", place: "phone", who: "max", seen: "2026-11-18" });
		const full = (await run(vault, ["task", r["Sort photos"].ref])).answer.task;
		expect(full.meta).toMatchObject({ minutes: 15 });
		const sync = await run(vault, ["meta", "sync", "--limit", "3"]);
		const all = (await run(vault, ["all"])).answer.tasks.map((t: Wired) => t.title).filter((t: string) => t !== "Sort photos");
		expect(sync.answer.tasks.map((t: { title: string; why: string }) => [t.title, t.why])).toEqual(all.slice(0, 3).map((t: string) => [t, "missing"]));
		expect(sync.answer).toMatchObject({ registered: all.length, removed: 0, merged: 0, more: all.length - 3, duplicates: [] });
		expect(metaOf(vault).tasks["Try a new recipe"]).toEqual({ seen: "2026-11-18" });
	});

	it("survives the program's rename, its undo and a move; a hand rename loses it", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "30"]);
		const renamed = await run(vault, ["rename", r["Buy a gift"].ref, "Buy a scarf"]);
		expect((await tasks(vault))["Buy a scarf"].meta).toMatchObject({ minutes: 30, stale: true });
		await run(vault, ["undo", renamed.answer.pack]);
		expect(tasksOf(vault)).toContain("- [ ] Buy a gift");
		expect((await tasks(vault))["Buy a gift"].meta).toMatchObject({ minutes: 30 });
		expect((await tasks(vault))["Buy a gift"].meta).not.toHaveProperty("stale");
		await run(vault, ["move", (await tasks(vault))["Buy a gift"].ref, "backlog"]);
		expect((await tasks(vault))["Buy a gift"].meta).toMatchObject({ minutes: 30 });
		writeFileSync(join(vault, "TODOs Tasks.md"), tasksOf(vault).replace("Buy a gift", "Buy a hat"));
		expect((await tasks(vault))["Buy a hat"]).not.toHaveProperty("meta");
		const sync = await run(vault, ["meta", "sync"], later(1));
		expect(sync.answer.removed).toBe(1);
		expect(metaOf(vault).tasks["Buy a hat"]).toEqual({ seen: "2026-11-19" });
		expect(metaOf(vault).tasks).not.toHaveProperty("Buy a gift");
	});

	it("a rename carries the entry only when the old title was one open task's: the Kappa chain gives no task another's", async () => {
		const kappa = WRITE_TASKS.replace("- [ ] Sort photos\n", "- [ ] Sort photos\n- [ ] Kappa one\n- [ ] Kappa two\n");
		const vault = makeVault({ tasks: kappa });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Kappa one"].ref, "--minutes", "10"]);
		const one = await run(vault, ["rename", r["Kappa one"].ref, "Kappa two"]);
		expect(one.code).toBe(0);
		const twos = ((await run(vault, ["inbox", "--brief"])).answer.sections as { tasks: Wired[] }[]).flatMap((g) => g.tasks).filter((t) => t.title === "Kappa two");
		expect(twos.map((t) => t.meta)).toEqual([undefined, undefined]);
		const three = await run(vault, ["rename", twos[1].ref, "Kappa three"]);
		expect(three.code).toBe(0);
		const after = await tasks(vault);
		expect(after["Kappa three"]).not.toHaveProperty("meta");
		expect(after["Kappa two"].meta).toMatchObject({ minutes: 10 });
		expect(metaOf(vault).tasks).not.toHaveProperty("Kappa three");
		await run(vault, ["undo", three.answer.pack]);
		expect(metaOf(vault).tasks).toHaveProperty("Kappa two");
		expect(metaOf(vault).tasks).not.toHaveProperty("Kappa three");
	});

	it("undo carries back only from a title one open task has", async () => {
		const kappa = WRITE_TASKS.replace("- [ ] Sort photos\n", "- [ ] Sort photos\n- [ ] Kappa one\n");
		const vault = makeVault({ tasks: kappa });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Kappa one"].ref, "--minutes", "10"]);
		const renamed = await run(vault, ["rename", r["Kappa one"].ref, "Kappa two"]);
		await run(vault, ["add", "Kappa two", "--to", "backlog"]);
		await run(vault, ["undo", renamed.answer.pack]);
		expect(tasksOf(vault)).toContain("- [ ] Kappa one\n");
		expect(metaOf(vault).tasks).toHaveProperty("Kappa two");
		expect(metaOf(vault).tasks).not.toHaveProperty("Kappa one");
	});

	it("a task closed and reopened comes back new; an in-progress task keeps its entry", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Learn the guitar"].ref, "--energy", "high"]);
		await run(vault, ["meta", "set", r["Sort photos"].ref, "--energy", "low"]);
		await run(vault, ["status", r["Sort photos"].ref, "in-progress"]);
		const done = await run(vault, ["status", r["Learn the guitar"].ref, "done"]);
		await run(vault, ["meta", "sync"], later(1));
		expect(metaOf(vault).tasks["Sort photos"]).toMatchObject({ energy: "low" });
		expect(metaOf(vault).tasks).not.toHaveProperty("Learn the guitar");
		await run(vault, ["undo", done.answer.pack]);
		await run(vault, ["meta", "sync"], later(2));
		expect(metaOf(vault).tasks["Learn the guitar"]).toEqual({ seen: "2026-11-20" });
	});

	it("two open tasks of one title (any case) get none and are duplicates; a rename into another's title overwrites nothing", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS.replace("- [ ] Learn the guitar", "- [ ] Learn the guitar\n- [ ] learn  the Guitar") });
		await run(vault, ["meta", "sync"]);
		const r = await tasks(vault);
		expect(r["Learn the guitar"]).not.toHaveProperty("meta");
		expect((await run(vault, ["meta", "sync"])).answer.duplicates).toEqual(["Learn the guitar", "learn  the Guitar"]);
		expect((await run(vault, ["meta", "set", r["Learn the guitar"].ref, "--minutes", "5"])).answer.error.code).toBe("notAllowed");
		const other = makeVault({ tasks: WRITE_TASKS });
		const o = await tasks(other);
		await run(other, ["meta", "set", o["Buy a gift"].ref, "--minutes", "30"]);
		await run(other, ["meta", "set", o["Sort photos"].ref, "--minutes", "10"]);
		await run(other, ["rename", o["Sort photos"].ref, "Buy a gift"]);
		expect(metaOf(other).tasks["Buy a gift"]).toMatchObject({ minutes: 30 });
		expect(metaOf(other).tasks["Sort photos"]).toMatchObject({ minutes: 10 });
		expect((await run(other, ["meta", "sync"])).answer.duplicates).toEqual(["Buy a gift"]);
	});

	it("merges two stored keys of one title: the earliest seen, the newest estimates", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		await run(vault, ["meta", "sync"]);
		const stored = metaOf(vault);
		stored.tasks["sort  PHOTOS"] = { seen: "2026-10-01", minutes: 5, step: "Sort photos", set: "2026-10-01" };
		stored.tasks["Sort photos"] = { seen: "2026-11-18", minutes: 20, step: "Sort photos", set: "2026-11-10" };
		writeFileSync(join(vault, "Jarvis", "meta.json"), JSON.stringify(stored));
		const sync = await run(vault, ["meta", "sync"]);
		expect(sync.answer.merged).toBe(1);
		expect(metaOf(vault).tasks["Sort photos"]).toMatchObject({ seen: "2026-10-01", minutes: 20 });
		expect(metaOf(vault).tasks).not.toHaveProperty("sort  PHOTOS");
	});

	it("a first step, the step closed or a rename make it stale; clear keeps seen", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Plan the trip"].ref, "--minutes", "20"]);
		expect((await tasks(vault))["Plan the trip"].meta).not.toHaveProperty("stale");
		await run(vault, ["status", r["Plan the trip"].nextStep!.ref, "done"]);
		expect((await tasks(vault))["Plan the trip"].meta).toMatchObject({ stale: true });
		expect((await run(vault, ["meta", "sync"])).answer.tasks.find((t: { title: string }) => t.title === "Plan the trip").why).toBe("stale");
		await run(vault, ["meta", "set", (await tasks(vault))["Buy a gift"].ref, "--minutes", "5"]);
		await run(vault, ["first-step", (await tasks(vault))["Buy a gift"].ref, "Ask what she wants"]);
		expect((await tasks(vault))["Buy a gift"].meta).toMatchObject({ stale: true });
		const cleared = await run(vault, ["meta", "clear", (await tasks(vault))["Buy a gift"].ref]);
		expect(cleared.answer.tasks[0].meta).toEqual({ seen: "2026-11-18" });
	});

	it("a subtask's ref is badArgument; a broken file is set aside and started afresh, reads answering without meta", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		expect((await run(vault, ["meta", "set", r["Plan the trip"].nextStep!.ref, "--minutes", "5"])).answer.error.code).toBe("badArgument");
		expect((await run(vault, ["meta", "set", r["Sort photos"].ref, "--energy", "huge"])).answer.error.code).toBe("badArgument");
		await run(vault, ["meta", "sync"]);
		writeFileSync(join(vault, "Jarvis", "meta.json"), "{ broken");
		expect((await tasks(vault))["Sort photos"]).not.toHaveProperty("meta");
		await run(vault, ["meta", "sync"]);
		expect(readdirSync(join(vault, "Jarvis")).some((name) => /^meta \(broken \d{8}-\d{6}\)\.json$/.test(name))).toBe(true);
		expect(metaOf(vault).version).toBe(2);
	});

	it("--dry-run saves nothing; the first command creates the file", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		await run(vault, ["meta", "sync", "--dry-run"]);
		expect(existsSync(join(vault, "Jarvis", "meta.json"))).toBe(false);
		await run(vault, ["meta", "sync"]);
		expect(existsSync(join(vault, "Jarvis", "meta.json"))).toBe(true);
	});

	it("unknown per field: kept as null, listed on reads, no longer missing for sync", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Sort photos"].ref, "--minutes", "unknown", "--energy", "low", "--place", "unknown", "--who", "max"]);
		expect(metaOf(vault).tasks["Sort photos"]).toMatchObject({ minutes: null, energy: "low", place: null, who: "max" });
		expect((await tasks(vault))["Sort photos"].meta).toEqual({ energy: "low", who: "max", unknown: ["minutes", "place"], seen: "2026-11-18" });
		const sync = await run(vault, ["meta", "sync", "--limit", "50"]);
		expect(sync.answer.tasks.map((t: { title: string }) => t.title)).not.toContain("Sort photos");
		const list = await run(vault, ["meta", "set", "-"], NOW, { stdin: JSON.stringify([{ task: r["Buy a gift"].ref, minutes: null, energy: "unknown" }]) });
		expect(list.answer.tasks[0].meta).toMatchObject({ unknown: ["minutes", "energy"] });
		expect((await run(vault, ["meta", "set", r["Sort photos"].ref, "--minutes", "lots"])).answer.error.code).toBe("badArgument");
	});

	it("a value Max gave is never replaced by a guess while fresh; his word replaces anything; a stale one may be guessed anew", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await tasks(vault);
		await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "40", "--by", "max"]);
		const guess = await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "10", "--energy", "low"]);
		expect(guess.answer.tasks[0]).toMatchObject({ kept: ["minutes"], meta: { minutes: 40, energy: "low", byMax: ["minutes"] } });
		expect(metaOf(vault).tasks["Buy a gift"].by).toEqual({ minutes: "max", energy: "jarvis" });
		const word = await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "unknown", "--by", "max"]);
		expect(word.answer.tasks[0].meta).toMatchObject({ unknown: ["minutes"] });
		await run(vault, ["meta", "set", r["Buy a gift"].ref, "--minutes", "40", "--by", "max"]);
		await run(vault, ["first-step", r["Buy a gift"].ref, "Ask what she wants"]);
		const fresh = await tasks(vault);
		const anew = await run(vault, ["meta", "set", fresh["Buy a gift"].ref, "--minutes", "5"]);
		expect(anew.answer.tasks[0].kept).toBeUndefined();
		expect(anew.answer.tasks[0].meta).toMatchObject({ minutes: 5 });
		expect((await run(vault, ["meta", "set", fresh["Buy a gift"].ref, "--minutes", "5", "--by", "someone"])).answer.error.code).toBe("badArgument");
		expect((await run(vault, ["meta", "sync", "--by", "max"])).answer.error.code).toBe("badArgument");
	});
});
