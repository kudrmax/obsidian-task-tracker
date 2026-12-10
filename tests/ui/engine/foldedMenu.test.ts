import { describe, expect, it } from "vitest";
import { subtasksFile } from "../../../obsidian/stand/mockData";
import { createScreenStore, layerOf } from "../../../obsidian/ui/engine/store";
import { standPort } from "./standPort";

const NOW = new Date(2026, 10, 18, 14, 20);

/**
 * Max, 2026-11-12: a tap on a card opens that card's menu, wherever on it the tap lands. A folded task's card shows its
 * next step in big type, yet its menu is the folded task's own; the step's menu is reached by unfolding it.
 */
describe("a folded task's card (Max, 2026-11-12)", () => {
	it("names its next step, and opens the folded task's own menu", async () => {
		const file = subtasksFile();
		const moving = file.soon[0].tasks.find((task) => task.title === "Переезд")!;
		moving.folded = true;
		const source = await standPort(NOW, file);
		const store = createScreenStore(source.port.within());
		const { read } = store.getState();
		const id = Object.keys(read.cards).find((key) => read.cards[key].title === "Переезд")!;
		expect(read.cards[id].step).toBe("Найти грузчиков");
		expect(read.lists.soon.rows.some((row) => row.id === id)).toBe(true);
		store.getState().openMenu(id, "list");
		const layer = layerOf(store.getState().layers, "menu");
		expect(layer?.kind === "menu" && layer.id).toBe(id);
	});

	/** Max, issue #71: a folded card is the step he looks at, so Delete and Open full screen are the step's. */
	it("deletes and opens on the whole screen the step it shows, its place stays the whole task's", async () => {
		const file = subtasksFile();
		file.soon[0].tasks.find((task) => task.title === "Переезд")!.folded = true;
		const source = await standPort(NOW, file);
		const port = source.port.within();
		const store = createScreenStore(port);
		const id = () => Object.keys(store.getState().read.cards).find((key) => store.getState().read.cards[key].title === "Переезд")!;
		const menu = port.menu(id(), "list", 0);
		expect(menu.kind === "task" && [menu.statusTitle, menu.shown === id()]).toEqual(["Найти грузчиков", false]);
		await port.act(id(), { kind: "delete" }, "list", 0);
		const read = port.read(0);
		expect(read.cards[id()].step).not.toBe("Найти грузчиков");
		expect(Object.values(read.cards).some((card) => card.title === "Найти грузчиков")).toBe(false);
	});

	/** Max, issue #71: Subtask on a folded card is typed on its step line and goes under the shown step; the card stays folded. */
	it("types Subtask on the card's step line and writes it under the shown step", async () => {
		const file = subtasksFile();
		file.soon[0].tasks.find((task) => task.title === "Переезд")!.folded = true;
		const source = await standPort(NOW, file);
		const store = createScreenStore(source.port.within());
		const id = Object.keys(store.getState().read.cards).find((key) => store.getState().read.cards[key].title === "Переезд")!;
		store.getState().openMenu(id, "list");
		store.getState().startSubtask();
		expect(store.getState().firstStep).toBe(id);
		store.getState().endFirstStep("enter", "Заказать коробки");
		await new Promise((resolve) => setTimeout(resolve, 0));
		const card = source.port.within().read(0).cards[id];
		expect([card.title, card.step]).toEqual(["Переезд › Найти грузчиков", "Заказать коробки"]);
	});
});
