import { describe, expect, it } from "vitest";
import { labelsNamed } from "../../obsidian/memoryCore";
import { corePortOver, NOW, standText } from "./standCore";

/**
 * A label's tile reads as the screen shows labels (docs/plugin/screen.md, «Метки»: the tag's underscores read as spaces;
 * the core's `labelTitle`), while a tap still writes the tag's own name. Found in acceptance (2026-11-28) on Max's
 * labels «Улучшает_жизнь» and «Невероятный_импакт», drawn with their underscores in a task's and the bulk menu.
 */
describe("CorePort's label tiles", () => {
	it("give each tile the label's title and keep its name for the write, in one task's menu and the bulk menu", async () => {
		const { port, settings } = await corePortOver(standText(NOW), NOW, 0, { labels: labelsNamed(["Улучшает_жизнь", "Фан"]) });
		const ids = (["inbox", "soon", "day"] as const).flatMap((list) => port.read(0).lists[list].rows.flatMap((row) => (row.kind === "task" && row.depth === 0 ? [row.id] : []))).slice(0, 2);
		expect(settings.get().labels.map((label) => label.name)).toEqual(["Улучшает_жизнь", "Фан"]);
		const one = port.menu(ids[0], "list", 0);
		const many = port.bulkMenu(ids, 0);
		for (const model of [one, many]) {
			if (model.kind !== "task") throw new Error("a task's menu");
			expect(model.labels.map((label) => [label.name, label.title])).toEqual([
				["Улучшает_жизнь", "Улучшает жизнь"],
				["Фан", "Фан"],
			]);
		}
	});
});
