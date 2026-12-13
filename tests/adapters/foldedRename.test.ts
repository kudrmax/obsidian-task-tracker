import { describe, expect, it } from "vitest";
import { corePortOver } from "./standCore";

const NOW = new Date(2026, 10, 18, 14, 20);
const TASKS = "## Inbox\n- [ ] Plan trip\n\t- [ ] Pick dates\n\t- [ ] Buy tickets\n\t\t- [ ] Compare prices\n## Backlog\n## Now\n## Soon\n## Done\n";

describe("a folded card's Rename through the port (Max, issue #99)", () => {
	it("Enter writes the step's line to the step and the small line to the task it lies in", async () => {
		const { port, file } = await corePortOver(TASKS, NOW);
		await port.fold(port.read(0).lists.inbox.rows.find((row) => row.kind === "task")!.id);
		const card = port.read(0).lists.inbox.rows.find((row) => row.kind === "task")!;
		const menu = port.menu(card.id, "list", 0);
		const shown = menu.kind === "task" ? menu.shown : null;
		const rename = port.rename(shown!, "list", 0);
		expect(rename.text).toBe("Pick dates");
		expect(rename.draft.overLine).toEqual({ prefix: null, text: "Plan trip" });
		await port.commit(rename.field, "Pick dates in spring", { ...rename.draft, overLine: { prefix: null, text: "Plan trip to Italy" } }, false).write;
		expect(file.text).toMatch(/- \[ \] Plan trip to Italy.*\n\t- \[ \] Pick dates in spring\n\t- \[ \] Buy tickets/);
	});

	it("a deeper step: the folded task's title stands plain before the small line, which renames the step's parent", async () => {
		const { port, file } = await corePortOver("## Inbox\n- [ ] Plan trip\n\t- [ ] Buy tickets\n\t\t- [ ] Compare prices\n## Backlog\n## Now\n## Soon\n## Done\n", NOW);
		await port.fold(port.read(0).lists.inbox.rows.find((row) => row.kind === "task")!.id);
		const card = port.read(0).lists.inbox.rows.find((row) => row.kind === "task")!;
		const menu = port.menu(card.id, "list", 0);
		const rename = port.rename(menu.kind === "task" ? menu.shown! : "", "list", 0);
		expect(rename.text).toBe("Compare prices");
		expect(rename.draft.overLine).toEqual({ prefix: "Plan trip ›", text: "Buy tickets" });
		await port.commit(rename.field, "Compare prices online", { ...rename.draft, overLine: { prefix: "Plan trip ›", text: "Buy train tickets" } }, true).write;
		expect(file.text).toMatch(/- \[ \] Plan trip.*\n\t- \[ \] Buy train tickets\n\t\t- \[ \] Compare prices online\n/);
	});
});
