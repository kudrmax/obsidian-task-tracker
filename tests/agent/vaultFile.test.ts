import { chmodSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FileChangedError, inPlaceReplace, JsonFile, type Replace, renameReplace, VaultTaskFile } from "../../agent/nodePorts";
import { makeVault } from "./vault";

/** The tasks file for a write (Jarvis spec, «Safety on the live file»): in memory until one commit, which never overwrites a change made meanwhile. */

const FILE = "TODOs Tasks.md";

describe.each([renameReplace, inPlaceReplace])("VaultTaskFile, $way", (replace: Replace) => {
	it("writes the text in memory at the commit, the mode kept, no temp file left", async () => {
		const vault = makeVault({ tasks: "## Inbox\n" });
		const path = join(vault, FILE);
		chmodSync(path, 0o640);
		const file = new VaultTaskFile(path, replace);
		await file.write((text) => `${text}- [ ] New\n`);
		expect(readFileSync(path, "utf8")).toBe("## Inbox\n");
		expect(await file.commit()).toBe("written");
		expect(readFileSync(path, "utf8")).toBe("## Inbox\n- [ ] New\n");
		expect(statSync(path).mode & 0o777).toBe(0o640);
		expect(readdirSync(vault).filter((name) => name.includes(".tc-"))).toEqual([]);
	});

	it("refuses to write over a change made meanwhile: stale, the disk as it is", async () => {
		const vault = makeVault({ tasks: "## Inbox\n" });
		const path = join(vault, FILE);
		const file = new VaultTaskFile(path, replace);
		await file.write((text) => `${text}- [ ] New\n`);
		writeFileSync(path, "## Inbox\n- [ ] From the phone\n");
		expect(await file.commit()).toBe("stale");
		expect(readFileSync(path, "utf8")).toBe("## Inbox\n- [ ] From the phone\n");
	});

	it("nothing to write: unchanged, the file untouched", async () => {
		const vault = makeVault({ tasks: "## Inbox\n" });
		const file = new VaultTaskFile(join(vault, FILE), replace);
		await file.write((text) => text);
		expect(await file.commit()).toBe("unchanged");
	});

	it("a read-back with another text is fileChanged", async () => {
		const vault = makeVault({ tasks: "## Inbox\n" });
		const path = join(vault, FILE);
		const racing: Replace = { way: replace.way, write: async (p, text) => {
			await replace.write(p, text);
			writeFileSync(p, "## Inbox\n- [ ] Sync landed\n");
		} };
		const file = new VaultTaskFile(path, racing);
		await file.write((text) => `${text}- [ ] New\n`);
		await expect(file.commit()).rejects.toBeInstanceOf(FileChangedError);
	});
});

describe("the rename way", () => {
	it("leaves no temp file when the rename fails", async () => {
		const vault = makeVault({ tasks: "## Inbox\n" });
		await expect(renameReplace.write(join(vault, "missing-dir", FILE), "x")).rejects.toThrow();
		expect(readdirSync(vault).filter((name) => name.includes(".tc-"))).toEqual([]);
	});
});

describe("JsonFile", () => {
	it("makes its folder on the first write, writes whole, sets a broken one aside", async () => {
		const vault = makeVault();
		const json = new JsonFile(join(vault, "Jarvis", "meta.json"));
		expect(await json.read()).toBeNull();
		await json.write('{"a":1}');
		expect(readFileSync(join(vault, "Jarvis", "meta.json"), "utf8")).toBe('{"a":1}');
		await json.setAside("meta (broken 1).json");
		expect(readdirSync(join(vault, "Jarvis"))).toEqual(["meta (broken 1).json"]);
	});
});
