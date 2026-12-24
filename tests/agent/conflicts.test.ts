import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, run, snapshotOf } from "./vault";

const NOW = new Date(2026, 10, 30, 15, 0);
const FILE = "TODOs Tasks.md";
const copyName = (device: string, stamp: string) => `TODOs Tasks (Conflicted copy ${device} ${stamp}).md`;

const file = (...lines: string[]) => `${lines.join("\n")}\n`;

const BASE = file(
	"## Inbox",
	"",
	"- [ ] Idea",
	"",
	"## Now",
	"",
	"- [ ] Позвонить бабушке",
	"",
	"## Soon",
	"",
	"- [ ] Plan trip",
	"- [ ] Fix bike",
	"\t- [ ] Buy tube",
	"",
	"## Backlog",
	"",
	"## Done",
	"",
	"- [x] Old",
);

const OLDER = BASE.replace("- [ ] Idea\n", "");

const NOW_FILE = file(
	"## Inbox",
	"",
	"- [ ] Idea",
	"- [ ] New on the Mac",
	"",
	"## Now",
	"",
	"- [ ] Plan trip",
	"",
	"## Soon",
	"",
	"- [ ] Позвонить бабушке 📅 2026-12-01",
	"- [ ] Fix bike",
	"\t- [ ] Buy tube",
	"",
	"## Backlog",
	"",
	"## Done",
	"",
	"- [x] Old",
);

const DONE_ON_PHONE = BASE.replace("- [ ] Fix bike\n\t- [ ] Buy tube\n", "").replace("## Done\n\n", "## Done\n\n- [x] Fix bike\n\t- [ ] Buy tube\n");
const CALLED_ON_MAC = BASE.replace("- [ ] Позвонить бабушке\n", "").replace("## Done\n\n", "## Done\n\n- [x] Позвонить бабушке\n");

function git(vault: string, args: readonly string[], at?: Date): void {
	const date = at === undefined ? {} : { GIT_AUTHOR_DATE: at.toISOString(), GIT_COMMITTER_DATE: at.toISOString() };
	execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: vault, env: { ...process.env, ...date }, stdio: "ignore" });
}

function saved(vault: string, text: string, at: Date): void {
	writeFileSync(join(vault, FILE), text);
	git(vault, ["add", FILE]);
	git(vault, ["commit", "-q", "-m", "backup"], at);
}

/** Max's vault on 30 November: backups at 01:01, 05:03 and 14:48, and three conflict copies beside the tasks file. */
function vaultWithCopies(history = true, quietUntil?: Date): string {
	const vault = makeVault({ tasks: NOW_FILE });
	if (history) {
		git(vault, ["init", "-q"]);
		saved(vault, OLDER, new Date(2026, 10, 30, 1, 1));
		saved(vault, BASE, new Date(2026, 10, 30, 5, 3));
		if (quietUntil) saved(vault, BASE.replace("- [ ] Idea\n", "- [ ] Idea\n- [ ] Unrelated\n"), quietUntil);
		saved(vault, NOW_FILE, new Date(2026, 10, 30, 14, 48));
	}
	writeFileSync(join(vault, copyName("iphone ", "202611301401")), BASE);
	writeFileSync(join(vault, copyName("iphone ", "202611301201")), DONE_ON_PHONE);
	writeFileSync(join(vault, copyName("work's macbook", "202611301443")), CALLED_ON_MAC);
	writeFileSync(join(vault, "Other (Conflicted copy iphone  202611301401).md"), BASE);
	return vault;
}

const CONFLICTS_MS = 30_000;

describe("conflicts", () => {
	it("answers each copy of the tasks file, oldest first, with its base and its changes sorted to apply and to ask", { timeout: CONFLICTS_MS }, async () => {
		const { answer, code } = await run(vaultWithCopies(), ["conflicts"], NOW);
		expect(code).toBe(0);
		expect(answer.tasksFile).toBe(FILE);
		expect(answer.copies.map((c: any) => [c.file, c.device, c.at, c.base, c.stale, c.apply.length, c.ask.length])).toEqual([
			[copyName("iphone ", "202611301201"), "iphone", "2026-11-30T12:01", "2026-11-30T05:03", false, 1, 0],
			[copyName("iphone ", "202611301401"), "iphone", "2026-11-30T14:01", "2026-11-30T05:03", true, 0, 0],
			[copyName("work's macbook", "202611301443"), "work's macbook", "2026-11-30T14:43", "2026-11-30T05:03", false, 0, 1],
		]);
	});

	it("gives each side of a change as task answers it, and the copy's lines to put in", { timeout: CONFLICTS_MS }, async () => {
		const { answer } = await run(vaultWithCopies(), ["conflicts"], NOW);
		const [done] = answer.copies[0].apply;
		expect(done).toMatchObject({
			title: "Fix bike",
			change: "done",
			base: { title: "Fix bike", status: "open", place: "soon" },
			copy: { title: "Fix bike", status: "done", place: "done" },
			now: { title: "Fix bike", status: "open", place: "soon", subtasks: [{ title: "Buy tube" }] },
			lines: ["- [x] Fix bike", "\t- [ ] Buy tube"],
		});
		expect(done.now.ref).toMatch(/^t[0-9a-f]+$/);
		expect(done.base.ref).toBeUndefined();
		expect(done.copy.ref).toBeUndefined();
		expect(answer.copies[0].apply[0]).toHaveProperty("base");
		const [called] = answer.copies[2].ask;
		expect(called).toMatchObject({ title: "Позвонить бабушке", change: "done", copy: { status: "done" }, now: { place: "day", date: "2026-12-01" } });
	});

	it("finds the base past three days when the backups have a gap before the copy (#125)", { timeout: CONFLICTS_MS }, async () => {
		const vault = makeVault({ tasks: NOW_FILE });
		git(vault, ["init", "-q"]);
		saved(vault, BASE, new Date(2026, 10, 23, 14, 29));
		saved(vault, NOW_FILE, new Date(2026, 10, 30, 14, 48));
		writeFileSync(join(vault, copyName("iphone ", "202611301401")), BASE);
		const { answer } = await run(vault, ["conflicts"], NOW);
		expect(answer.copies[0]).toMatchObject({ base: "2026-11-23T14:29", stale: true });
	});

	it("without a history, has no base and asks about every difference from the tasks file", { timeout: CONFLICTS_MS }, async () => {
		const { answer } = await run(vaultWithCopies(false), ["conflicts"], NOW);
		for (const copy of answer.copies) {
			expect(copy).toMatchObject({ base: null, stale: false, apply: [] });
			expect(copy.ask.length).toBeGreaterThan(0);
			for (const change of copy.ask) expect(change.base).toBeNull();
		}
		const added = answer.copies[0].ask.find((c: any) => c.change === "removed");
		expect(added).toMatchObject({ title: "New on the Mac", copy: null, now: { place: "inbox" } });
		expect(added).not.toHaveProperty("lines");
	});

	it("answers no copies when there are none, and leaves the vault as it was", { timeout: CONFLICTS_MS }, async () => {
		expect((await run(makeVault(), ["conflicts"], NOW)).answer).toEqual({ tasksFile: FILE, copies: [] });
		const vault = vaultWithCopies();
		const before = snapshotOf(vault);
		await run(vault, ["conflicts"], NOW);
		expect(snapshotOf(vault)).toEqual(before);
	});

	it("takes no words", async () => {
		expect((await run(makeVault(), ["conflicts", "x"], NOW)).answer.error.code).toBe("badArgument");
	});

	it("says when the tasks file's side of an asked task was saved", { timeout: CONFLICTS_MS }, async () => {
		const { answer } = await run(vaultWithCopies(), ["conflicts"], NOW);
		expect(answer.copies[2].ask[0].nowChangedAt).toBe("2026-11-30T14:48");
		expect(answer.copies[0].apply[0]).not.toHaveProperty("nowChangedAt");
	});

	it("drops a question the tasks file decided later than the copy: the task was still as in the base after the copy's time", { timeout: CONFLICTS_MS }, async () => {
		const { answer } = await run(vaultWithCopies(true, new Date(2026, 10, 30, 14, 45)), ["conflicts"], NOW);
		expect(answer.copies[2]).toMatchObject({ at: "2026-11-30T14:43", apply: [], ask: [] });
		expect(answer.copies[0].apply).toHaveLength(1);
	});

	it("shows the copy's and the base's task with the days and times they had then, not today's", { timeout: CONFLICTS_MS }, async () => {
		const day = (slot: string) => BASE.replace("- [ ] Позвонить бабушке\n", `- [ ] Позвонить бабушке ${slot} 🔁 every 2 days when done\n`);
		const vault = makeVault({ tasks: NOW_FILE });
		git(vault, ["init", "-q"]);
		saved(vault, day("📌 2026-11-28 15:30"), new Date(2026, 10, 28, 9, 0));
		saved(vault, NOW_FILE, new Date(2026, 10, 28, 17, 0));
		writeFileSync(join(vault, copyName("iphone ", "202611281746")), day("📌 2026-11-28 18:00"));
		const { answer } = await run(vault, ["conflicts"], NOW);
		const [change] = answer.copies[0].ask;
		expect(change).toMatchObject({
			title: "Позвонить бабушке",
			change: "moved",
			base: { date: "2026-11-28", time: { start: "15:30" } },
			copy: { date: "2026-11-28", time: { start: "18:00" } },
			now: { place: "day", date: "2026-12-01" },
			nowChangedAt: "2026-11-28T17:00",
		});
	});
});

