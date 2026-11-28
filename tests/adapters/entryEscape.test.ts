import { describe, expect, it } from "vitest";
import { corePortOver, NOW, standText } from "./standCore";

/**
 * The acceptance pass (step 9), on Max's file: Notes typed under a task's title and let go by Escape wrote nothing, but
 * the next Rename of that task wrote the notes thrown away with it. A field that ends by Escape tells the port nothing, so
 * the next field opened at the same place found the old one's session still live and took its notes; each field opened
 * afresh starts from the file.
 */
describe("a field let go by Escape leaves nothing to the next one", () => {
	const TITLE = "Купить квартиру 2";
	const idOf = (port: Awaited<ReturnType<typeof corePortOver>>["port"]): string => {
		const data = port.read(0);
		const id = Object.keys(data.cards).find((key) => data.cards[key].title === TITLE);
		if (!id) throw new Error(`no card «${TITLE}»`);
		return id;
	};

	it("notes typed in a rename thrown away by Escape are not written by the next rename of the task", async () => {
		const engine = await corePortOver(standText(NOW), NOW);
		const id = idOf(engine.port);
		const first = engine.port.rename(id, "list", 0);
		engine.port.entryBar(first.field, { ...first.draft, descriptionLine: "заметка, которую выбросили" }, first.text);
		const again = engine.port.rename(id, "list", 0);
		engine.port.entryBar(again.field, again.draft, `${again.text} 2`);
		await engine.port.commit(again.field, `${again.text} 2`, again.draft, false).write;
		expect(engine.file.text).toContain(`${TITLE} 2`);
		expect(engine.file.text).not.toContain("заметка, которую выбросили");
	});

	it("a new task's field opened where an abandoned one stood starts empty of its notes", async () => {
		const engine = await corePortOver(standText(NOW), NOW);
		const field = { at: engine.port.listEnd("inbox", 0)!, renaming: null, stack: false };
		const draft = engine.port.entryDraft(field);
		engine.port.entryBar(field, { ...draft, descriptionLine: "заметка, которую выбросили" }, "Брошенная");
		const fresh = engine.port.entryDraft(field);
		expect(fresh.descriptionLine).toBeNull();
		await engine.port.commit(field, "Новая", fresh, false).write;
		expect(engine.file.text).toContain("Новая");
		expect(engine.file.text).not.toContain("заметка, которую выбросили");
	});
});
