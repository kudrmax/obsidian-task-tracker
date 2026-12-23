import { describe, expect, it } from "vitest";
import { normalize } from "../../core/domain/normalize";
import { flatten, TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰", repeat: "🔁", collapsed: "📁", decideLater: "🤔" };
const SECTIONS = { inbox: "Inbox", backlog: "Backlog", now: "Now", soon: "Soon", done: "Done", ungrouped: "No section" };
const T = "2026-12-23";
const LATER = "2026-12-30";

const parse = (text: string) => TaskDocument.parse(text, SECTIONS, M);
const file = (list: string, body: string) => ["Inbox", "Backlog", "Now", "Soon", "Done"].map((name) => `## ${name}\n${name === list ? `\n${body}\n` : ""}`).join("\n");
const settled = (list: string, body: string) => normalize(parse(file(list, body)), T);
const task = (doc: TaskDocument, text: string) => flatten(doc.allTasks()).find((e) => e.task.text === text)!;

describe("the Decide later marker is kept on one shape of task", () => {
	it("an open task of its own with a day, no time, no repeat, outside any section", () => {
		const body = `- [ ] A 🤔 7 📅 ${LATER}`;
		expect(settled("Soon", body).serialize()).toBe(file("Soon", body));
	});

	it("stays when the day comes, and when the day has passed: the task is put off till today", () => {
		for (const day of [T, "2026-12-20"]) {
			const doc = settled("Soon", `- [ ] A 🤔 7 📅 ${day}`);
			expect(task(doc, "A")).toMatchObject({ section: "now", task: { decideLater: 7, dueDate: T } });
		}
	});

	it.each([
		["done", "Soon", `- [x] A 🤔 7 📅 ${LATER}`],
		["given up", "Soon", `- [-] A 🤔 7 📅 ${LATER}`],
		["without a day", "Soon", "- [ ] A 🤔 7"],
		["at a time", "Soon", `- [ ] A 🤔 7 📅 ${LATER} ⏰ ${LATER} 10:00`],
		["repeating", "Soon", `- [ ] A 🤔 7 📅 ${LATER} 🔁 every day`],
		["in a section", "Soon", `#### Evening\n- [ ] A 🤔 7 📅 ${LATER}`],
		["under another task", "Soon", `- [ ] Parent\n\t- [ ] A 🤔 7 📅 ${LATER}`],
		["two levels under", "Soon", `- [ ] Parent\n\t- [ ] Step\n\t\t- [ ] A 🤔 7 📅 ${LATER}`],
	])("goes from a task %s", (_name, list, body) => {
		expect(task(settled(list, body), "A").task.decideLater).toBeNull();
	});
});

/** Whatever a line looks like, the file with the marker settles where the file without it does: it never decides whether or where a task stands. */
describe("the marker never moves or hides a task", () => {
	const lists = ["Inbox", "Backlog", "Now", "Soon", "Done"];
	const days = ["", " 📅 2026-12-20", ` 📅 ${T}`, ` 📅 ${LATER}`];
	const times = ["", " ⏰ 2026-12-20 10:00", ` ⏰ ${T} 10:00`, ` ⏰ ${LATER} 10:00-11:00`];
	const repeats = ["", " 🔁 every day"];
	const places = [(line: string) => line, (line: string) => `#### Evening\n${line}`, (line: string) => `- [ ] Parent\n\t${line}`];
	const without = (text: string) => text.replace(/ 🤔 \d+/gu, "");

	it("in any list, status, day, time, repeat, section and depth", () => {
		for (const list of lists) for (const status of [" ", "/", "x", "-", "?"]) for (const day of days) for (const time of times) for (const repeat of repeats) for (const place of places) {
			const body = place(`- [${status}] A 🤔 7${day}${time}${repeat}`);
			const marked = settled(list, body).serialize();
			expect(without(marked), body).toBe(settled(list, without(body)).serialize());
			expect(normalize(parse(marked), T).serialize(), body).toBe(marked);
		}
	});
});

describe("a repeat belongs to a task of its own", () => {
	it("goes from a subtask at any depth, whatever its status, in every list", () => {
		const body = "- [ ] Parent\n\t- [ ] Step 🔁 every day\n\t\t- [/] Deeper 🔁 every week on Mon";
		for (const list of ["Inbox", "Backlog", "Soon"]) expect(settled(list, body).serialize()).toBe(file(list, "- [ ] Parent\n\t- [ ] Step\n\t\t- [/] Deeper"));
	});
});
