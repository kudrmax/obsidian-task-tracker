import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, run } from "./vault";

/** `history`, `done` and `--history` (Jarvis spec, «History»): read from a vault's git history built here, of invented tasks. */

const FILE = "TODOs Tasks.md";
const NOW = new Date(2026, 10, 13, 10, 0);
const at = (day: number) => new Date(2026, 10, day, 12, 0);
const file = (...lines: string[]) => `${lines.join("\n")}\n`;

const V1 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Old chore", "", "## Soon", "", "- [ ] Call mom 📅 2026-11-11", "", "## Backlog", "", "## Done", "");
const V2 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Old chore", "- [ ] Call mom 📅 2026-11-11", "- [ ] Pay rent ⏰ 2026-11-11 15:00-16:00", "", "## Soon", "", "## Backlog", "", "## Done", "");
const V3 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Call mom 📅 2026-11-12", "- [ ] Pay rent 📅 2026-11-12", "", "## Soon", "", "## Backlog", "", "## Done", "", "- [x] Old chore");
const STORED = file("## Inbox", "", "- [ ] Fix the bike", "", "## Now", "", "- [ ] Call mom 📅 2026-11-13", "", "## Soon", "", "## Backlog", "", "- [ ] New idea", "", "## Done", "", "- [x] Pay rent 📅 2026-11-12", "- [x] Old chore");

function git(vault: string, args: readonly string[], when?: Date): void {
	const date = when === undefined ? {} : { GIT_AUTHOR_DATE: when.toISOString(), GIT_COMMITTER_DATE: when.toISOString() };
	execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: vault, env: { ...process.env, ...date }, stdio: "ignore" });
}

/** A vault backed up at noon on 10, 11 and 12 November, the file changed by hand since. */
function backedUp(history = true): string {
	const vault = makeVault({ tasks: STORED });
	if (!history) return vault;
	git(vault, ["init", "-q"]);
	for (const [day, text] of [[10, V1], [11, V2], [12, V3]] as const) {
		writeFileSync(join(vault, FILE), text);
		git(vault, ["add", FILE]);
		git(vault, ["commit", "-q", "-m", "backup"], at(day));
	}
	writeFileSync(join(vault, FILE), STORED);
	return vault;
}

/** A vault of tasks that changed places between the backups of 10, 11 and 12 November, and once more by hand since. */
function movedAround(): string {
	const lists = (now: string[], soon: string[], backlog: string[]) => file("## Inbox", "", "## Now", "", ...now, "", "## Soon", "", ...soon, "", "## Backlog", "", ...backlog, "", "## Done", "");
	const stored = lists(["- [ ] Old dream"], ["- [ ] Dentist 📅 2026-11-12"], ["- [ ] Learn piano", "- [ ] Fix tap"]);
	const vault = makeVault({ tasks: stored });
	git(vault, ["init", "-q"]);
	const versions = [
		lists(["- [ ] Fix tap"], ["- [ ] Learn piano", "- [ ] Dentist 📅 2026-11-12"], ["- [ ] Old dream"]),
		lists([], ["- [ ] Fix tap", "- [ ] Old dream", "- [ ] Dentist 📅 2026-11-12"], ["- [ ] Learn piano"]),
		lists([], ["- [ ] Old dream", "- [ ] Dentist 📅 2026-11-12"], ["- [ ] Learn piano", "- [ ] Fix tap"]),
	];
	versions.forEach((text, i) => {
		writeFileSync(join(vault, FILE), text);
		git(vault, ["add", FILE]);
		git(vault, ["commit", "-q", "-m", "backup"], at(10 + i));
	});
	writeFileSync(join(vault, FILE), stored);
	return vault;
}

/** A vault whose tasks file was backed up as `versions` say (the day of November, at noon), and stands as `stored`. */
function versioned(versions: readonly (readonly [number, string])[], stored: string): string {
	const vault = makeVault({ tasks: stored });
	git(vault, ["init", "-q"]);
	for (const [day, text] of versions) {
		writeFileSync(join(vault, FILE), text);
		git(vault, ["add", FILE]);
		git(vault, ["commit", "-q", "--allow-empty", "-m", "backup"], at(day));
	}
	writeFileSync(join(vault, FILE), stored);
	return vault;
}

const lists = (now: string[], soon: string[], backlog: string[]) => file("## Inbox", "", "## Now", "", ...now, "", "## Soon", "", ...soon, "", "## Backlog", "", ...backlog, "", "## Done", "");
const historyOf = async (vault: string, title: string, command = ["all", "--history"]) => {
	const answer = (await run(vault, command, NOW)).answer;
	const tasks: (Wired & { subtasks?: Wired[] })[] = answer.tasks;
	return tasks.flatMap((t) => [t, ...(t.subtasks ?? [])]).find((t) => t.title === title)!.history as Record<string, any>;
};

const MS = 30_000;
type Wired = { readonly ref: string; readonly title: string; readonly history?: Record<string, unknown> | null };

describe("history", () => {
	it("answers since, the days carried over, a passed time and the close, bounded by two backups", { timeout: MS }, async () => {
		const vault = backedUp();
		const all = (await run(vault, ["all", "--brief", "--history"], NOW)).answer;
		expect(all.historySource).toEqual({ from: "2026-11-10T12:00", to: "2026-11-12T12:00", versions: 3, days: 60 });
		const call = all.tasks.find((t: Wired) => t.title === "Call mom");
		expect(call.history).toMatchObject({ since: { after: null, by: "2026-11-10T12:00" }, rolled: 2, rolledDays: ["2026-11-11", "2026-11-12"], slotPassed: 0, closed: null, firstPlanned: "2026-11-11" });
		expect(all.tasks.find((t: Wired) => t.title === "New idea").history.since).toEqual({ after: "2026-11-12T12:00", by: null });
		const one = (await run(vault, ["history", call.ref], NOW)).answer;
		expect(one).toMatchObject({ task: { ref: call.ref, title: "Call mom", status: "open" }, history: { rolled: 2 }, source: { versions: 3 } });
		const task = (await run(vault, ["task", call.ref, "--history"], NOW)).answer;
		expect(task.task.history.rolled).toBe(2);
		expect((await run(vault, ["all", "--brief"], NOW)).answer.tasks[0].history).toBeUndefined();
	});

	it("done: the closed tasks newest first with when each closed; --since leaves out the older", { timeout: MS }, async () => {
		const vault = backedUp();
		const done = (await run(vault, ["done"], NOW)).answer;
		expect(done.tasks.map((t: { title: string; closed: unknown }) => [t.title, t.closed])).toEqual([
			["Pay rent", { after: "2026-11-12T12:00", by: null }],
			["Old chore", { after: "2026-11-11T12:00", by: "2026-11-12T12:00" }],
		]);
		expect(done).toMatchObject({ more: 0, unknown: 0 });
		const since = (await run(vault, ["done", "--since", "2026-11-13"], NOW)).answer;
		expect(since.tasks.map((t: { title: string }) => t.title)).toEqual(["Pay rent"]);
		expect((await run(vault, ["done", "--limit", "1"], NOW)).answer).toMatchObject({ more: 1 });
		expect((await run(vault, ["done", "--limit", "0"], NOW)).answer.error.code).toBe("badArgument");
	});

	it("without a git history: null, and says why; a close before the window is counted apart", { timeout: MS }, async () => {
		const vault = backedUp(false);
		const all = (await run(vault, ["all", "--history"], NOW)).answer;
		expect(all.historySource).toMatchObject({ versions: 0 });
		expect(all.historySource.none).toContain("git");
		expect(all.tasks[0].history).toBeUndefined();
		const one = (await run(vault, ["history", all.tasks[0].ref], NOW)).answer;
		expect(one.history).toBeNull();
		expect(one.note).toContain("git");
		expect((await run(vault, ["done"], NOW)).answer).toMatchObject({ tasks: [], unknown: 2 });
		expect((await run(vault, ["history", all.tasks[0].ref, "--days", "0"], NOW)).answer.error.code).toBe("badArgument");
	});

	it("the day a closed task's line says comes before git, with or without it (#95)", { timeout: MS }, async () => {
		const vault = makeVault({ tasks: STORED.replace("- [x] Old chore", "- [x] Old chore ✅ 2026-11-12") });
		const done = (await run(vault, ["done"], NOW)).answer;
		expect(done).toMatchObject({ unknown: 1, tasks: [{ title: "Old chore", closedOn: "2026-11-12", closed: { after: "2026-11-12T00:00", by: "2026-11-12T23:59" } }] });
		const one = (await run(vault, ["history", done.tasks[0].ref], NOW)).answer;
		expect(one.history).toMatchObject({ closedOn: "2026-11-12", closed: { after: "2026-11-12T00:00", by: "2026-11-12T23:59" } });
		expect(one.note).toBeUndefined();
		expect((await run(vault, ["task", done.tasks[0].ref], NOW)).answer.task.closedOn).toBe("2026-11-12");
	});

	it("review: a week's closes, additions, moves and stuck tasks, the same numbers every run", { timeout: MS }, async () => {
		const vault = backedUp();
		const review = (await run(vault, ["review"], NOW)).answer;
		expect(review.window).toEqual({ from: "2026-11-07", to: "2026-11-13", days: 7 });
		expect(review.note).toBeUndefined();
		expect(review.closed).toMatchObject({ done: 2, wontDo: 0, unknownDay: 0, byProject: [{ name: "no project", done: 2, wontDo: 0 }], more: 0 });
		expect(review.closed.tasks.map((t: { title: string; closedOn: string }) => [t.title, t.closedOn])).toEqual([
			["Pay rent", "2026-11-13"],
			["Old chore", "2026-11-12"],
		]);
		expect(review.added).toMatchObject({ count: 2, from: { today: 1, backlog: 1 }, stillOpen: 1, closed: 1 });
		expect(review.added.tasks.map((t: { title: string; addedOn: string; from: string }) => [t.title, t.addedOn, t.from])).toEqual([
			["New idea", "2026-11-13", "backlog"],
			["Pay rent", "2026-11-11", "today"],
		]);
		expect(review.moves).toMatchObject({ carried: 4, postponed: 0 });
		expect(review.moves.tasks[0]).toMatchObject({ title: "Call mom", carried: 2, postponed: 0, movesEver: 2 });
		expect(review.stuck.tasks).toEqual([]);
		expect((await run(vault, ["review"], NOW)).answer).toEqual(review);
		expect((await run(vault, ["review", "--days", "1"], NOW)).answer.closed.tasks.map((t: { title: string }) => t.title)).toEqual(["Pay rent"]);
		expect((await run(vault, ["review", "--days", "0"], NOW)).answer.error.code).toBe("badArgument");
	});

	it("review: Soon's tasks unchanged since before the window are stuck, longest first, never one waiting in Decide later; a day moved further is postponed", { timeout: MS }, async () => {
		const vault = makeVault({ tasks: "" });
		git(vault, ["init", "-q"]);
		const soon = (...tasks: string[]) => file("## Inbox", "", "## Now", "", "## Soon", "", ...tasks, "- [ ] Put off 🤔 60 📅 2026-12-10", "", "## Backlog", "", "## Done", "");
		for (const [when, text] of [
			[new Date(2026, 9, 20, 12), soon("- [ ] Learn Spanish", "- [ ] Sell the sofa", "- [ ] Book dentist 📅 2026-11-20")],
			[new Date(2026, 10, 1, 12), soon("- [ ] Learn Spanish", "- [ ] Sell the old sofa", "- [ ] Book dentist 📅 2026-11-20")],
			[new Date(2026, 10, 12, 12), soon("- [ ] Learn Spanish", "- [ ] Sell the old sofa", "- [ ] Fresh one", "- [ ] Book dentist 📅 2026-11-27")],
		] as const) {
			writeFileSync(join(vault, FILE), text);
			git(vault, ["add", FILE]);
			git(vault, ["commit", "-q", "-m", "backup"], when);
		}
		const review = (await run(vault, ["review"], NOW)).answer;
		expect(review.moves.tasks).toEqual([expect.objectContaining({ title: "Book dentist", carried: 0, postponed: 1 })]);
		expect(review.note).toContain("none from 2026-11-01T12:00 to 2026-11-12T12:00");
		const stuck = review.stuck;
		expect(stuck.tasks.map((t: Record<string, unknown>) => [t.title, t.list, t.unchangedSince, t.unchangedDays, t.atLeast])).toEqual([
			["Learn Spanish", "soon", undefined, 24, true],
			["Sell the old sofa", "soon", "2026-11-01", 12, undefined],
		]);
	});

	it("the path: since when a task is where it is, where it lay before, later or sooner, a day that came", { timeout: MS }, async () => {
		const vault = movedAround();
		const backlog = (await run(vault, ["backlog", "--brief", "--history"], NOW)).answer;
		expect(backlog.historySource).toMatchObject({ versions: 3 });
		const [piano, tap] = backlog.sections.flatMap((s: { tasks: Wired[] }) => s.tasks);
		expect(piano.history).toMatchObject({
			since: { after: null, by: "2026-11-10T12:00" },
			inPlace: { since: { after: "2026-11-10T12:00", by: "2026-11-11T12:00" }, days: 2 },
			path: [
				{ place: "soon", from: { after: null, by: "2026-11-10T12:00" } },
				{ place: "backlog", from: { after: "2026-11-10T12:00", by: "2026-11-11T12:00" }, moved: "later" },
			],
			later: 1,
			sooner: 0,
		});
		expect(piano.history!.inPlace).not.toHaveProperty("atLeast");
		expect(tap.history).toMatchObject({ inPlace: { days: 1 }, later: 2, path: [{ place: "today" }, { place: "soon", moved: "later" }, { place: "backlog", moved: "later" }] });
		const today = (await run(vault, ["today", "--brief", "--history"], NOW)).answer;
		const [dream, dentist] = ["Old dream", "Dentist"].map((title) => today.list.sections.flatMap((s: { tasks: Wired[] }) => s.tasks).find((t: Wired) => t.title === title));
		expect(dream.history).toMatchObject({ inPlace: { since: { after: "2026-11-12T12:00", by: null }, days: 0 }, sooner: 2, path: [{ place: "backlog" }, { place: "soon", moved: "sooner" }, { place: "today", moved: "sooner" }] });
		expect(dentist.history.path).toEqual([
			{ place: "day", date: "2026-11-12", from: { after: null, by: "2026-11-10T12:00" } },
			{ place: "today", from: { after: "2026-11-12T00:00", by: "2026-11-12T23:59" }, how: "dayCame" },
		]);
		expect(dentist.history).toMatchObject({ later: 0, sooner: 0, inPlace: { days: 1 } });
		const first = (await run(vault, ["history", dentist.ref], NOW)).answer.history.path[0];
		expect(first.from.after).toBeNull();
		for (const command of [["soon"], ["inbox"], ["day", "today"], ["week", "this"], ["search", "piano"]]) expect((await run(vault, [...command, "--history"], NOW)).answer.historySource, command[0]).toMatchObject({ versions: 3 });
	});

	it("review: the tasks sliding away and the tasks pulled closer", { timeout: MS }, async () => {
		const review = (await run(movedAround(), ["review"], NOW)).answer;
		expect(review.drifting).toMatchObject({ more: 0, tasks: [{ title: "Fix tap", place: "backlog", later: 2, lists: 2, inPlace: { days: 1 }, path: [{ place: "today" }, { place: "soon" }, { place: "backlog" }] }] });
		expect(review.drifting.tasks).toHaveLength(1);
		expect(review.raised.tasks.map((t: Record<string, unknown>) => [t.title, t.from, t.to, t.on])).toEqual([
			["Old dream", { place: "soon" }, { place: "today" }, "2026-11-13"],
			["Old dream", { place: "backlog" }, { place: "soon" }, "2026-11-11"],
		]);
	});

	it("a repeating task's day moving on is its next occurrence: no move, never sliding away", { timeout: MS }, async () => {
		const gym = (day: number) => lists([], [`- [ ] Gym 🔁 every day 📅 2026-11-${day}`], []);
		const vault = versioned([[10, gym(10)], [11, gym(12)], [12, gym(13)]], gym(14));
		expect(await historyOf(vault, "Gym")).toMatchObject({ later: 0, sooner: 0, postponed: 0, path: [{ place: "day", date: "2026-11-14" }] });
		expect((await run(vault, ["review"], NOW)).answer.drifting.tasks).toEqual([]);
	});

	it("a day that came counts from that day, whatever the backups; a gap between backups makes the days a lower bound", { timeout: MS }, async () => {
		const vault = versioned([[9, lists([], ["- [ ] Visa 📅 2026-11-10", "- [ ] Taxes"], [])]], lists([], ["- [ ] Visa 📅 2026-11-10"], ["- [ ] Taxes"]));
		expect((await historyOf(vault, "Visa")).inPlace).toEqual({ since: { after: "2026-11-10T00:00", by: "2026-11-10T23:59" }, days: 3 });
		expect((await historyOf(vault, "Taxes")).inPlace).toEqual({ since: { after: "2026-11-09T12:00", by: null }, days: 0, atLeast: true });
	});

	it("a far day against a list: a task dated months ahead pulled into Soon came sooner; a step's path is its task's", { timeout: MS }, async () => {
		const before = lists([], ["- [ ] Trip 📅 2027-03-10"], ["- [ ] Big"]);
		const vault = versioned([[3, before], [12, lists([], ["- [ ] Trip"], ["- [ ] Big", "\t- [ ] Step"])]], lists([], ["- [ ] Trip"], ["- [ ] Big", "\t- [ ] Step"]));
		expect((await historyOf(vault, "Trip")).path).toMatchObject([{ place: "day", date: "2027-03-10" }, { place: "soon", moved: "sooner" }]);
		const all = (await run(vault, ["all"], NOW)).answer.tasks as { title: string; subtasks?: Wired[] }[];
		const step = (await run(vault, ["history", all.find((t) => t.title === "Big")!.subtasks![0].ref], NOW)).answer.history;
		expect(step).toMatchObject({ since: { after: "2026-11-03T12:00" }, inPlace: { since: { after: null }, atLeast: true, days: 10 }, path: [{ place: "backlog" }] });
	});

	it("only a time passed and the due day is ahead: the task stays on its due day", { timeout: MS }, async () => {
		const text = lists([], ["- [ ] Call ⏰ 2026-11-10 10:00-11:00 📅 2026-11-20"], []);
		const vault = versioned([[9, text], [11, text]], lists([], ["- [ ] Call 📅 2026-11-20"], []));
		expect(await historyOf(vault, "Call")).toMatchObject({ later: 0 });
		expect((await historyOf(vault, "Call")).path.at(-1)).toMatchObject({ place: "day", date: "2026-11-20", how: "timePassed" });
		expect((await historyOf(vault, "Call")).path.at(-1)).not.toHaveProperty("moved");
	});

	it("review: a repeating task's new close is counted once, not again for its old undated line", { timeout: MS }, async () => {
		const vault = makeVault({ tasks: "" });
		git(vault, ["init", "-q"]);
		const tasks = (now: string[], done: string[]) => file("## Inbox", "", "## Now", "", ...now, "", "## Soon", "", "## Backlog", "", "## Done", "", ...done);
		for (const [when, text] of [
			[new Date(2026, 9, 20, 12), tasks([], ["- [x] Water plants"])],
			[new Date(2026, 10, 12, 12), tasks(["- [ ] Water plants 📅 2026-11-13"], ["- [x] Water plants"])],
		] as const) {
			writeFileSync(join(vault, FILE), text);
			git(vault, ["add", FILE]);
			git(vault, ["commit", "-q", "-m", "backup"], when);
		}
		writeFileSync(join(vault, FILE), tasks([], ["- [x] Water plants 📅 2026-11-13 ✅ 2026-11-13", "- [x] Water plants"]));
		const closed = (await run(vault, ["review"], NOW)).answer.closed;
		expect(closed).toMatchObject({ done: 1 });
		expect(closed.tasks.map((t: { title: string; closedOn: string }) => [t.title, t.closedOn])).toEqual([["Water plants", "2026-11-13"]]);
	});
});

