import { describe, expect, it } from "vitest";
import { corePortOver, NOW, standText } from "./standCore";

/**
 * The acceptance pass (step 9), on Max's file: after a section's last task was renamed, Enter opened the next field under
 * the next section's header while the task was written into the section above it: the view placed the field by the card
 * it goes before, which across a section's end is the next section's first card. The port gives the field's place among
 * the drawn rows from the core's own place, the one it writes to.
 */
describe("the field's place among the drawn rows is the core's", () => {
	it("after a section's last task the field stands before the next section's header", async () => {
		const engine = await corePortOver(standText(NOW), NOW);
		const rows = engine.port.read(0).lists.day.rows;
		const head = rows.findIndex((row, i) => i > 0 && row.kind === "section" && rows[i - 1].kind === "task");
		expect(head).toBeGreaterThan(0);
		const last = rows[head - 1].id;
		const rename = engine.port.rename(last, "list", 0);
		const done = engine.port.commit(rename.field, `${rename.text} 2`, rename.draft, true);
		expect(done.next?.at.row).toBe(rows[head].id);
		await done.write;
	});

	it("a field opened at a list's end stands at the end", async () => {
		const engine = await corePortOver(standText(NOW), NOW);
		const at = engine.port.listEnd("inbox", 0)!;
		expect(engine.port.entryAt({ at, renaming: null, stack: false }).at.row).toBeNull();
	});
});

/** Issue #57: a double click on the room above a section's header types a new task in the part above it, not at the list's end. */
describe("a field opened above a section's header", () => {
	const text = (inbox: string) => `## Inbox\n${inbox}\n## Now\n\n## Soon\n\n## Backlog\n\n## Done\n`;
	const headers = (engine: Awaited<ReturnType<typeof corePortOver>>) => engine.port.read(0).lists.inbox.rows.filter((row) => row.kind === "section");

	it("above the first section: outside any section, above its header", async () => {
		const engine = await corePortOver(text("#### Работа\n- [ ] А\n\n#### Дом\n- [ ] Б\n"), NOW);
		const [first] = headers(engine);
		const at = engine.port.aboveSection("inbox", 0, first.kind === "section" ? first.section : "")!;
		expect(at.section).toBeNull();
		const field = engine.port.entryAt({ at, renaming: null, stack: false });
		expect(field.at.row).toBe(first.id);
		const done = engine.port.commit(field, "Новая", { labels: [], projects: [], descriptionLine: null, section: false, repeat: null }, false);
		await done.write;
		expect(engine.file.text).toMatch(/## Inbox\n+- \[ \] Новая\n#### Работа/);
	});

	it("above a later section: at the end of the section above it", async () => {
		const engine = await corePortOver(text("#### Работа\n- [ ] А\n\n#### Дом\n- [ ] Б\n"), NOW);
		const [first, second] = headers(engine);
		const at = engine.port.aboveSection("inbox", 0, second.kind === "section" ? second.section : "")!;
		expect(at.section).toBe(first.kind === "section" ? first.section : "");
		expect(engine.port.entryAt({ at, renaming: null, stack: false }).at.row).toBe(second.id);
	});
});
