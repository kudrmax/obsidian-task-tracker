import { describe, expect, it } from "vitest";
import type { CorePort } from "../../obsidian/adapters/CorePort";
import type { Row } from "../../obsidian/ui/engine/port";
import { corePortOver, NOW } from "./standCore";

/** Дом with its own tasks and Ремонт with one, Отпуск empty. */
const TEXT = ["## Inbox", "", "- [ ] Купить краску 🗂️ Дом", "- [ ] Позвонить мастеру 🗂️ Дом", "- [ ] Выбрать плитку 🗂️ Ремонт", "", "## Backlog", "", "## Soon", "", "## Now", "", "## Done", "", "## Projects", "", "- Дом", "\t- Ремонт", "- Отпуск", ""].join("\n");

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** By project's rows as the port draws them, the chosen node `node`. */
async function byProject(node: string | null, text = TEXT): Promise<{ port: CorePort; fileText: () => string; rows: () => readonly Row[] }> {
	const core = await corePortOver(text, NOW);
	const { port } = core;
	port.view();
	await port.setViewMode("byProject");
	if (node) await port.chooseProject(node);
	await settle();
	const rows = () => {
		port.setContext(port.projects(true)!.context);
		return port.read(0).lists.projects.rows;
	};
	return { port, fileText: () => core.file.text ?? "", rows };
}

describe("By project through CorePort (F229–F237, Decision 165)", () => {
	it("draws the node's own tasks first, then a part per subproject; without a filter a part per top project", async () => {
		const { rows } = await byProject("Дом");
		const heads = rows().filter((row) => row.kind === "section");
		expect(heads.map((row) => row.kind === "section" && row.title)).toEqual(["Ремонт"]);
		expect(heads[0]).toMatchObject({ reorder: false, menu: null });
		expect(rows()[0].kind).toBe("task");
		const all = await byProject(null);
		expect(all.rows().filter((row) => row.kind === "section").map((row) => row.kind === "section" && row.title)).toContain("Дом");
	});

	it("a card let go in another subproject's part takes that project for the one it stood under; the preview readied while carried keeps the screen's context", async () => {
		const { port, fileText, rows } = await byProject("Дом");
		const head = rows().find((row) => row.kind === "section")!;
		const card = rows().filter((row) => row.kind === "task" && row.depth === 0)[0];
		const before = rows().filter((row) => row.kind === "task").slice(-1)[0].id;
		const to = { list: "projects" as const, before, section: head.id, dayOffset: 0, depth: 0 };
		const context = port.projects(true)!.context;
		port.setContext(context);
		port.read(0);
		expect(port.takes(card.id, to)).toBe(true);
		expect(port.changes(card.id, to)).toBe(true);
		const title = port.read(0).cards[card.id].title;
		port.ready(card.id, to);
		await settle();
		expect(port.preview(card.id, to).lists.projects.rows.length).toBeGreaterThan(0);
		await port.move(card.id, to);
		const line = fileText().split("\n").find((l) => l.includes(title))!;
		expect(line).toContain("🗂️ Ремонт");
		expect(line).not.toContain("🗂️ Дом");
	});

	it("a card held above the first part's header goes into that part, first of it, never outside every part (#148)", async () => {
		const { port, fileText, rows } = await byProject(null);
		const heads = rows().filter((row) => row.kind === "section");
		const card = rows().filter((row) => row.kind === "task").slice(-1)[0];
		const to = { list: "projects" as const, before: null, section: null, dayOffset: 0, depth: 0 };
		expect(heads.length).toBeGreaterThan(0);
		expect(rows()[0].kind).toBe("section");
		expect(port.takes(card.id, to)).toBe(true);
		await port.move(card.id, to);
		expect(rows()[1].id).toBe(card.id);
		expect(fileText().split("\n").filter((line) => line.startsWith("- [ ]"))).toHaveLength(3);
	});

	it("picked cards carried as a stack all go to the part under the finger, in one write (#147)", async () => {
		const { port, fileText, rows } = await byProject("Дом");
		const head = rows().find((row) => row.kind === "section")!;
		const [first, second] = rows().filter((row) => row.kind === "task" && row.depth === 0);
		const along = port.carriedWith(first.id, [first.id, second.id]).filter((id) => id !== first.id);
		expect(along).toEqual([second.id]);
		await port.move(first.id, { list: "projects", before: null, section: head.id, dayOffset: 0, depth: 0, along });
		expect(fileText()).toContain("- [ ] Купить краску 🗂️ Ремонт");
		expect(fileText()).toContain("- [ ] Позвонить мастеру 🗂️ Ремонт");
		await port.undo();
		expect(fileText()).toBe(TEXT);
	});

	it("the plus opens a field at the end of the chosen project's part, and none under Done (F237)", async () => {
		const { port } = await byProject("Дом");
		const at = port.newTaskPlace(0, ["projects"]);
		expect(at?.list).toBe("projects");
		await port.pickNode("done", true);
		await settle();
		port.setContext(port.projects(true)!.context);
		port.read(0);
		expect(port.newTaskPlace(0, ["projects"])).toBeNull();
	});

	for (const node of ["Дом", null]) {
		it(`Rename and Subtask open their field in the list By project draws, ${node ?? "without a filter"} (#190)`, async () => {
			const { port, fileText, rows } = await byProject(node);
			const drawn = rows();
			const card = drawn.filter((row) => row.kind === "task")[1];
			const renaming = port.rename(card.id, "list", 0);
			expect(renaming.field).toMatchObject({ renaming: card.id, stack: false, at: { list: "projects", row: card.id } });
			await port.commit(renaming.field, "Позвонить завтра", renaming.draft, false).write;
			expect(fileText()).toContain("- [ ] Позвонить завтра 🗂️ Дом");
			rows();
			const under = port.subtaskPlace(card.id, 0, "list");
			expect(under).toMatchObject({ stack: false, at: { list: "projects", depth: 1 } });
			await port.commit(under, "Найти номер", port.entryDraft(under), false).write;
			expect(fileText()).toContain("- [ ] Позвонить завтра 🗂️ Дом\n\t- [ ] Найти номер");
		});
	}

	it("a task shown in two projects' parts is renamed, and given a subtask, at the card tapped (#190)", async () => {
		const { port, rows, fileText } = await byProject(null, TEXT.replace("Купить краску 🗂️ Дом", "Купить краску 🗂️ Дом 🗂️ Отпуск"));
		const cards = port.read(0).cards;
		const [first, second] = rows().filter((row) => row.kind === "task" && port.read(0).cards[row.id].title === "Купить краску");
		expect(cards[first.id]).toBeDefined();
		expect(second.id).not.toBe(first.id);
		for (const card of [first, second]) {
			expect(port.rename(card.id, "list", 0).field).toMatchObject({ renaming: card.id, at: { row: card.id } });
			expect(port.subtaskPlace(card.id, 0, "list").at.section).toBe(port.rename(card.id, "list", 0).field.at.section);
		}
		const { field, draft } = port.rename(second.id, "list", 0);
		const done = port.commit(field, "Купить эмаль", draft, false);
		expect(done.face).toMatchObject({ id: second.id, title: "Купить эмаль" });
		await done.write;
		expect(fileText()).toContain("- [ ] Купить эмаль 🗂️ Дом 🗂️ Отпуск");
	});

	it("First step types on the card in By project's list, its subtasks folded away (#190)", async () => {
		const { port, fileText, rows } = await byProject(null, TEXT.replace("- [ ] Позвонить мастеру 🗂️ Дом", "- [ ] Позвонить мастеру 🗂️ Дом\n\t- [ ] Найти номер"));
		const card = rows().find((row) => row.kind === "task" && port.read(0).cards[row.id].title === "Позвонить мастеру")!;
		const view = port.firstStepView(card.id, 0);
		expect(view.cards[card.id]).not.toEqual(port.read(0).cards[card.id]);
		expect(view.lists.projects.rows).toHaveLength(rows().length - 1);
		await port.firstStep(card.id, "Открыть контакты");
		expect(fileText()).toContain("\t- [ ] Открыть контакты\n\t- [ ] Найти номер");
	});
});
