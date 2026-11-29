import { describe, expect, it } from "vitest";
import { CorePort } from "../../obsidian/adapters/CorePort";
import { memoryCore } from "../../obsidian/memoryCore";
import type { ScreenData } from "../../obsidian/ui/engine/port";

const NOW = new Date(2026, 10, 21, 14, 20);
const DAILY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;

const FILE = ["## Inbox", "- [ ] Alpha", "- [ ] Beta", "- [ ] Gamma", "- [ ] Delta", "  - [ ] Delta's step", "## Now", "## Soon", "### Work", "- [ ] Report", "### Home", "- [ ] Clean", "## Backlog", "## Done", "## Projects", "- Дом", ""].join("\n");

async function screen(text: string | null = FILE) {
	const made = memoryCore(text, { now: () => NOW });
	const errors: unknown[] = [];
	const port = await CorePort.open({ ...made.core, clock: made.clock, tasksFile: () => made.settings.get().tasksFile, opens: { line: () => undefined, event: () => undefined }, onError: (error) => void errors.push(error) });
	return { made, port, errors };
}

const idOf = (data: ScreenData, title: string) => Object.values(data.cards).find((card) => card.title === title)!.id;

describe("Repeat on picked tasks (#54)", () => {
	it("is the core's one write: one Undo takes it back from every task, and the tasks keep their order", async () => {
		const { made, port, errors } = await screen();
		const before = made.file.text;
		const drawn = port.read(0);
		const ids = ["Alpha", "Beta", "Gamma"].map((title) => idOf(drawn, title));
		await port.actAll(ids, { kind: "repeat", rule: DAILY }, 0);
		expect(errors).toEqual([]);
		const repeated = made.file.text!.split("\n").filter((line) => line.includes("🔁"));
		expect(repeated.map((line) => line.match(/\] (\w+)/)?.[1])).toEqual(["Alpha", "Beta", "Gamma"]);
		await port.undo();
		expect(made.file.text).toBe(before);
	});
});
