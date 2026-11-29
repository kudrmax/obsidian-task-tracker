import { describe, expect, it, vi } from "vitest";
import { projectNodeOf } from "../../core/application/contracts";
import { corePortOver, NOW, standText } from "./standCore";

const WIDE = { wide: true, note: null };
const NARROW = { wide: false, note: null };
const TREE = `${standText(NOW)}\n## Projects\n\n- Дом\n\t- Ремонт\n`;

/** The view a screen draws, as the core gives it, in the screen's own context (F10–F14; Decisions 148, 149). */
describe("CorePort's view", () => {
	it("passes the core's choice: All columns on a wide screen only, By project everywhere (Decision 165), no Rows (Decision 176), Two columns chosen first, the layout and the wheel the core's", async () => {
		const { port } = await corePortOver(standText(NOW), NOW);
		expect(port.within(undefined, WIDE).view().modes.map((m) => m.label)).toEqual(["Two columns", "All columns", "By project"]);
		expect(port.within(undefined, NARROW).view().modes.map((m) => m.label)).toEqual(["Columns", "By project"]);
		const view = port.within(undefined, WIDE).view();
		expect(view).toMatchObject({ mode: "twoColumns", chosen: "twoColumns", wheel: true, icon: "columns-2", layout: { swipe: "pages" } });
	});

	it("keeps a mode picked, tells the screen, the layout and the context change with it", async () => {
		const { port } = await corePortOver(standText(NOW), NOW);
		const screen = port.within(undefined, WIDE);
		const before = screen.view().context;
		let told = 0;
		screen.subscribe(() => told++);
		await screen.setViewMode("allColumns");
		expect(told).toBeGreaterThan(0);
		expect(screen.view()).toMatchObject({ mode: "allColumns", wheel: false, icon: "columns-4", layout: { swipe: "none", stack: null } });
		expect(screen.view().context).not.toBe(before);
	});

	it("draws By project as the core reads it: the chosen node's parts in one list, its cards known by their tasks (F229, Decision 165)", async () => {
		const { port } = await corePortOver(standText(NOW), NOW);
		const screen = port.within(undefined, WIDE);
		await screen.setViewMode("byProject");
		expect(screen.view()).toMatchObject({ mode: "byProject", ribbon: false, layout: { columns: [{ id: "projects" }, { id: "timeline" }] } });
		expect(screen.view().modes.find((m) => m.checked)?.mode).toBe("byProject");
		const list = screen.read(0).lists.projects;
		const tasks = list.rows.filter((row) => row.kind === "task");
		expect(tasks.length).toBeGreaterThan(0);
		expect(tasks.every((row) => row.id in screen.read(0).cards)).toBe(true);
		expect(list.rows.some((row) => row.kind === "section")).toBe(true);
	});

	it("reads the main screen's view in its own context, never the device's chosen node (review finding 5)", async () => {
		const { port, core } = await corePortOver(TREE, NOW);
		await core.tasks.pickProjectNode(projectNodeOf("Дом"), true);
		expect(port.within(undefined, WIDE).view().subprojects).toBeNull();
		await core.tasks.pickProjectNode(projectNodeOf("done"), true);
		expect(port.within(undefined, WIDE).view().mode).toBe("twoColumns");
	});

	it("offers the Subprojects row in a project with subprojects, turns its check over, and tells the context apart (F13)", async () => {
		const { port } = await corePortOver(TREE, NOW);
		const home = port.within({ node: projectNodeOf("Дом"), project: "Дом" }, WIDE);
		const on = home.view();
		expect(on.subprojects).toEqual({ label: "Subprojects", checked: true });
		await home.toggleSubprojects();
		expect(home.view().subprojects).toEqual({ label: "Subprojects", checked: false });
		expect(home.view().context).not.toBe(on.context);
		expect(home.view().mode).toBe(on.mode);
	});

	it("gives a note's block its own view, not the main screen's (review finding 8)", async () => {
		const { port } = await corePortOver(TREE, NOW);
		await port.within(undefined, WIDE).setViewMode("allColumns");
		const note = port.within({ node: projectNodeOf("Дом"), project: "Дом" }, { wide: true, note: "Дом.md" });
		expect(note.view()).toMatchObject({ mode: "byProject", modes: [{ mode: "byProject", checked: true }] });
	});

	it("reads a note's By project list while its block is open, and no more once the block is gone (principle 7)", async () => {
		const { port, core } = await corePortOver(TREE, NOW);
		const asks = vi.spyOn(core.tasks, "projectsScreen");
		/** A read of the file, as a write or Sync brings one. */
		const fileRead = () => (port as unknown as { screen: { refresh(): Promise<void> } }).screen.refresh();
		const note = port.within({ node: projectNodeOf("Дом"), project: "Дом" }, { wide: true, note: "Дом.md" });
		note.read(0);
		await vi.waitFor(() => expect(note.read(0).lists.projects.rows.length).toBeGreaterThan(0));
		const open = asks.mock.calls.length;
		await fileRead();
		const read = asks.mock.calls.length;
		expect(read).toBeGreaterThan(open);
		note.release();
		await fileRead();
		expect(asks.mock.calls.length).toBe(read);
	});

	it("draws Two columns' empty list without a filter with no plate (F64)", async () => {
		const { port } = await corePortOver("## Inbox\n\n## Now\n\n## Soon\n\n## Backlog\n\n## Done\n", NOW);
		const screen = port.within(undefined, WIDE);
		expect(screen.read(0).lists.inbox.rows).toEqual([]);
		expect(screen.read(0).lists.inbox.plate).toBeNull();
	});
});
