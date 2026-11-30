import { describe, expect, it } from "vitest";
import { labelsNamed } from "../../obsidian/memoryCore";
import { corePortOver, NOW } from "./standCore";

/** Issue #55: a card of several labels is drawn in every label's colour (stripes or a blend), not in the first one's alone. */
describe("CorePort gives a card all its colours", () => {
	it("draws a task of two labels in both colours, one of one label in its own", async () => {
		const labels = labelsNamed(["Fast", "Skip"]);
		const text = ["## Inbox", "", "- [ ] Both #label/Fast #label/Skip", "- [ ] One #label/Skip", ""].join("\n");
		const { port } = await corePortOver(text, NOW, 0, { labels });
		const cards = Object.values(port.read(0).cards);
		expect(cards.find((card) => card.title === "Both")?.colors).toEqual([labels[0]?.color, labels[1]?.color]);
		expect(cards.find((card) => card.title === "One")?.colors).toEqual([labels[1]?.color]);
	});
});
