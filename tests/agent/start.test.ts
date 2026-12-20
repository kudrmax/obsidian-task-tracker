import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, run, snapshotOf, T } from "./vault";

/** Every read of a test starts the program over the vault afresh: past vitest's 5 s on a busy machine. */
const READS_MS = 30_000;

/** A vault with Jarvis's memory: profile, now, words, archive, logs of several days (one older than two weeks) and a stray file in log/. */
function vaultWithMemory(): string {
	const vault = makeVault();
	const write = (path: string, text: string) => {
		mkdirSync(join(vault, "Jarvis", path, ".."), { recursive: true });
		writeFileSync(join(vault, "Jarvis", path), text);
	};
	write("profile.md", "# Кто я\n");
	write("now.md", "# Что сейчас\n\n## Результаты\n");
	write("words.md", "# Его слова\n\n- **Хоровуха** · хоровухи — хор, где он пел\n");
	write("archive.md", "# Архив\n");
	write("log/2026-11-17.md", "## 20:00\n- вчера\n");
	write("log/2026-11-10.md", "## 09:00\n- неделю назад\n");
	write("log/2026-10-20.md", "## 09:00\n- давно\n");
	write("log/notes.txt", "not a log");
	write("meta.json", JSON.stringify({ version: 2, tasks: {} }));
	return vault;
}

describe("start", () => {
	it("answers the moment, today and the whole list as today --brief and all --brief give them, in one read", { timeout: READS_MS }, async () => {
		const vault = vaultWithMemory();
		const { answer, code } = await run(vault, ["start"]);
		expect(code).toBe(0);
		const today = (await run(vault, ["today", "--brief"])).answer;
		const all = (await run(vault, ["all", "--brief"])).answer;
		expect(answer.date).toBe(T);
		expect(answer.now).toBe(today.now);
		expect(answer.today).toEqual(today);
		expect(answer.all).toEqual(all);
	});

	it("leaves done out without --done, saying why and what to run; with --done it is done --since -14 --limit 200", { timeout: READS_MS }, async () => {
		const vault = vaultWithMemory();
		const plain = (await run(vault, ["start"])).answer;
		expect(plain.done).toBeNull();
		expect(plain.doneLeftOut).toMatch(/git/);
		expect(plain.doneLeftOut).toContain("done --since -14 --limit 200");
		const withDone = (await run(vault, ["start", "--done"])).answer;
		expect(withDone.done).toEqual((await run(vault, ["done", "--since", "-14", "--limit", "200"])).answer);
		expect(withDone.doneLeftOut).toBeUndefined();
	});

	it("reads Jarvis's memory as text: profile, now, words, archive, the newest log, the earlier logs of two weeks newest first", { timeout: READS_MS }, async () => {
		const { answer } = await run(vaultWithMemory(), ["start"]);
		expect(answer.memory).toEqual({
			folder: true,
			profile: "# Кто я\n",
			now: "# Что сейчас\n\n## Результаты\n",
			words: "# Его слова\n\n- **Хоровуха** · хоровухи — хор, где он пел\n",
			archive: "# Архив\n",
			log: { name: "2026-11-17.md", text: "## 20:00\n- вчера\n" },
			earlierLogs: [{ name: "2026-11-10.md", text: "## 09:00\n- неделю назад\n" }],
		});
	});

	it("answers the newest log however old it is, and nulls for the files Jarvis/ lacks", { timeout: READS_MS }, async () => {
		const vault = makeVault();
		mkdirSync(join(vault, "Jarvis", "log"), { recursive: true });
		writeFileSync(join(vault, "Jarvis", "log", "2026-09-01.md"), "old\n");
		const { answer } = await run(vault, ["start"]);
		expect(answer.memory).toEqual({ folder: true, profile: null, now: null, words: null, archive: null, log: { name: "2026-09-01.md", text: "old\n" }, earlierLogs: [] });
	});

	it("on a vault without Jarvis/ (the first run): the folder is not there, every file null", { timeout: READS_MS }, async () => {
		const { answer, code } = await run(makeVault(), ["start"]);
		expect(code).toBe(0);
		expect(answer.memory).toEqual({ folder: false, profile: null, now: null, words: null, archive: null, log: null, earlierLogs: [] });
		expect(answer.all.tasks.length).toBeGreaterThan(0);
	});

	it("writes nothing: the vault stays byte for byte, Jarvis/ included, with --done too", { timeout: READS_MS }, async () => {
		const vault = vaultWithMemory();
		const before = snapshotOf(vault);
		await run(vault, ["start"]);
		await run(vault, ["start", "--done"]);
		expect(snapshotOf(vault)).toEqual(before);
		const bare = makeVault();
		const bareBefore = snapshotOf(bare);
		await run(bare, ["start"]);
		expect(snapshotOf(bare)).toEqual(bareBefore);
	});

	it("answers near: the open tasks of today, tomorrow and the day after, and Today's list, each whole as task <ref> gives it", { timeout: READS_MS }, async () => {
		const vault = vaultWithMemory();
		const before = snapshotOf(vault);
		const { answer, code } = await run(vault, ["start"]);
		expect(code).toBe(0);
		expect(answer.near.dates).toEqual([T, "2026-11-19", "2026-11-20"]);
		const all = (await run(vault, ["all"])).answer;
		const expected = all.tasks.filter((t: { place: string; date?: string }) => t.place === "today" || (t.date !== undefined && answer.near.dates.includes(t.date)));
		expect(answer.near.tasks.map((t: { ref: string }) => t.ref)).toEqual(expected.map((t: { ref: string }) => t.ref));
		const titles = answer.near.tasks.map((t: { title: string }) => t.title);
		expect(titles).toEqual(expect.arrayContaining(["Standup", "Write report", "Prepare talk", "Water plants"]));
		expect(titles).not.toContain("Saturday thing");
		expect(titles).not.toContain("Undated");
		expect(titles).not.toContain("Someday");
		for (const task of answer.near.tasks) expect(task).toEqual((await run(vault, ["task", task.ref])).answer.task);
		const report = answer.near.tasks.find((t: { title: string }) => t.title === "Write report");
		expect(report.description).toBe("Keep it short.");
		const talk = answer.near.tasks.find((t: { title: string }) => t.title === "Prepare talk");
		expect(talk.subtasks.map((s: { title: string }) => s.title)).toEqual(["Slides", "Book room"]);
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("says in its help that near carries the descriptions and steps", { timeout: READS_MS }, async () => {
		const help = (await run(makeVault(), ["help"])).answer;
		const start = help.commands.find((c: { command: string }) => c.command.startsWith("start"));
		expect(start.answers).toMatch(/near/);
		expect(start.answers).toMatch(/description/);
	});

	it("takes no words and no other option", { timeout: READS_MS }, async () => {
		const vault = makeVault();
		expect((await run(vault, ["start", "now"])).answer).toMatchObject({ error: { code: "badArgument" } });
		expect((await run(vault, ["start", "--history"])).answer).toMatchObject({ error: { code: "badArgument" } });
	});
});
