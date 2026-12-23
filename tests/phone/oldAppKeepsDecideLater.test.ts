import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { markersOf } from "../../core/application/documentText";
import { parseTaskLine } from "../../core/domain/TaskLine";
import { settingsFrom } from "../../core/settings";

/** The app of master 0.4.189 knows no Decide later marker: it must read it as part of the title and keep it and every other field. */

type Door = { call(method: string, args: string, context: string): string };
const sandbox: { TaskCalendarPhone?: Door } = {};
runInNewContext(readFileSync("tests/phone/fixtures/master-0.4.189-phone.js", "utf8"), sandbox);
const oldApp = sandbox.TaskCalendarPhone!;

const SETTINGS = { labels: [{ name: "Fast", color: "red" }] };
const NOW = new Date(2026, 10, 4, 12, 0).getTime();
const LINE = "- [ ] Итоги года 🤔 7 🗂️ Дружба 🗂️ Small talk #label/Fast 📅 2026-11-09";
const FILE = ["## Inbox", "", "## Projects", "", "- Дружба", "\t- Small talk", "", "## Now", "", "- [ ] Call", "", "## Soon", "", LINE, "- [ ] Plain", "", "## Backlog", "", "## Done", ""].join("\n");
const KEY = { section: "soon", index: 0, path: [], raw: LINE };

function run(method: string, ...args: unknown[]): string {
	const answer = JSON.parse(oldApp.call(method, JSON.stringify(args), JSON.stringify({ tasks: FILE, settings: JSON.stringify(SETTINGS), nowMs: NOW })));
	if (!answer.ok) throw new Error(`${method}: ${answer.error.message}`);
	return answer.tasks ?? FILE;
}

const read = (text: string) => parseTaskLine(text.split("\n").find((line) => line.includes("Итоги года"))!, markersOf(settingsFrom(SETTINGS)))!.task;

describe("the app of master 0.4.189 on a task put off", () => {
	it("leaves the line as it is when it reads and tidies the file, and when it writes another task", () => {
		expect(run("tasks.screen", "2026-11-04")).toContain(LINE);
		expect(run("tasks.setStatus", { section: "now", index: 0, path: [], raw: "- [ ] Call" }, "done")).toContain(LINE);
	});

	it.each([
		["gives it a time", "tasks.setSlot", [KEY, { date: "2026-11-09", start: 900, end: null }]],
		["marks it done", "tasks.setStatus", [KEY, "done"]],
		["moves it to Soon", "tasks.moveToSoon", [KEY, "2026-11-04"]],
	] as const)("keeps the marker, the projects and the label when it %s", (_name, method, args) => {
		expect(read(run(method, ...args))).toMatchObject({ text: "Итоги года", decideLater: 7, projects: ["Дружба", "Small talk"], labels: ["Fast"] });
	});
});
