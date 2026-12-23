import { describe, expect, it } from "vitest";
import { decideLaterFile, fileText } from "../../obsidian/stand/mockData";
import type { Destination, Row, ScreenData, TaskMenuModel } from "../../obsidian/ui/engine/port";
import { corePortOver, NOW } from "./standCore";

type Engine = Awaited<ReturnType<typeof corePortOver>>;
const NO_DRAFT = { labels: [], projects: [], descriptionLine: null, section: false, repeat: null };

const stand = () => corePortOver(fileText(decideLaterFile(NOW), NOW), NOW);
const file = (now: string, soon = "") => `## Inbox\n\n## Now\n${now}\n## Soon\n${soon}\n## Backlog\n\n## Done\n`;
const over = (now: string, soon = "") => corePortOver(file(now, soon), NOW);

const dayRows = (data: ScreenData) => data.lists.day.rows;
const titles = (data: ScreenData, rows: readonly Row[] = dayRows(data)) => rows.map((row) => (row.kind === "section" ? `# ${row.title}` : data.cards[row.id].title));
const day = (engine: Engine, offset = 0) => titles(engine.port.read(offset));
const idOf = (engine: Engine, title: string, offset = 0) => Object.values(engine.port.read(offset).cards).find((card) => card.title === title)!.id;
const section = (engine: Engine, offset = 0) => dayRows(engine.port.read(offset)).flatMap((row) => (row.kind === "section" && row.closed ? [row] : []))[0];
const lineOf = (engine: Engine, title: string) => engine.file.text!.split("\n").find((line) => line.includes(title))!;
const at = (engine: Engine, to: Partial<Destination>): Destination => ({ list: "day", before: null, dayOffset: 0, depth: 0, section: section(engine).section, ...to });
const taskMenu = (engine: Engine, title: string, offset = 0) => engine.port.menu(idOf(engine, title, offset), "list", offset) as TaskMenuModel;

describe("the Decide later section on the screen", () => {
	it("stands last, muted, with no menu and nothing to lift, beside a section of the same name", async () => {
		const engine = await stand();
		expect(day(engine)).toEqual(["# No section", "Погладить рубашку", "Сварить суп", "Помыть окна", "Тренировка", "Собрать сумку", "Переезд", "Найти грузчиков", "# Decide later", "Выбрать обои", "# Decide later", "Записать итоги года", "Сменить тариф", "Сравнить операторов", "Позвонить в поддержку"]);
		expect(section(engine)).toMatchObject({ title: "Decide later", ungrouped: true, closed: true, menu: null, reorder: false });
		const real = dayRows(engine.port.read(0)).find((row) => row.kind === "section" && row.title === "Decide later")!;
		expect(real).toMatchObject({ ungrouped: false, closed: false, menu: { rename: true, remove: true }, reorder: true });
	});

	it("shows on a later day, no other heading with it", async () => {
		const engine = await stand();
		expect(day(engine, 2)).toEqual(["Забрать посылку", "# Decide later", "Начать вести блог"]);
		expect(day(engine, 3)).toEqual(["# Decide later", "Купить гитару"]);
		expect(section(engine, 1)).toBeUndefined();
	});

	it("leaves a filtered day with nothing else its No tasks plate", async () => {
		const engine = await corePortOver(file("- [ ] Гитара 🤔 3 🗂️ Дом 📅 2026-11-18\n- [ ] Почта 📅 2026-11-18"), NOW);
		await engine.port.chooseProject("Дом");
		engine.port.setContext(engine.port.projects(true)!.context);
		const list = engine.port.read(0).lists.day;
		expect(titles(engine.port.read(0))).toEqual(["# Decide later", "Гитара"]);
		expect(list.plate).not.toBeNull();
	});
});

describe("what is let go in the section lands above it", () => {
	it("a card of the list goes to the end of the last section", async () => {
		const engine = await stand();
		const id = idOf(engine, "Сварить суп");
		const to = at(engine, { before: idOf(engine, "Сменить тариф") });
		expect(engine.port.changes(id, to) && engine.port.takes(id, to)).toBe(true);
		expect(titles(engine.port.preview(id, to)).slice(7, 11)).toEqual(["# Decide later", "Выбрать обои", "Сварить суп", "# Decide later"]);
		await engine.port.move(id, to);
		expect(day(engine).slice(7, 11)).toEqual(["# Decide later", "Выбрать обои", "Сварить суп", "# Decide later"]);
	});

	it("the last card above it stays where it is, and nothing is written", async () => {
		const engine = await stand();
		expect(engine.port.changes(idOf(engine, "Выбрать обои"), at(engine, {}))).toBe(false);
	});

	it("a put-off card at its own place writes nothing; at another of the section it is placed above", async () => {
		const engine = await stand();
		const id = idOf(engine, "Записать итоги года");
		expect(engine.port.changes(id, at(engine, { before: idOf(engine, "Сменить тариф") }))).toBe(false);
		await engine.port.move(id, at(engine, {}));
		expect(lineOf(engine, "Записать итоги года")).toBe("- [ ] Записать итоги года 🗂️ Дом 📅 2026-11-18");
		expect(day(engine).slice(8, 12)).toEqual(["# Decide later", "Выбрать обои", "Записать итоги года", "# Decide later"]);
	});

	it("a put-off card dragged into the list is an ordinary task there", async () => {
		const engine = await stand();
		const none = dayRows(engine.port.read(0))[0];
		await engine.port.move(idOf(engine, "Сменить тариф"), at(engine, { before: idOf(engine, "Сварить суп"), section: none.kind === "section" ? none.section : null }));
		expect(lineOf(engine, "Сменить тариф")).toBe("- [ ] Сменить тариф 📅 2026-11-18");
		expect(day(engine).slice(0, 5)).toEqual(["# No section", "Погладить рубашку", "Сменить тариф", "Сравнить операторов", "Позвонить в поддержку"]);
	});

	it("the steps of a put-off task keep their order by hand, the task stays put off", async () => {
		const engine = await stand();
		await engine.port.move(idOf(engine, "Позвонить в поддержку"), at(engine, { before: idOf(engine, "Сравнить операторов"), depth: 1 }));
		expect(day(engine).slice(-3)).toEqual(["Сменить тариф", "Позвонить в поддержку", "Сравнить операторов"]);
		expect(lineOf(engine, "Сменить тариф")).toContain("🤔 3");
	});

	it("out of a day with nothing else, it is that day's one plain task", async () => {
		const engine = await over("- [ ] Гитара 🤔 3 📅 2026-11-18");
		await engine.port.move(idOf(engine, "Гитара"), at(engine, { section: null }));
		expect(day(engine)).toEqual(["Гитара"]);
	});

	it("a section lifted past it goes last of the sections", async () => {
		const engine = await stand();
		const [none, real] = dayRows(engine.port.read(0)).flatMap((row) => (row.kind === "section" ? [row.section] : []));
		expect(engine.port.sectionMoves("day", 0, real, section(engine).section)).toBe(false);
		expect(engine.port.sectionMoves("day", 0, none, section(engine).section)).toBe(true);
		await engine.port.moveSection("day", 0, none, section(engine).section);
		expect(day(engine).slice(0, 4)).toEqual(["# Decide later", "Выбрать обои", "# No section", "Погладить рубашку"]);
	});
});

describe("a new task's field and the section", () => {
	const typed = async (engine: Engine, to: Destination) => {
		const field = engine.port.entryAt({ at: to, renaming: null, stack: false });
		const row = field.at.row;
		await engine.port.commit(field, "Новая", NO_DRAFT, false).write;
		return row;
	};

	it.each<[string, (engine: Engine) => Destination]>([
		["the plus", (engine) => engine.port.newTaskPlace(0, ["day"])!],
		["the list's end", (engine) => engine.port.listEnd("day", 0)!],
		["the room above the section", (engine) => engine.port.aboveSection("day", 0, section(engine).section)!],
		["the plus let go among its cards", (engine) => at(engine, { before: idOf(engine, "Сменить тариф") })],
	])("opened from %s it stands above the section and writes there", async (_, place) => {
		const engine = await stand();
		expect(await typed(engine, place(engine))).toBe(section(engine).id);
		expect(day(engine).slice(8, 12)).toEqual(["# Decide later", "Выбрать обои", "Новая", "# Decide later"]);
	});

	it("a card of the section renamed keeps its field in its own place and its state", async () => {
		const engine = await stand();
		const id = idOf(engine, "Записать итоги года");
		const { field, draft } = engine.port.rename(id, "list", 0);
		expect(field.at.row).toBe(id);
		await engine.port.commit(field, "Записать итоги", draft, false).write;
		expect(lineOf(engine, "Записать итоги")).toContain("🤔 7");
	});
});

describe("Decide later in the menu", () => {
	it("offers its page, the first day tomorrow", async () => {
		const engine = await stand();
		expect(taskMenu(engine, "Сварить суп").decideLater).toEqual({ automatic: "Automatically", first: "2026-11-19" });
		expect(taskMenu(engine, "Тренировка").decideLater).toBeNull();
	});

	it("puts a task off to the day picked, and by itself", async () => {
		const engine = await stand();
		await engine.port.act(idOf(engine, "Сварить суп"), { kind: "decideLater", date: "2026-11-23" }, "list", 0);
		expect(lineOf(engine, "Сварить суп")).toBe("- [ ] Сварить суп 🤔 5 📅 2026-11-23");
		await engine.port.act(idOf(engine, "Записать итоги года"), { kind: "decideLater", date: null }, "list", 0);
		expect(lineOf(engine, "Записать итоги года")).toMatch(/🤔 14 🗂️ Дом 📅 2026-1[12]-\d\d$/);
	});

	it("puts every picked task off in one step back", async () => {
		const engine = await stand();
		const before = engine.file.text;
		const ids = ["Сварить суп", "Помыть окна"].map((title) => idOf(engine, title));
		expect(engine.port.bulkMenu(ids, 0).decideLater).not.toBeNull();
		await engine.port.actAll(ids, { kind: "decideLater", date: "2026-11-21" }, 0);
		expect(day(engine, 3)).toEqual(["# Decide later", "Купить гитару", "Сварить суп", "Помыть окна"]);
		await engine.port.undo();
		expect(engine.file.text).toBe(before);
	});
});

describe("a repeat is the whole task's", () => {
	it("a step's page opens with the parent's rule, writes there and takes it off there", async () => {
		const engine = await stand();
		const step = idOf(engine, "Собрать сумку");
		const page = taskMenu(engine, "Собрать сумку").repeat;
		expect(page.draft).toMatchObject({ unit: "day", every: 2, removable: true });
		const daily = engine.port.repeatEdit(page, { what: "every", by: -1 })!;
		await engine.port.act(step, { kind: "repeat", rule: daily.draft.rule }, "list", 0);
		expect(lineOf(engine, "Тренировка")).toContain("🔁 every day");
		expect(lineOf(engine, "Собрать сумку")).not.toContain("🔁");
		await engine.port.act(step, { kind: "repeat", rule: null }, "list", 0);
		expect(lineOf(engine, "Тренировка")).not.toContain("🔁");
	});

	it("nested under another task it goes, said once however many screens show, and one Undo brings both back", async () => {
		const engine = await stand();
		const heard: string[] = [];
		engine.port.onNotice((text) => heard.push(text));
		engine.port.within().onNotice((text) => heard.push(text));
		const before = engine.file.text;
		await engine.port.move(idOf(engine, "Тренировка"), at(engine, { before: idOf(engine, "Найти грузчиков"), depth: 1, section: undefined }));
		expect(lineOf(engine, "Тренировка")).toMatch(/^\t- \[ \] Тренировка/);
		expect(engine.file.text).not.toContain("🔁");
		expect(heard).toEqual(["Repeat removed"]);
		await engine.port.undo();
		expect(engine.file.text).toBe(before);
	});

	it("a rule chosen for a new line goes as the line becomes a subtask, and does not come back", async () => {
		const engine = await stand();
		const offers = (bar: ReturnType<Engine["port"]["entryBar"]>) => bar.bar.some((group) => group.actions.some((action) => action.id === "repeat"));
		const field = engine.port.entryAt({ at: engine.port.listEnd("day", 0)!, renaming: null, stack: false });
		const ruled = { ...NO_DRAFT, repeat: { kind: "schedule", every: 1, unit: "day", days: [], dayOfMonth: null, from: null } as const };
		expect(offers(engine.port.entryBar(field, ruled, "Шаг"))).toBe(true);
		const inside = engine.port.entryShift(field, ruled, "Шаг", 1)!;
		expect(inside.draft.repeat).toBeNull();
		expect(offers(engine.port.entryBar(inside.field, inside.draft, "Шаг"))).toBe(false);
		expect(engine.port.entryShift(inside.field, inside.draft, "Шаг", -1)!.draft.repeat).toBeNull();
	});

	it("a step renamed has no repeat button", async () => {
		const engine = await stand();
		const { field, draft, text } = engine.port.rename(idOf(engine, "Собрать сумку"), "list", 0);
		expect(engine.port.entryBar(field, draft, text).bar.flatMap((group) => group.actions.map((action) => action.id))).not.toContain("repeat");
	});
});
