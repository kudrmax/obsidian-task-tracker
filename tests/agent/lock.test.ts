import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { makeVault, run, snapshotOf, tasksOf } from "./vault";
import { WRITE_TASKS } from "./writeFixture";

/**
 * One program write at a time per vault (Jarvis spec, «Safety on the live file», Decision 34): a write holds `Jarvis/.lock`
 * from its first read through the tasks file, the journal and the metadata; reads and dry runs take none.
 */

const ROOT = join(__dirname, "..", "..");
const exec = promisify(execFile);

/** The program built from the current source into a scratch folder, run as its own process. */
function program(): string {
	const dir = mkdtempSync(join(tmpdir(), "task-calendar-program-"));
	const file = join(dir, "program.mjs");
	writeFileSync(file, execFileSync("node", ["agent/build.mjs", "--stdout"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
	return file;
}

const N = 8;

describe("two runs at once", () => {
	it(`${N} adds started together: each answered pack is a line of the file and a pack of the journal, or an honest error`, { timeout: 60_000 }, async () => {
		const prog = program();
		const vault = makeVault({ tasks: WRITE_TASKS });
		const runs = await Promise.all(
			Array.from({ length: N }, (_, i) =>
				exec("node", [prog, "add", `Parallel ${i}`, "--vault", vault]).then(
					({ stdout }) => ({ code: 0, answer: JSON.parse(stdout) }),
					(e: { code: number; stdout: string }) => ({ code: e.code, answer: JSON.parse(e.stdout) }),
				),
			),
		);
		const written = runs.filter((r) => r.code === 0);
		for (const r of runs.filter((r) => r.code !== 0)) expect(["busy", "fileChanged"]).toContain(r.answer.error.code);
		expect(written.length).toBe(N);
		const file = tasksOf(vault);
		const journal = JSON.parse(readFileSync(join(vault, "Jarvis", "journal.json"), "utf8"));
		for (const r of written) {
			const title = r.answer.items[0].steps[0].after.title as string;
			expect(file.split("\n").filter((line) => line === `- [ ] ${title}`)).toHaveLength(1);
			expect(journal.packs.map((p: { id: string }) => p.id)).toContain(r.answer.pack);
		}
		expect(journal.packs).toHaveLength(written.length);
		expect(existsSync(join(vault, "Jarvis", ".lock"))).toBe(false);
	});

	it("a held lock makes a write wait, then answer busy; a dry run and a read go on and create nothing", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		mkdirSync(join(vault, "Jarvis"));
		const lock = join(vault, "Jarvis", ".lock");
		writeFileSync(lock, JSON.stringify({ pid: process.pid, host: "this", at: Date.now(), token: "held" }));
		const before = snapshotOf(vault);
		expect((await run(vault, ["inbox"])).code).toBe(0);
		expect((await run(vault, ["add", "Waits", "--dry-run"])).code).toBe(0);
		const busy = await run(vault, ["add", "Waits"], undefined, { lockWait: 300 });
		expect(busy.answer.error).toMatchObject({ code: "busy", message: expect.stringContaining("another run") });
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("a stale lock (its run is gone) is taken over", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		mkdirSync(join(vault, "Jarvis"));
		writeFileSync(join(vault, "Jarvis", ".lock"), JSON.stringify({ pid: 1, host: "elsewhere", at: Date.now() - 10 * 60_000, token: "old" }));
		const { code } = await run(vault, ["add", "After a crash"], undefined, { lockWait: 300 });
		expect(code).toBe(0);
		expect(tasksOf(vault)).toContain("- [ ] After a crash\n");
		expect(existsSync(join(vault, "Jarvis", ".lock"))).toBe(false);
	});

	it("reads and dry runs create no folder", async () => {
		const vault = makeVault({ tasks: WRITE_TASKS });
		await run(vault, ["all"]);
		await run(vault, ["add", "x", "--dry-run"]);
		await run(vault, ["meta", "sync", "--dry-run"]);
		expect(existsSync(join(vault, "Jarvis"))).toBe(false);
	});
});
