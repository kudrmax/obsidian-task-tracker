import { describe, expect, it } from "vitest";
import { corePortOver, NOW } from "./standCore";

/** Max, issue #100: a folded card's menu and a step on the full screen carry the notes of every task above the step. */
describe("the notes of the tasks above a step", () => {
	const text = ["## Inbox", "", "- [ ] Top 📁", "\t- Top notes", "\t- [ ] Middle", "\t\t- [ ] Step", "\t\t\t- Step notes", ""].join("\n");

	it("stand in the folded card's menu, a task without notes left out", async () => {
		const { port } = await corePortOver(text, NOW);
		const card = Object.entries(port.read(0).cards).find(([, face]) => face.step === "Step");
		expect(card).toBeDefined();
		const menu = port.menu(card![0], "list", 0);
		expect(menu.kind === "task" && [menu.peek, menu.parents.map((p) => p.title), menu.parentNotes.map((p) => [p.title, p.description])]).toEqual(["- Step notes", ["Top", "Middle"], [["Top", "- Top notes"]]]);
	});

	it("stand on the step's full screen under its own, its parent first, those without notes left out", async () => {
		const { port } = await corePortOver(text, NOW);
		const menu = port.menu(Object.entries(port.read(0).cards).find(([, face]) => face.step === "Step")![0], "list", 0);
		const step = menu.kind === "task" ? menu.peekTask! : "";
		expect(port.full(step)?.above.map((p) => [p.title, p.description])).toEqual([["Top", "- Top notes"]]);
	});
});
