import { describe, expect, it } from "vitest";
import { TaskHistories } from "../../core/application/taskHistory";
import { TaskRules } from "../../core/application/TaskRules";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";

/** The tasks' histories over saved versions (Jarvis spec, «History»): invented tasks, four days of backups. */

const NOW = new Date(2026, 10, 13, 10, 0);
const at = (day: number) => new Date(2026, 10, day, 12, 0);
const file = (...lines: string[]) => `${lines.join("\n")}\n`;

const V1 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Old chore", "", "## Soon", "", "- [ ] Call mom 📅 2026-11-11", "", "## Backlog", "", "## Done", "");
const V2 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Old chore", "- [ ] Call mom 📅 2026-11-11", "- [ ] Pay rent ⏰ 2026-11-11 15:00-16:00", "", "## Soon", "", "## Backlog", "", "## Done", "");
const V3 = file("## Inbox", "", "- [ ] Fix bike", "", "## Now", "", "- [ ] Call mom 📅 2026-11-12", "- [ ] Pay rent 📅 2026-11-12", "", "## Soon", "", "## Backlog", "", "## Done", "", "- [x] Old chore");
const STORED = file("## Inbox", "", "- [ ] Fix the bike", "", "## Now", "", "- [ ] Call mom 📅 2026-11-13", "", "## Soon", "", "## Backlog", "", "- [ ] New idea", "", "## Done", "", "- [x] Pay rent 📅 2026-11-12", "- [x] Old chore");

function histories(versions = [{ at: at(10), text: V1 }, { at: at(11), text: V2 }, { at: at(12), text: V3 }]) {
	const byLine = new TaskHistories(new TaskRules(new FakeSettingsStore(), { now: () => NOW })).histories(versions, { at: NOW, text: STORED });
	const lines = STORED.split("\n");
	return (title: string) => byLine.get(lines.findIndex((line) => line.includes(title)));
}

describe("TaskHistories", () => {
	it("pairs a task through a move to Now, a rolled date and an edit in place: since the first version, at least", () => {
		const of = histories();
		expect(of("Fix the bike")).toMatchObject({ since: { after: null, by: at(10) }, rolledDays: [], closed: null, firstPlanned: null });
		expect(of("Call mom")).toMatchObject({ since: { after: null, by: at(10) }, rolledDays: ["2026-11-11", "2026-11-12"], slotPassed: 0, firstPlanned: "2026-11-11" });
	});

	it("bounds a task that came later between two versions, and one only on disk after the last backup", () => {
		const of = histories();
		expect(of("Pay rent")?.since).toEqual({ after: at(10), by: at(11) });
		expect(of("New idea")?.since).toEqual({ after: at(12), by: null });
	});

	it("counts a time that passed undone, and when a task was closed", () => {
		const of = histories();
		expect(of("Pay rent")).toMatchObject({ slotPassed: 1, rolledDays: ["2026-11-11"], closed: { after: at(12), by: null }, firstPlanned: "2026-11-11" });
		expect(of("Old chore")).toMatchObject({ closed: { after: at(11), by: at(12) }, rolledDays: ["2026-11-10"] });
	});

	it("a repeated version changes nothing; with no versions every task starts in the file as it stands", () => {
		const twice = histories([{ at: at(10), text: V1 }, { at: at(10.5), text: V1 }, { at: at(11), text: V2 }, { at: at(12), text: V3 }]);
		expect(twice("Call mom")?.rolledDays).toEqual(["2026-11-11", "2026-11-12"]);
		const none = histories([]);
		expect(none("Call mom")?.since).toEqual({ after: null, by: null });
	});
});
