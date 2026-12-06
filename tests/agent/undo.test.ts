import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, NOW, run, snapshotOf, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/** Undo by pack (Jarvis spec, «Undo»): any pack, any order, over the file as it is now; a conflicting undo writes nothing. */

type Wired = { readonly ref: string; readonly title: string };

async function refOf(vault: string, title: string): Promise<string> {
	return ((await run(vault, ["all"])).answer.tasks as Wired[]).find((t) => t.title === title)!.ref;
}

const journalOf = (vault: string) => JSON.parse(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8"));
const at = (second: number) => new Date(2026, 10, 18, 13, 5, second);

describe("undo <pack>", () => {
	it("takes the pack back, an edit made since kept", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const { answer } = await run(vault, ["rename", await refOf(vault, "Sort photos"), "Sort all photos"]);
		const path = join(vault, "TODOs Tasks.md");
		writeFileSync(path, tasksOf(vault).replace("## Backlog\n\n", "## Backlog\n\n- [ ] Added by hand\n"));
		const undone = await run(vault, ["undo", answer.pack], at(9));
		expect(undone.answer).toMatchObject({ undone: answer.pack, items: [{ steps: [{ do: "rename", title: "Sort all photos", was: "Sort photos" }] }] });
		expect(tasksOf(vault)).toBe(WRITE_TASKS.replace("## Backlog\n\n", "## Backlog\n\n- [ ] Added by hand\n"));
		expect(journalOf(vault).packs[0].undone).toBe("2026-11-18T13:05:09");
		expect((await run(vault, ["undo", answer.pack])).answer.error.code).toBe("nothingToUndo");
	});

	it("the older of two packs first, then the newer", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const first = (await run(vault, ["status", await refOf(vault, "Learn the guitar"), "in-progress"], at(1))).answer.pack;
		const second = (await run(vault, ["rename", await refOf(vault, "Buy a gift"), "Buy flowers"], at(2))).answer.pack;
		await run(vault, ["undo", first]);
		expect(tasksOf(vault)).toBe(WRITE_TASKS.replace("Buy a gift", "Buy flowers"));
		await run(vault, ["undo", second]);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("packs that touched adjacent lines undo newest first: the older first is undoConflict and writes nothing (Decision 35)", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const first = (await run(vault, ["add", "Adjacent one"], at(1))).answer.pack;
		const second = (await run(vault, ["add", "Adjacent two"], at(2))).answer.pack;
		const before = snapshotOf(vault);
		expect((await run(vault, ["undo", first], at(3))).answer.error).toMatchObject({ code: "undoConflict", pack: first });
		expect(snapshotOf(vault)).toEqual(before);
		expect((await run(vault, ["undo", second], at(4))).code).toBe(0);
		expect((await run(vault, ["undo", first], at(5))).code).toBe(0);
		expect(tasksOf(vault)).toBe(WRITE_TASKS);
	});

	it("a line of the pack changed since: undoConflict, the file (a pending tidy too) and the journal byte for byte", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const { answer } = await run(vault, ["rename", await refOf(vault, "Sort photos"), "Sort all photos"]);
		writeFileSync(join(vault, "TODOs Tasks.md"), tasksOf(vault).replace("Sort all photos", "Sort all photos by year").replace("- [ ] Call the plumber", "- [x] Closed in Now\n- [ ] Call the plumber"));
		const before = snapshotOf(vault);
		const conflict = await run(vault, ["undo", answer.pack]);
		expect(conflict.answer.error).toMatchObject({ code: "undoConflict", pack: answer.pack, items: [{ steps: [{ do: "rename" }] }] });
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("unknownPack, nothingToUndo, no id; --dry-run writes nothing", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		expect((await run(vault, ["undo", "p20260101-000000-abcd"])).answer.error.code).toBe("unknownPack");
		expect((await run(vault, ["undo"])).answer.error.code).toBe("badArgument");
		const { answer } = await run(vault, ["add", "Something"]);
		const before = snapshotOf(vault);
		const dry = await run(vault, ["undo", answer.pack, "--dry-run"]);
		expect(dry.answer).toMatchObject({ undone: answer.pack, dryRun: true });
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("journals hunks without ids, keeps the last 50, and answers journal newest first", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		for (let i = 0; i < 52; i++) await run(vault, ["add", `Task ${i}`], at(i % 60));
		const journal = journalOf(vault);
		expect(journal.packs).toHaveLength(50);
		expect(JSON.stringify(journal)).not.toMatch(/removedIds|addedIds/);
		const shown = (await run(vault, ["journal", "--limit", "3"])).answer.packs;
		expect(shown.map((p: { items: { steps: { title: string }[] }[] }) => p.items[0].steps[0].title)).toEqual(["Task 51", "Task 50", "Task 49"]);
		expect((await run(vault, ["journal"])).answer.packs).toHaveLength(10);
	});

	it("is no pack: it journals nothing new and gets no id", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		const { answer } = await run(vault, ["add", "Something"], NOW);
		await run(vault, ["undo", answer.pack]);
		expect(journalOf(vault).packs).toHaveLength(1);
	});
});
