import { describe, expect, it } from "vitest";
import type { ScreenView, TaskItem } from "../../core/application/contracts";
import { memoryProjectsScreen, type Clock, type ProjectsScreenStore } from "../../core/application/ports";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { UndoHistory } from "../../core/application/UndoHistory";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

const T = "2026-11-30";
const clock: Clock = { now: () => new Date(2026, 10, 30, 12, 0) };

/** Issue #68: tasks on one topic, some deep in other trees, some loose, in every list. */
const FILE = [
	"## Inbox",
	"",
	"- [ ] Позвонить Саше",
	"- [ ] Купить молоко",
	"",
	"## Projects",
	"",
	"- Люди",
	"- Дом",
	"",
	"## Now",
	"",
	"- [ ] Зарядка",
	"- [ ] Встреча с Колей ⏰ 2026-11-30 18:00",
	"",
	"## Soon",
	"",
	"- [ ] Переезд 🗂️ Дом",
	"\t- [ ] Найти квартиру",
	"\t\t- [ ] Спросить друзей про район",
	"\t\t- [ ] Посмотреть объявления",
	"\t- [ ] Собрать вещи",
	"- [ ] Клуб настолок 🗂️ Люди 📅 2026-12-05",
	"",
	"## Backlog",
	"",
	"- [ ] Дружба во взрослом возрасте 🗂️ Люди",
	"- [ ] Починить кран 🗂️ Дом",
	"",
	"## Done",
	"",
].join("\n");

const LIST_LINES = (s: ScreenView) => ({
	inbox: titles(s.inbox),
	backlog: titles(s.backlog),
	soon: titles(s.soon),
	day: titles(s.day.list),
	timeline: titles(s.day.slotted),
});

function titles(items: readonly TaskItem[]): string[] {
	return items.map((i) => i.title);
}

function setup(text = FILE, state: ProjectsScreenStore = memoryProjectsScreen()) {
	const store = new InMemoryTaskFileStore(text);
	const svc = new TaskServiceImpl(store, new FakeSettingsStore(), clock, new UndoHistory(store), undefined, state, undefined, true);
	return { store, svc, state };
}

/** Every task of the file, subtasks too, by title. */
async function idsOf(svc: TaskServiceImpl, ...names: string[]): Promise<string[]> {
	const listed = await svc.listed();
	const all: TaskItem[] = [];
	const walk = (item: TaskItem) => {
		all.push(item);
		item.allSubtasks.forEach(walk);
	};
	Object.values(listed.lists).forEach((items) => items.forEach(walk));
	return names.map((name) => all.find((item) => item.title === name)!.id);
}

async function topicScreen(svc: TaskServiceImpl): Promise<ScreenView> {
	const funnel = await svc.funnelView(true);
	return svc.screen(T, funnel.filter!.node);
}

describe("the topic filter", () => {
	it("is off until a topic is set: no header, every task", async () => {
		const { svc } = setup();
		expect((await svc.funnelView(true)).filter).toBeNull();
	});

	it("shows only the trees with a found task, each whole from its top task, in every list and the timeline", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше", "Спросить друзей про район", "Встреча с Колей", "Дружба во взрослом возрасте", "Клуб настолок"));
		const screen = await topicScreen(svc);
		expect(LIST_LINES(screen)).toEqual({ inbox: ["Позвонить Саше"], backlog: ["Дружба во взрослом возрасте"], soon: ["Переезд"], day: [], timeline: ["Встреча с Колей"] });
		expect(titles(screen.soon[0].subtasks)).toEqual(["Найти квартиру", "Собрать вещи"]);
		expect(titles(screen.soon[0].subtasks[0].subtasks)).toEqual(["Спросить друзей про район", "Посмотреть объявления"]);
	});

	it("gives the header ready: the topic as the title, a cross, no project menu, the top row", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба во взрослом возрасте", await idsOf(svc, "Позвонить Саше"));
		const funnel = await svc.funnelView(false);
		expect(funnel.filter).toMatchObject({ title: "дружба во взрослом возрасте", clearable: true, menu: null, project: null });
		expect(funnel.topRow).toBe(true);
	});

	it("works with a chosen project at once: the trees of both, the topic in the header, a new task gets the project", async () => {
		const { svc } = setup();
		await svc.selectProjectNode("project:Люди");
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше", "Дружба во взрослом возрасте"));
		const funnel = await svc.funnelView(true);
		expect(funnel.filter).toMatchObject({ title: "дружба", clearable: true, project: "Люди" });
		expect(LIST_LINES(await svc.screen(T, funnel.filter!.node))).toEqual({ inbox: [], backlog: ["Дружба во взрослом возрасте"], soon: [], day: [], timeline: [] });
		expect((await svc.funnelView(true)).panel!.rows.find((row) => row.selected)?.node).toBe("project:Люди");
	});

	it("the cross takes the topic off and leaves the project; taking the filter off for a find takes off both", async () => {
		const { svc } = setup();
		await svc.selectProjectNode("project:Люди");
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше"));
		await svc.clearFilter();
		expect((await svc.funnelView(true)).filter).toMatchObject({ node: "project:Люди", title: "Люди" });
		await svc.clearFilter();
		expect((await svc.funnelView(true)).filter).toBeNull();
		await svc.selectProjectNode("project:Люди");
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше"));
		await svc.clearProjectFilter();
		expect((await svc.funnelView(true)).filter).toBeNull();
	});

	it("an empty set of tasks takes the topic off", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше"));
		await svc.setTopicFilter("дружба", []);
		expect((await svc.funnelView(true)).filter).toBeNull();
	});

	it("keeps its tasks through a rename, a move and an un-nesting, until the cross", async () => {
		const { svc } = setup();
		const [sasha, ask] = await idsOf(svc, "Позвонить Саше", "Спросить друзей про район");
		await svc.setTopicFilter("дружба", [sasha, ask]);
		let screen = await topicScreen(svc);
		await svc.rename(screen.inbox[0].key, "Позвонить Саше и Пете");
		screen = await topicScreen(svc);
		await svc.moveToEnd(screen.inbox[0].key, "backlog");
		screen = await topicScreen(svc);
		const deep = screen.soon[0].subtasks[0].subtasks[0];
		await svc.moveToEnd(deep.key, "inbox");
		expect(LIST_LINES(await topicScreen(svc))).toEqual({ inbox: ["Спросить друзей про район"], backlog: ["Позвонить Саше и Пете"], soon: [], day: [], timeline: [] });
	});

	it("a task made while it is on joins it, until the cross", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше"));
		const filter = (await svc.funnelView(true)).filter!.node;
		await svc.createInPlace("Написать Лене", null, { kind: "list", list: "inbox", group: null, before: null }, null, [], null, filter);
		await svc.createInPlace("Кино с Лёшей", null, { kind: "slot", slot: { date: T, start: 20 * 60, end: 21 * 60 } });
		const screen = await topicScreen(svc);
		expect(titles(screen.inbox)).toEqual(["Позвонить Саше", "Написать Лене"]);
		expect(titles(screen.day.slotted)).toContain("Кино с Лёшей");
		await svc.clearFilter();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше"));
		await svc.createInPlace("Не по теме", null, { kind: "list", list: "backlog", group: null, before: null });
		expect(titles((await topicScreen(svc)).backlog)).toEqual(["Не по теме"]);
	});

	it("narrows By project's list as the project filter does", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Дружба во взрослом возрасте", "Позвонить Саше"));
		const node = (await svc.funnelView(true)).filter!.node;
		const view = await svc.projectsScreen(node);
		const cards = view.sections.flatMap((section) => section.cards.map((card) => card.item.title));
		expect(cards).toEqual(["Дружба во взрослом возрасте", "Позвонить Саше"]);
		expect(view.rows.find((row) => row.selected)?.node).toBe("all");
	});

	it("hides from a find what it doesn't show: a subtask goes by its tree", async () => {
		const { svc } = setup();
		await svc.setTopicFilter("дружба", await idsOf(svc, "Спросить друзей про район"));
		const node = (await svc.funnelView(true)).filter!.node;
		const listed = await svc.listed();
		const move = listed.lists.soon.find((item) => item.title === "Переезд")!;
		const milk = listed.lists.inbox.find((item) => item.title === "Купить молоко")!;
		expect(await svc.filterHides(move.subtasks[1], node)).toBe(false);
		expect(await svc.filterHides(milk, node)).toBe(true);
	});

	it("is kept on the device: a service made anew finds its tasks by their lines, and drops the gone ones", async () => {
		const state = memoryProjectsScreen();
		const { svc, store } = setup(FILE, state);
		await svc.setTopicFilter("дружба", await idsOf(svc, "Позвонить Саше", "Купить молоко"));
		const first = await topicScreen(svc);
		await svc.rename(first.inbox[0].key, "Позвонить Саше вечером");
		const saved = JSON.parse(JSON.stringify(state.get()));
		const text = (await store.read())!.replace("- [ ] Купить молоко\n", "");
		const again = setup(`## Inbox\n\n- [ ] Новая\n${text.slice("## Inbox\n\n".length)}`, memoryProjectsScreen(saved)).svc;
		const screen = await topicScreen(again);
		expect(LIST_LINES(screen)).toEqual({ inbox: ["Позвонить Саше вечером"], backlog: [], soon: [], day: [], timeline: [] });
		expect((await again.funnelView(true)).filter?.title).toBe("дружба");
	});

	it("comes back off when none of its tasks is left on the device's file", async () => {
		const state = memoryProjectsScreen();
		const { svc } = setup(FILE, state);
		await svc.setTopicFilter("дружба", await idsOf(svc, "Купить молоко"));
		const saved = JSON.parse(JSON.stringify(state.get()));
		const again = setup(FILE.replace("- [ ] Купить молоко\n", ""), memoryProjectsScreen(saved)).svc;
		expect((await again.funnelView(true)).filter).toBeNull();
	});
});
