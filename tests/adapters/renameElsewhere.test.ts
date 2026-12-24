import { describe, expect, it } from "vitest";
import type { MenuFrom, RenameStart } from "../../obsidian/ui/engine/port";
import { corePortOver } from "./standCore";

const NOW = new Date(2026, 9, 30, 14, 20);

const FILE = `## Inbox

- [ ] Task
	- note
- [ ] Parent
	- [ ] Step
	- [ ] Next

## Now

## Soon

## Backlog

## Done
`;

/** `title` renamed to `to` (its draft set by `set`), the file changed elsewhere by `change` while the field is open; the file's lines after. */
async function renamed(title: string, to: string, change: (text: string) => string, set: (start: RenameStart) => Partial<RenameStart["draft"]> = () => ({}), from: MenuFrom = "list") {
	const { port, file } = await corePortOver(FILE, NOW, 0, { labels: [{ name: "Fast", color: "red", titlePrefix: "" }] });
	const id = Object.entries(port.read(0).cards).find(([, card]) => card.title === title)![0];
	const start = port.rename(id, from, 0);
	file.replace(change(file.text!));
	port.read(0);
	await port.commit(start.field, to, { ...start.draft, ...set(start) }, false).write;
	const lines = () => file.text!.split("\n").filter((line) => line.trim() !== "" && !line.startsWith("## "));
	return { lines: lines(), text: file.text!, port, file };
}

const PARENT = ["- [ ] Parent", "\t- [ ] Step", "\t- [ ] Next"];

describe("a task renamed while its line changes elsewhere", () => {
	it("gets its new title and keeps the label, date and list the other device gave it", async () => {
		const { lines } = await renamed("Task", "Typed", (text) => text.replace("- [ ] Task\n", "- [/] Task #label/Fast 🗂️ Home\n"));
		expect(lines.slice(0, 2)).toEqual(["- [/] Typed 🗂️ Home #label/Fast", "\t- note"]);
	});

	it("on the full screen the same", async () => {
		const { lines } = await renamed("Task", "Typed", (text) => text.replace("- [ ] Task\n", "- [/] Task\n"), undefined, "full");
		expect(lines[0]).toBe("- [/] Typed");
	});

	it("a date given elsewhere stays", async () => {
		const { lines } = await renamed("Task", "Typed", (text) => text.replace("- [ ] Task\n", "- [ ] Task 📅 2026-10-30\n"));
		expect(lines).toEqual([...PARENT, "- [ ] Typed 📅 2026-10-30", "\t- note"]);
	});

	it("moved to another list, gets its new title there", async () => {
		const { text } = await renamed("Task", "Typed", (t) => t.replace("- [ ] Task\n\t- note\n", "").replace("## Backlog\n", "## Backlog\n\n- [ ] Task\n\t- note\n"));
		expect(text).toMatch(/## Backlog\n\n- \[ \] Typed\n\t- note\n/);
		expect(text).not.toContain("] Task");
	});

	it("done elsewhere, it is renamed in Done and stays done", async () => {
		const { text } = await renamed("Task", "Typed", (t) => t.replace("- [ ] Task\n\t- note\n", "").replace("## Done\n", "## Done\n\n- [x] Task ✅ 2026-10-30\n\t- note\n"));
		expect(text).toMatch(/## Done\n\n- \[x\] Typed ✅ 2026-10-30/);
	});

	it("given another title elsewhere, stays as it is there: the typed one is a new task", async () => {
		const { lines } = await renamed("Task", "Typed", (text) => text.replace("] Task", "] Theirs"));
		expect(lines).toEqual(["- [ ] Theirs", "\t- note", ...PARENT, "- [ ] Typed"]);
	});

	it("a subtask given another title elsewhere: the typed one is a new subtask beside it", async () => {
		const { lines } = await renamed("Step", "Typed", (text) => text.replace("] Step", "] Theirs"));
		expect(lines).toEqual(["- [ ] Task", "\t- note", "- [ ] Parent", "\t- [ ] Theirs", "\t- [ ] Next", "\t- [ ] Typed"]);
	});

	it("gone from the file, the typed title is a new task", async () => {
		const { lines } = await renamed("Task", "Typed", (text) => text.replace("- [ ] Task\n\t- note\n", ""));
		expect(lines).toEqual([...PARENT, "- [ ] Typed"]);
	});

	it("with nothing typed, leaves the other device's file alone, gone or changed", async () => {
		for (const [from, to] of [["- [ ] Task\n\t- note\n", ""], ["] Task", "] Theirs"]] as const) {
			const { text } = await renamed("Task", "Task", (t) => t.replace(from, to));
			expect(text).toBe(FILE.replace(from, to));
		}
	});

	it("notes typed go under the ones written elsewhere", async () => {
		const { lines } = await renamed("Task", "Task", (text) => text.replace("\t- note\n", "\t- note\n\t- theirs\n"), () => ({ descriptionLine: "- note\n- mine" }));
		expect(lines.slice(0, 4)).toEqual(["- [ ] Task", "\t- note", "\t- theirs", "\t- mine"]);
	});

	it("is one step to take back", async () => {
		const { port, file } = await renamed("Task", "Typed", (text) => text.replace("- [ ] Task", "- [/] Task"));
		await port.undo();
		expect(file.text).toBe(FILE.replace("- [ ] Task", "- [/] Task"));
	});
});

describe("a subtask typed under a filter while its task is removed elsewhere", () => {
	for (const stack of [true, false])
		for (const redrawn of [true, false])
			it(`${stack ? "in the calendar menu's stack" : "in a list"}, ${redrawn ? "the screen redrawn since" : "saved at once"}, becomes a task of the filter's project, so it stays on the screen`, async () => {
				const { port, file } = await corePortOver(`${FILE.replace("] Parent", "] Parent 🗂️ Home")}\n## Projects\n\n- Home\n`, NOW);
				port.setContext({ node: "project:Home", project: "Home" });
				const id = Object.entries(port.read(0).cards).find(([, card]) => card.title === "Parent")![0];
				const field = port.entryAt({ at: { list: "inbox", before: null, dayOffset: 0, under: id }, renaming: null, stack });
				const draft = port.entryDraft(field);
				file.replace(file.text!.replace(/- \[ \] Parent.*\n(\t.*\n)*/, ""));
				if (redrawn) {
					await new Promise((resolve) => setTimeout(resolve, 5));
					port.read(0);
					port.entryBar(field, draft, "Typed");
				}
				await port.commit(field, "Typed", draft, false).write;
				expect(file.text).toContain("\n- [ ] Typed 🗂️ Home\n");
			});
});
