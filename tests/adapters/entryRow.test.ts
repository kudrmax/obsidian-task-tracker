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
