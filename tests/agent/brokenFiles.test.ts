import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, NOW, run, snapshotOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/**
 * A broken `Jarvis/journal.json` or `Jarvis/meta.json` (Jarvis spec, «Undo», «Metadata»; review 3): reads and dry runs say
 * so in their answer and touch nothing; only a real write sets it aside, under a name no other file has, and starts afresh.
 */

type Wired = { readonly ref: string; readonly title: string };

function brokenVault(): string {
	const vault = makeVault({ tasks: WRITE_TASKS });
	mkdirSync(join(vault, "Jarvis"));
	writeFileSync(join(vault, "Jarvis", "journal.json"), "{ broken journal");
	writeFileSync(join(vault, "Jarvis", "meta.json"), "{ broken meta");
	return vault;
}

const refOf = async (vault: string, title: string) => ((await run(vault, ["all"])).answer.tasks as Wired[]).find((t) => t.title === title)!.ref;
const jarvis = (vault: string) => readdirSync(join(vault, "Jarvis")).sort();

describe("a broken program file", () => {
	it("reads, journal and dry runs report it and touch nothing", async () => {
		const vault = brokenVault();
		const before = snapshotOf(vault);
		const read = await run(vault, ["today"]);
		expect(read.answer.broken).toEqual([{ file: "Jarvis/meta.json", note: expect.stringContaining("write") }]);
		expect((await run(vault, ["all", "--brief"])).answer.broken).toEqual([{ file: "Jarvis/meta.json", note: expect.any(String) }]);
		expect((await run(vault, ["journal"])).answer).toMatchObject({ packs: [], broken: [{ file: "Jarvis/journal.json" }] });
		const ref = await refOf(vault, "Sort photos");
		const dry = await run(vault, ["rename", ref, "Sort old photos", "--dry-run"]);
		expect(dry.code).toBe(0);
		expect(dry.answer.broken.map((b: { file: string }) => b.file)).toContain("Jarvis/journal.json");
		expect((await run(vault, ["meta", "sync", "--dry-run"])).answer.broken).toEqual([{ file: "Jarvis/meta.json", note: expect.any(String) }]);
		expect((await run(vault, ["meta", "set", ref, "--minutes", "5", "--dry-run"])).code).toBe(0);
		expect((await run(vault, ["undo", "p20261118-130500-abcd", "--dry-run"])).answer.error).toMatchObject({ code: "unknownPack" });
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("a real write sets the journal aside under a unique name; a real meta command the metadata", async () => {
		const vault = brokenVault();
		writeFileSync(join(vault, "Jarvis", "journal (broken 20261118-130500).json"), "an older one");
		const ref = await refOf(vault, "Sort photos");
		const write = await run(vault, ["rename", ref, "Sort old photos"]);
		expect(write.code).toBe(0);
		const aside = write.answer.broken.find((b: { file: string }) => b.file === "Jarvis/journal.json").setAside as string;
		expect(aside).toMatch(/^Jarvis\/journal \(broken 20261118-130500-2\)\.json$/);
		expect(readFileSync(join(vault, aside), "utf8")).toBe("{ broken journal");
		expect(readFileSync(join(vault, "Jarvis", "journal (broken 20261118-130500).json"), "utf8")).toBe("an older one");
		expect(JSON.parse(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8")).packs).toHaveLength(1);
		expect(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8")).toBe("{ broken meta");
		const sync = await run(vault, ["meta", "sync"], NOW);
		expect(sync.answer.broken).toEqual([{ file: "Jarvis/meta.json", setAside: "Jarvis/meta (broken 20261118-130500).json" }]);
		expect(JSON.parse(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8")).version).toBe(2);
		expect(jarvis(vault)).toEqual(["journal (broken 20261118-130500-2).json", "journal (broken 20261118-130500).json", "journal.json", "meta (broken 20261118-130500).json", "meta.json"].sort());
	});
});
