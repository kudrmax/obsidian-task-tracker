import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, NOW, run, snapshotOf, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/** Packs (Jarvis spec, «Packs»): one command, one write, one undo step, all or nothing; each step finds its task by the step before. */

type Wired = { readonly ref: string; readonly title: string };

async function refs(vault: string): Promise<Record<string, Wired>> {
	const all = (await run(vault, ["all"])).answer.tasks as Wired[];
	return Object.fromEntries(all.map((t) => [t.title, t]));
}

const apply = (vault: string, steps: unknown[], flags: string[] = [], more: Parameters<typeof run>[3] = {}) => run(vault, ["apply", "-", ...flags], NOW, { ...more, stdin: JSON.stringify({ steps }) });

describe("a pack", () => {
	it("names a task an earlier add made by @alias, items grouped", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const { answer, code } = await apply(vault, [
			{ item: 1, do: "rename", task: r["Buy a gift"].ref, text: "Buy a gift by the 20th" },
			{ item: 2, do: "add", as: "films", text: "List films for the holidays", to: "soon", project: ["Дом"] },
			{ item: 2, do: "first-step", task: "@films", text: "Open the films note" },
			{ item: 3, do: "move", task: r["Sort photos"].ref, to: "today" },
		]);
		expect(code).toBe(0);
		expect(answer.items.map((i: { item: number; steps: unknown[] }) => [i.item, i.steps.length])).toEqual([[1, 1], [2, 2], [3, 1]]);
		expect(answer.items[1].steps[0]).toMatchObject({ do: "add", as: "films", after: { title: "List films for the holidays", projects: ["Дом"] } });
		expect(answer.items[1].steps[1].after).toMatchObject({ collapsed: true, nextStep: { title: "Open the films note" } });
		expect(tasksOf(vault)).toContain("- [ ] List films for the holidays 🗂️ Дом 📁\n\t- [ ] Open the films note\n");
		const journal = JSON.parse(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8"));
		expect(journal.packs).toHaveLength(1);
		expect(journal.packs[0]).toMatchObject({ id: answer.pack, items: [{ item: 1, steps: [{ do: "rename", title: "Buy a gift by the 20th", was: "Buy a gift" }] }, { item: 2 }, { item: 3 }] });
	});

	it("a stale ref in item 2 writes nothing and says where", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		writeFileSync(join(vault, "TODOs Tasks.md"), WRITE_TASKS.replace("- [ ] Sort photos", "- [ ] Sort photos by year"));
		const before = snapshotOf(vault);
		const { answer, code } = await apply(vault, [
			{ item: 1, do: "rename", task: r["Buy a gift"].ref, text: "Buy two gifts" },
			{ item: 2, do: "status", task: r["Sort photos"].ref, status: "done" },
		]);
		expect(code).toBe(1);
		expect(answer.error).toMatchObject({ code: "staleTask", item: 2, step: 1 });
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("--skip-stale writes items 1 and 3, lists 2, and an item using 2's alias after it", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		writeFileSync(join(vault, "TODOs Tasks.md"), WRITE_TASKS.replace("- [ ] Sort photos", "- [ ] Sort photos by year"));
		const { answer } = await apply(
			vault,
			[
				{ item: 1, do: "rename", task: r["Buy a gift"].ref, text: "Buy two gifts" },
				{ item: 2, do: "status", task: r["Sort photos"].ref, status: "done" },
				{ item: 2, do: "add", as: "x", text: "Print photos" },
				{ item: 3, do: "status", task: r["Learn the guitar"].ref, status: "in-progress" },
				{ item: 4, do: "first-step", task: "@x", text: "Pick ten" },
			],
			["--skip-stale"],
		);
		expect(answer.items.map((i: { item: number }) => i.item)).toEqual([1, 3]);
		expect(answer.skipped).toEqual([{ item: 2, error: { code: "staleTask", message: expect.any(String) } }, { item: 4, after: 2 }]);
		expect(tasksOf(vault)).toContain("- [ ] Buy two gifts");
		expect(tasksOf(vault)).toContain("- [/] Learn the guitar");
		expect(tasksOf(vault)).not.toContain("Print photos");
	});

	it("refs read before a write above the task still resolve; a renamed task's ref is stale", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		await run(vault, ["add", "Above everything", "--to", "soon"]);
		await apply(vault, [{ do: "rename", task: r["Return the book"].ref, text: "Return both books" }]);
		expect(tasksOf(vault)).toContain("- [ ] Return both books");
		const stale = await run(vault, ["rename", r["Return the book"].ref, "Again"]);
		expect(stale.answer.error.code).toBe("staleTask");
	});

	it("twelve steps on one task each find it", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const ref = (await refs(vault))["Sort photos"].ref;
		const steps = [
			{ do: "rename", task: ref, text: "Sort photos 1" },
			{ do: "label", task: ref, name: "Focus" },
			{ do: "assign", task: ref, name: "Дом" },
			{ do: "move", task: ref, to: "soon" },
			{ do: "section", task: ref, name: "Errands" },
			{ do: "note", task: ref, text: "only the good ones" },
			{ do: "first-step", task: ref, text: "Open the folder" },
			{ do: "subtasks", task: ref, texts: ["Delete blurry", "Make albums"] },
			{ do: "move", task: ref, to: "tomorrow" },
			{ do: "time", task: ref, time: "10:00-11:00" },
			{ do: "rename", task: ref, text: "Sort photos 2" },
			{ do: "status", task: ref, status: "in-progress" },
		];
		const { answer, code } = await apply(vault, steps);
		expect(code).toBe(0);
		expect(answer.items[0].steps).toHaveLength(12);
		const last = answer.items[0].steps[11].after;
		expect(last).toMatchObject({ title: "Sort photos 2", status: "inProgress", labels: ["Focus"], projects: ["Дом"], time: { start: "10:00", end: "11:00" } });
	});

	it("a disk change before the commit runs the pack again over it; three make fileChanged", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const ref = (await refs(vault))["Learn the guitar"].ref;
		const path = join(vault, "TODOs Tasks.md");
		let landed = 0;
		const once = async () => {
			if (landed++ === 0) writeFileSync(path, readFileSync(path, "utf8").replace("## Backlog\n", "## Backlog\n\n- [ ] From the phone\n"));
		};
		const again = await apply(vault, [{ do: "status", task: ref, status: "done" }], [], { beforeCommit: once });
		expect(again.code).toBe(0);
		expect(tasksOf(vault)).toContain("- [ ] From the phone");
		expect(tasksOf(vault)).toContain("- [x] Learn the guitar");
		const busy = makeVault({ tasks: WRITE_TASKS });
		const busyRef = (await refs(busy))["Sort photos"].ref;
		let n = 0;
		const always = async () => writeFileSync(join(busy, "TODOs Tasks.md"), `${WRITE_TASKS}\n<!-- ${n++} -->\n`);
		const lost = await apply(busy, [{ do: "status", task: busyRef, status: "done" }], [], { beforeCommit: always });
		expect(lost.answer.error.code).toBe("fileChanged");
		expect(n).toBe(3);
	});

	it("a pending line: the tidy written with it, tidied: true, the journaled step the pack's lines only", async () => {
		const untidy = WRITE_TASKS.replace("- [ ] Call the plumber", "- [x] Closed in Now\n- [ ] Call the plumber");
		const vault = makeVault({ tasks: untidy });
		const ref = (await refs(vault))["Learn the guitar"].ref;
		const { answer } = await apply(vault, [{ do: "rename", task: ref, text: "Learn the piano" }]);
		expect(answer.tidied).toBe(true);
		expect(tasksOf(vault)).not.toContain("## Now\n\n- [x] Closed in Now");
		expect(tasksOf(vault)).toContain("- [x] Closed in Now");
		const step = JSON.parse(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8")).packs[0].step;
		expect(JSON.stringify(step)).not.toContain("Closed in Now");
		expect(JSON.stringify(step)).toContain("Learn the piano");
	});

	it("two packs in one second get two ids", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const a = await apply(vault, [{ do: "label", task: r["Sort photos"].ref, name: "Focus" }]);
		const b = await apply(vault, [{ do: "label", task: (await refs(vault))["Sort photos"].ref, name: "Focus", off: true }]);
		expect(a.answer.pack).not.toBe(b.answer.pack);
	});

	it("--dry-run leaves every file byte for byte and answers what the real run answers", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const r = await refs(vault);
		const steps = [{ item: 1, do: "add", as: "a", text: "New one", to: "backlog" }, { item: 1, do: "first-step", task: "@a", text: "Step" }, { item: 2, do: "move", task: r["Sort photos"].ref, to: "+2" }];
		const before = snapshotOf(vault);
		const dry = await apply(vault, steps, ["--dry-run"]);
		expect(snapshotOf(vault)).toEqual(before);
		const real = await apply(vault, steps);
		const { pack: _pack, dryRun: _dry, ...rest } = real.answer;
		expect(dry.answer).toEqual({ ...rest, dryRun: true });
	});

	it("a pack's shape is checked first: badArgument names the step", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		expect((await apply(vault, [{ do: "delete", task: "t00000000" }])).answer.error).toMatchObject({ code: "badArgument", message: expect.stringMatching(/step 0/) });
		expect((await apply(vault, [{ do: "rename", task: "t00000000", text: 3 }])).answer.error.code).toBe("badArgument");
		expect((await apply(vault, [{ do: "first-step", task: "@nope", text: "x" }])).answer.error).toMatchObject({ code: "badArgument", step: 0 });
		expect((await run(vault, ["apply", "-"], NOW, { stdin: "not json" })).answer.error.code).toBe("badArgument");
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});
});
