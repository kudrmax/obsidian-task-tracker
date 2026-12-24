import { describe, expect, it } from "vitest";
import { CorePort } from "../../obsidian/adapters/CorePort";
import { memoryCore } from "../../obsidian/memoryCore";
import type { ScreenData } from "../../obsidian/ui/engine/port";

const NOW = new Date(2026, 10, 21, 14, 20);
const settled = () => new Promise((resolve) => setTimeout(resolve, 5));
const DAILY = { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const;

const FILE = ["## Inbox", "- [ ] Alpha", "- [ ] Beta", "- [ ] Gamma", "- [ ] Delta", "  - [ ] Delta's step", "## Now", "## Soon", "#### Work", "- [ ] Report", "#### Home", "- [ ] Clean", "## Backlog", "## Done", "## Projects", "- Дом", ""].join("\n");

async function screen(text: string | null = FILE) {
	const made = memoryCore(text, { now: () => NOW });
	const errors: unknown[] = [];
	const port = await CorePort.open({ ...made.core, clock: made.clock, tasksFile: () => made.settings.get().tasksFile, opens: { line: () => undefined, event: () => undefined }, onError: (error) => void errors.push(error) });
	return { made, port, errors };
}

const titles = (data: ScreenData, list: "inbox" | "soon" | "day") => data.lists[list].rows.flatMap((row) => (row.kind === "task" ? [data.cards[row.id].title] : []));
const sections = (data: ScreenData) => data.lists.soon.rows.flatMap((row) => (row.kind === "section" ? [row.section] : []));
const idOf = (data: ScreenData, title: string) => Object.values(data.cards).find((card) => card.title === title)!.id;

describe("Repeat on picked tasks (#54)", () => {
	it("is the core's one write: one Undo takes it back from every task, and the tasks keep their order", async () => {
		const { made, port, errors } = await screen();
		const before = made.file.text;
		const drawn = port.read(0);
		const ids = ["Alpha", "Beta", "Gamma"].map((title) => idOf(drawn, title));
		await port.actAll(ids, { kind: "repeat", rule: DAILY }, 0);
		expect(errors).toEqual([]);
		const repeated = made.file.text!.split("\n").filter((line) => line.includes("🔁"));
		expect(repeated.map((line) => line.match(/\] (\w+)/)?.[1])).toEqual(["Alpha", "Beta", "Gamma"]);
		await port.undo();
		expect(made.file.text).toBe(before);
	});
});

describe("a stack of picked tasks (F149)", () => {
	it("let go under one of its own cards goes where that card stood, all of it (#146)", async () => {
		const { made, port, errors } = await screen();
		const before = made.file.text;
		const drawn = port.read(0);
		const [alpha, beta] = ["Alpha", "Beta"].map((title) => idOf(drawn, title));
		const to = { list: "inbox", before: idOf(drawn, "Gamma"), dayOffset: 0, depth: 1, section: null, along: [alpha] } as const;
		expect(port.takes(beta, to)).toBe(true);
		expect(titles(port.preview(beta, to), "inbox").slice().sort()).toEqual(titles(drawn, "inbox").slice().sort());
		await port.move(beta, to);
		expect(errors).toEqual([]);
		expect(made.file.text!.split("\n").filter((line) => /Alpha|Beta/.test(line))).toEqual(["- [ ] Alpha", "- [ ] Beta"]);
		await port.undo();
		expect(made.file.text).toBe(before);
	});
});

describe("a section renamed from a later day's column with Soon split (#194)", () => {
	it("is renamed in both parts the day shows, so the day still shows one", async () => {
		const text = "## Now\n\n## Soon\n\n### This month\n#### Work\n- [ ] M 📅 2026-11-22\n### This week\n#### Work\n- [ ] W 📅 2026-11-22\n";
		const made = memoryCore(text, { now: () => NOW }, { soonSplit: true });
		const port = await CorePort.open({ ...made.core, clock: made.clock, tasksFile: () => "", opens: { line: () => undefined, event: () => undefined }, onError: (error) => { throw error; } });
		const shown = () => port.read(1).lists.day.rows.flatMap((row) => (row.kind === "section" ? [row.section] : []));
		expect(shown()).toHaveLength(1);
		await port.renameSection("day", 1, shown()[0], "Job");
		expect(made.file.text!.match(/#### \w+/g)).toEqual(["#### Job", "#### Job"]);
		expect(shown()).toHaveLength(1);
	});
});

describe("every write of the port goes through the one write queue (#48)", () => {
	/** Each write the port makes, on a screen whose tasks file went away after it was drawn. */
	const writes: Readonly<Record<string, (port: CorePort, data: ScreenData) => Promise<unknown>>> = {
		fold: (port, data) => port.fold(idOf(data, "Delta")),
		firstStep: (port, data) => port.firstStep(idOf(data, "Alpha"), "step"),
		tick: (port, data) => port.tick(idOf(data, "Alpha")),
		renameProject: (port) => port.renameProject("Дом", "Дача"),
		setProjectFolder: (port) => port.setProjectFolder("Дом", true),
		setProjectNote: (port) => port.setProjectNote("Дом", "[[Дом]]"),
		deleteProject: (port) => port.deleteProject("Дом"),
		createProject: (port) => port.createProject("Работа", 0, 0),
		renameSection: (port, data) => port.renameSection("soon", 0, sections(data)[0], "Job"),
		removeSection: (port, data) => port.removeSection("soon", 0, sections(data)[0]),
		moveSection: (port, data) => port.moveSection("soon", 0, sections(data)[1], sections(data)[0]),
		act: (port, data) => port.act(idOf(data, "Alpha"), { kind: "repeat", rule: DAILY }, "list", 0),
	};

	for (const [name, write] of Object.entries(writes)) {
		it(`${name}, the tasks file gone, resolves and says so through the host's notice`, async () => {
			const { made, port, errors } = await screen();
			const data = port.read(0);
			made.file.text = null;
			await expect(write(port, data)).resolves.not.toThrow();
			await settled();
			expect(errors.length).toBeGreaterThan(0);
		});
	}

	it("a fold waits for the writes before it: two writes in a row land in the order made", async () => {
		const { made, port, errors } = await screen();
		made.file.delay = 10;
		const data = port.read(0);
		const repeat = port.act(idOf(data, "Alpha"), { kind: "repeat", rule: DAILY }, "list", 0);
		const fold = port.fold(idOf(data, "Delta"));
		await Promise.all([repeat, fold]);
		expect(errors).toEqual([]);
		expect(made.file.text).toContain("🔁");
	});
});

describe("the screen's context (#48)", () => {
	it("is what `setContext` set last: reads draw in it and never change it, a new task starts in it", async () => {
		const { port } = await screen();
		const draftProjects = () => {
			const field = { at: port.listEnd("inbox", 0)!, renaming: null, stack: false };
			const { projects } = port.entryDraft(field);
			port.entryEnded(field);
			return projects;
		};
		port.setContext({ node: "project:Дом", project: "Дом" });
		port.read(0);
		port.read(1);
		expect(titles(port.read(0), "inbox")).toEqual([]);
		expect(draftProjects()).toEqual(["Дом"]);
		port.setContext({ node: null, project: null });
		expect(titles(port.read(0), "inbox")).toEqual(["Alpha", "Beta", "Gamma", "Delta", "Delta's step"]);
		expect(draftProjects()).toEqual([]);
	});
});
