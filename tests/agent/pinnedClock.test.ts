import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clockOf, PINNED_NOW } from "../../agent/compose";

/**
 * The quality gate's scenes happen at a set hour (a café at two, a late night after midnight): `OBSIDIAN_TASK_CALENDAR_NOW`
 * pins the program's clock, through the core's `Clock` port, to one local moment. Unset, the clock is the system's.
 */
describe("the pinned clock", () => {
	it("is the system's when the variable is unset or empty", () => {
		expect(clockOf(undefined)).toBeUndefined();
		expect(clockOf("")).toBeUndefined();
	});

	it("stands still at the local moment it names", () => {
		const clock = clockOf("2026-12-10T01:30")!;
		expect(clock.now()).toEqual(new Date(2026, 11, 10, 1, 30));
		expect(clock.now()).toEqual(clock.now());
	});

	it("refuses anything but a real local moment", () => {
		for (const bad of ["2026-12-10", "2026-12-10T1:30", "2026-02-30T10:00", "2026-12-10T24:00", "tomorrow"]) expect(() => clockOf(bad)).toThrow(PINNED_NOW);
	});

	it("is the program's day and now: before the day's start it is still the evening before", { timeout: 60_000 }, () => {
		const vault = mkdtempSync(join(tmpdir(), "pinned-"));
		mkdirSync(join(vault, ".obsidian/plugins/task-calendar"), { recursive: true });
		writeFileSync(join(vault, ".obsidian/plugins/task-calendar/data.json"), "{}\n");
		writeFileSync(join(vault, "TODOs Tasks.md"), "## Inbox\n\n- [ ] Полить цветы\n");
		const run = (at: string, ...argv: string[]) => JSON.parse(execFileSync("node", ["agent/obsidian-task-calendar.mjs", ...argv, "--vault", vault], { encoding: "utf8", env: { ...process.env, [PINNED_NOW]: at } }));
		expect(run("2026-12-10T01:30", "today", "--brief")).toMatchObject({ date: "2026-12-09", now: "2026-12-10T01:30" });
		expect(run("2026-12-09T14:00", "today", "--brief")).toMatchObject({ date: "2026-12-09", now: "2026-12-09T14:00" });
		expect(() => run("noon", "today")).toThrow();
	});
});
