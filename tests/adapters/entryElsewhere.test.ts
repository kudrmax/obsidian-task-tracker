import { describe, expect, it } from "vitest";
import type { EntryField } from "../../obsidian/ui/engine/port";
import { corePortOver } from "./standCore";

const NOW = new Date(2026, 9, 30, 14, 20);

const FILE = `## Inbox

## Now

- [ ] Above
- [ ] Parent
	- [ ] Step
- [ ] Below

#### Foo
- [ ] Sectioned

## Soon

## Backlog

## Done
`;

const PARENT = "- [ ] Parent\n\t- [ ] Step\n";

/** Two tasks typed one after another at `at`, the file changed elsewhere by `change` while the first is typed; the file's lines after. */
async function typed(at: (port: Awaited<ReturnType<typeof corePortOver>>["port"], id: (title: string) => string) => Partial<EntryField> & Pick<EntryField, "at">, change: (text: string) => string): Promise<readonly string[]> {
	const { port, file } = await corePortOver(FILE, NOW);
	const screen = port.within();
	const id = (title: string) => Object.entries(screen.read(0).cards).find(([, card]) => card.title === title)![0];
	const field = screen.entryAt({ renaming: null, stack: false, ...at(screen as typeof port, id) });
	const draft = screen.entryDraft(field);
	file.replace(change(file.text!));
	const first = screen.commit(field, "First", draft, true);
	await first.write;
	await screen.commit(first.next!, "Second", first.draft, false).write;
	return file.text!.split("\n").filter((line) => line !== "");
}

/** The lines from the one above `First` to `Second`. */
function around(lines: readonly string[]): readonly string[] {
	const first = lines.findIndex((line) => line.includes("First"));
	return lines.slice(first - 1, lines.findIndex((line) => line.includes("Second")) + 1);
}

const DAY = { list: "day", before: null, dayOffset: 0 } as const;

describe("a task typed while the file changes elsewhere", () => {
	it("is written outside any section when its section is gone", async () => {
		const lines = await typed((port) => ({ at: port.listEnd("day", 0)! }), (text) => text.replace("#### Foo\n- [ ] Sectioned\n", ""));
		expect(around(lines)).toEqual(["- [ ] Below", "- [ ] First 📅 2026-10-30", "- [ ] Second 📅 2026-10-30"]);
	});

	it("is written outside any section when its section got another name", async () => {
		const lines = await typed((port) => ({ at: port.listEnd("day", 0)! }), (text) => text.replace("#### Foo", "#### Bar"));
		expect(around(lines)).toEqual(["- [ ] Below", "- [ ] First 📅 2026-10-30", "- [ ] Second 📅 2026-10-30"]);
	});

	it("as a subtask in a list becomes a task when its task is gone, never a subtask of the card above", async () => {
		const lines = await typed((port, id) => ({ at: { ...DAY, under: id("Parent") } }), (text) => text.replace(PARENT, ""));
		expect(around(lines)).toEqual(["- [ ] Above", "- [ ] First 📅 2026-10-30", "- [ ] Second 📅 2026-10-30"]);
	});

	it("as a subtask in a list stays under its task given another title", async () => {
		const lines = await typed((port, id) => ({ at: { ...DAY, under: id("Parent") } }), (text) => text.replace("] Parent", "] Renamed"));
		expect(around(lines)).toEqual(["\t- [ ] Step", "\t- [ ] First", "\t- [ ] Second"]);
	});

	it("as a subtask in its task's stack goes under it when its line changed", async () => {
		const lines = await typed((port, id) => ({ at: { ...DAY, under: id("Parent") }, stack: true }), (text) => text.replace("] Parent", "] Parent 📅 2026-10-29"));
		expect(around(lines)).toEqual(["\t- [ ] Step", "\t- [ ] First", "\t- [ ] Second"]);
	});

	it("as a subtask in its task's stack goes to Inbox when its task is gone", async () => {
		const lines = await typed((port, id) => ({ at: { ...DAY, under: id("Parent") }, stack: true }), (text) => text.replace(PARENT, ""));
		expect(around(lines)).toEqual(["## Inbox", "- [ ] First", "- [ ] Second"]);
	});
});
