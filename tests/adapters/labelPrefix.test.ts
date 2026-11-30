import { describe, expect, it } from "vitest";
import { labelsNamed } from "../../obsidian/memoryCore";
import { corePortOver, NOW } from "./standCore";

/**
 * Issue #66: a label's prefix shows before the title wherever the screen draws it, as if typed there
 * (docs/superpowers/specs/2026-11-30-label-prefix.md); the file and the rename field keep the text alone.
 */
describe("CorePort draws a label's prefix before the title", () => {
	const [fire, alarm, urgent] = labelsNamed(["Fire", "Alarm", "Urgent"]);
	const labels = [
		{ ...fire, titlePrefix: "🔥" },
		{ ...alarm, titlePrefix: " ⏰ " },
		{ ...urgent, titlePrefix: "СРОЧНО" },
	];
	const text = ["## Inbox", "", "- [ ] Задача #label/Fire #label/Alarm", "- [ ] Дело #label/Fire #label/Urgent", "- [ ] 🔥 Руками", ""].join("\n");

	it("gives a card, the menu, the full screen and a search hit the prefixed title", async () => {
		const { port } = await corePortOver(text, NOW, 0, { labels });
		const cards = Object.values(port.read(0).cards);
		expect(cards.map((card) => card.title)).toEqual(expect.arrayContaining(["🔥⏰ Задача", "🔥 СРОЧНО Дело", "🔥 Руками"]));
		const id = cards.find((card) => card.title === "🔥⏰ Задача")!.id;
		const menu = port.menu(id, "list", 0);
		if (menu.kind !== "task") throw new Error("a task's menu");
		expect([menu.title, menu.statusTitle]).toEqual(["🔥⏰ Задача", "🔥⏰ Задача"]);
		expect(port.full(id)?.title).toBe("🔥⏰ Задача");
		const hits = (await port.search("Задача")).flatMap((group) => group.hits);
		expect(hits.map((hit) => hit.title.map((part) => part.text).join(""))).toEqual(["🔥⏰ Задача"]);
	});
});
