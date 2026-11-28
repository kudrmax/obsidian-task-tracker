import { describe, expect, it } from "vitest";
import { projectTreeOf } from "../../core/application/projects";
import { projectStatuses } from "../../core/application/projectsScreen";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰" };
const SECTIONS = { inbox: "Inbox", now: "Now", soon: "Soon", done: "Done" };
const FILE = "## Inbox\n- [ ] Call 🗂️ Home\n- [ ] Write 🗂️ home 🗂️ Work\n\n## Now\n- [x] Paid 🗂️ Bills\n\n## Soon\n\n## Done\n";

/**
 * The acceptance pass (step 9), on Max's file: every read of the screen while a card was carried built the projects'
 * tree and their states again, comparing each task's names with each project's, the move's whole budget (Decision 182).
 * A file never changes, so both are derived from it once.
 */
describe("the projects of a file, derived once", () => {
	const doc = TaskDocument.parse(FILE, SECTIONS, M);

	it("gives the same tree for the same file", () => {
		expect(projectTreeOf(doc)).toBe(projectTreeOf(doc));
	});

	it("gives the same states for the same file", () => {
		const tree = projectTreeOf(doc);
		expect(projectStatuses(tree, doc)).toBe(projectStatuses(tree, doc));
	});

	it("counts a task naming a project twice, in any case, once", () => {
		const tree = projectTreeOf(doc);
		expect(Object.fromEntries(projectStatuses(tree, doc))).toEqual({ home: "active", work: "active", bills: "done" });
	});

	it("reads another file afresh", () => {
		const other = TaskDocument.parse(FILE.replace("- [x] Paid", "- [ ] Paid"), SECTIONS, M);
		expect(projectStatuses(projectTreeOf(other), other).get("bills")).toBe("active");
	});
});
