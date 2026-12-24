import { describe, expect, it } from "vitest";
import { originOf, type ScreenView, type TaskItem } from "../../core/application/contracts";
import { DayServiceImpl } from "../../core/application/DayServiceImpl";
import { memoryProjectsScreen, type Clock, type Ticker } from "../../core/application/ports";
import { SettingsServiceImpl } from "../../core/application/SettingsServiceImpl";
import { UndoHistory } from "../../core/application/UndoHistory";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { DEFAULT_SETTINGS, type TaskCalendarSettings } from "../../core/settings";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

/** Soon in two (spec 2026-11-30): what the screens read and write while Split Soon is on, and that off reads as before. */

const T = "2026-11-30";
const clock: Clock = { now: () => new Date(2026, 10, 30, 13, 0) };
const noTicks: Ticker = { every: () => () => undefined };

const FILE = [
	"## Inbox",
	"",
	"- [ ] Idea",
	"",
	"## Now",
	"",
	"- [ ] Today's",
	"",
	"## Soon",
	"",
	"### This week",
	"- [ ] Reply to Vanya",
	"- [ ] Gym 📅 2026-12-02",
	"#### Evening",
	"- [ ] Call mom",
	"### This month",
	"- [ ] Start the blog",
	"- [ ] Dentist 📅 2026-12-02",
	"#### Not processed",
	"- [ ] Think about events",
	"",
	"## Backlog",
	"",
	"- [ ] Someday",
	"",
	"## Done",
	"",
].join("\n");

function service(patch: Partial<TaskCalendarSettings> = { soonSplit: true }, text: string | null = FILE) {
	const store = new InMemoryTaskFileStore(text);
	const settings = new FakeSettingsStore({ ...DEFAULT_SETTINGS, ...patch });
	const tasks = new TaskServiceImpl(store, settings, clock, null, undefined, memoryProjectsScreen({ subprojects: true }), undefined, true);
	const days = new DayServiceImpl(clock, settings, tasks, noTicks, { set: () => 0, clear: () => undefined });
	return { tasks, days, store, settings };
}

const titles = (items: readonly TaskItem[] | undefined) => (items ?? []).map((i) => i.title);
const named = (s: ScreenView, title: string) => [...s.inbox, ...(s.soonFar ?? []), ...(s.soonNear ?? []), ...s.day.list, ...s.backlog].find((i) => i.title === title)!;

describe("the screen with Soon split", () => {
	it("draws each part's tasks without a date in its own column, Soon's own empty", async () => {
		const screen = await service().tasks.screen(T);
		expect(titles(screen.soonFar)).toEqual(["Start the blog", "Think about events"]);
		expect(titles(screen.soonNear)).toEqual(["Reply to Vanya", "Call mom"]);
		expect(screen.soon).toEqual([]);
		expect(screen.sections.soonFar?.map((s) => s.name)).toEqual([null, "Not processed"]);
		expect(screen.sections.soonNear?.map((s) => s.name)).toEqual([null, "Evening"]);
	});

	it("shows a dated task of either part on its day only", async () => {
		const screen = await service().tasks.screen("2026-12-02");
		expect(titles(screen.day.list)).toEqual(["Gym", "Dentist"]);
		expect(titles(screen.soonFar)).not.toContain("Dentist");
	});

	it("reads a part's column as columnView does any list, its sections in", async () => {
		const { tasks } = service();
		const screen = await tasks.screen(T);
		const far = tasks.columnView(screen, "soonFar");
		expect(far.sections).toEqual({ list: "soonFar", date: null });
		expect(far.groups.map((g) => g.name)).toEqual([null, "Not processed"]);
	});

	it("reads Soon's tasks without a date, and the assistant's Soon column, This month first", async () => {
		const { tasks } = service();
		expect(titles(await tasks.soonWithoutDateView())).toEqual(["Start the blog", "Think about events", "Reply to Vanya", "Call mom"]);
		expect(titles((await tasks.listed()).columns.soon)).toEqual(["Start the blog", "Think about events", "Reply to Vanya", "Call mom"]);
	});

	it("a later day's column is the near part's, with that day", async () => {
		const { tasks } = service();
		expect(tasks.dayColumn("2026-12-02")).toEqual({ list: "soonNear", date: "2026-12-02", sections: true });
		expect(tasks.columnSections("day", "2026-12-02")).toEqual({ list: "soonNear", date: "2026-12-02" });
	});

	it("names each part from the settings, and says where a task stands", async () => {
		const { tasks } = service({ soonSplit: true, sections: { ...DEFAULT_SETTINGS.sections, soonNear: "Next days" } });
		expect(tasks.listName("soonFar")).toBe("This month");
		expect(tasks.listName("soonNear")).toBe("Next days");
		const screen = await tasks.screen(T);
		const blog = named(screen, "Start the blog");
		expect(await tasks.placeOf(blog)).toEqual({ kind: "soonFar" });
		expect(await tasks.screenOf(blog)).toEqual({ kind: "list", list: "soonFar" });
		expect(tasks.placementOf(blog)).toEqual({ kind: "soonFar" });
		expect(tasks.placementTitle({ kind: "soonFar" })).toBe("This month");
	});

	it("says which part a task lies in, a dated one too; none outside the parts", async () => {
		const { tasks } = service();
		const day = await tasks.screen("2026-12-02");
		expect(day.day.list.map((i) => [i.title, tasks.soonPart(i)])).toEqual([["Gym", "soonNear"], ["Dentist", "soonFar"]]);
		expect(tasks.soonPart(named(await tasks.screen(T), "Someday"))).toBeNull();
	});

	it("a This month task dropped on a later day's list keeps its place in This month, in its section, with that day", async () => {
		const later = "2026-12-03";
		for (const group of [null, "Evening"]) {
			const { tasks, store } = service();
			const screen = await tasks.screen(T);
			await tasks.drop([{ key: named(screen, "Think about events").key, from: "soonFar" }], { kind: "group", list: "soonNear", date: later, group, before: null }, later);
			expect(store.text).toContain("#### Not processed\n- [ ] Think about events 📅 2026-12-03\n");
			const blog = named(await tasks.screen(T), "Start the blog");
			await tasks.drop([{ key: blog.key, from: "soonFar" }], { kind: "group", list: "soonNear", date: later, group, before: null }, later);
			expect(store.text).toContain("### This month\n- [ ] Start the blog 📅 2026-12-03\n");
		}
	});

	it("a This week task dropped on a later day's section goes there, with that day", async () => {
		const later = "2026-12-03";
		const { tasks, store } = service();
		const screen = await tasks.screen(T);
		await tasks.drop([{ key: named(screen, "Reply to Vanya").key, from: "soonNear" }], { kind: "group", list: "soonNear", date: later, group: "Evening", before: null }, later);
		expect(store.text).toContain("#### Evening\n- [ ] Call mom\n- [ ] Reply to Vanya 📅 2026-12-03\n");
	});

	it("drops a card on a part's title into that part, without a date", async () => {
		const { tasks } = service();
		const screen = await tasks.screen(T);
		expect(screen.titleDrops.soonFar).toEqual({ kind: "title", list: "soonFar", date: null });
		expect(screen.titleDrops.soon).toEqual({ kind: "title", list: "soonNear", date: null });
		const vanya = named(screen, "Reply to Vanya");
		await tasks.drop([{ key: vanya.key, from: "soonNear" }], screen.titleDrops.soonFar, T);
		const after = await tasks.screen(T);
		expect(titles(after.soonFar)).toEqual(["Start the blog", "Reply to Vanya", "Think about events"]);
	});

	it("offers both parts among the places a task is sent to, and sends it there", async () => {
		const { tasks } = service();
		const screen = await tasks.screen(T);
		const someday = named(screen, "Someday");
		const menu = tasks.menu(someday, "backlog", { today: T, day: T, offer: screen.offer });
		expect(menu.places.map((p) => p.kind)).toEqual(["inbox", "backlog", "soonFar", "soonNear", "now"]);
		await tasks.sendTo([someday.key], { kind: "soonNear" });
		expect(titles((await tasks.screen(T)).soonNear)).toEqual(["Reply to Vanya", "Someday", "Call mom"]);
	});

	it("moves «to Soon» from today into the near part", async () => {
		const { tasks } = service();
		const screen = await tasks.screen(T);
		await tasks.moveToSoon(named(screen, "Today's").key, T);
		expect(titles((await tasks.screen(T)).soonNear)).toEqual(["Reply to Vanya", "Today's", "Call mom"]);
	});

	it("searches the parts in their own groups, after Soon's place", async () => {
		const groups = await service().tasks.search("o");
		expect(groups.map((g) => g.list)).toEqual(["backlog", "soonFar", "soonNear", "now"]);
	});
});

describe("a part renamed in the settings", () => {
	it("keeps every task in its part: the heading is renamed in the file, no step of undo", async () => {
		const { tasks, store, settings } = service();
		const svc = new SettingsServiceImpl(settings, tasks);
		await svc.setSection("soonNear", "Неделя");
		expect(store.text).toContain("### Неделя\n- [ ] Reply to Vanya");
		expect(titles((await tasks.screen(T)).soonNear)).toEqual(["Reply to Vanya", "Call mom"]);
		await svc.setSection("soonNear", "This week");
		const back = await tasks.screen(T);
		expect(titles(back.soonNear)).toEqual(["Reply to Vanya", "Call mom"]);
		expect(titles(back.soonFar)).toEqual(["Start the blog", "Think about events"]);
	});

	const TWINS = ["## Now", "", "## Soon", "", "### This month", "- [ ] M1", "#### Work", "- [ ] M2 📅 2026-12-02", "### This week", "- [ ] W1", "#### Work", "- [ ] W2 📅 2026-12-02", "- [ ] W3", "", "## Backlog", "", "## Inbox", "", "## Done", ""].join("\n");

	it("moves nothing, whichever part stands first in the file, though a screen reads the file as it changes (#193)", async () => {
		const { tasks, store, settings } = service({ soonSplit: true }, TWINS);
		const reads: Promise<unknown>[] = [];
		tasks.onChange(() => reads.push(tasks.reader()));
		const svc = new SettingsServiceImpl(settings, tasks);
		for (const [key, name] of [["soonFar", "Месяц"], ["soonNear", "Неделя"], ["soon", "Скоро"]] as const) {
			await svc.setSection(key, name);
			await Promise.all(reads);
		}
		expect(store.text).toBe(TWINS.replace("This month", "Месяц").replace("This week", "Неделя").replace("## Soon", "## Скоро"));
	});

	it("is no step of undo: Undo takes back the change before it, and the old name typed again gives the file back", async () => {
		const store = new InMemoryTaskFileStore(TWINS);
		const settings = new FakeSettingsStore({ ...DEFAULT_SETTINGS, soonSplit: true });
		const history = new UndoHistory(store);
		const tasks = new TaskServiceImpl(store, settings, clock, history, undefined, memoryProjectsScreen({ subprojects: true }), undefined, true);
		const svc = new SettingsServiceImpl(settings, tasks);
		await tasks.createInPlace("New", { kind: "list", list: "soonFar", group: null, before: null });
		await svc.setSection("soonFar", "Месяц");
		await svc.setSection("backlog", "Потом");
		expect(await history.undo()).toBe("done");
		expect(store.text).toBe(TWINS.replace("This month", "Месяц").replace("## Backlog", "## Потом"));
		await svc.setSection("soonFar", "This month");
		await svc.setSection("backlog", "Backlog");
		expect(store.text).toBe(TWINS);
	});

	it("a section renamed or removed in a later day's column is so in both parts whose tasks the day shows; in This week's, there alone (#194)", async () => {
		const day = "2026-12-02";
		const { tasks, store } = service({ soonSplit: true }, TWINS);
		expect(await tasks.renameGroup("soonNear", "Work", "Job", day)).toBe(true);
		expect(store.text).toBe(TWINS.replaceAll("#### Work", "#### Job"));
		await tasks.removeGroup("soonNear", "Job", day);
		expect(store.text).not.toContain("####");
		const week = service({ soonSplit: true }, TWINS);
		await week.tasks.renameGroup("soonNear", "Work", "Job");
		expect(week.store.text).toContain("### This month\n- [ ] M1\n#### Work\n");
		const other = service({ soonSplit: true }, TWINS.replace("M2 📅 2026-12-02", "M2 📅 2026-12-03"));
		await other.tasks.renameGroup("soonNear", "Work", "Job", day);
		expect(other.store.text).toContain("### This month\n- [ ] M1\n#### Work\n");
	});
});

describe("a section made on a later day", () => {
	it("leaves a task due that day its time today", async () => {
		const { tasks, store } = service({}, "## Now\n\n- [ ] A 📅 2026-12-02\n- [ ] Timed 📅 2026-12-02 ⏰ 2026-11-30 18:00-19:00\n\n## Soon\n");
		const [first] = (await tasks.dayView("2026-12-02")).list;
		await tasks.createSection("Work", { kind: "day", date: "2026-12-02", group: null, before: first.key });
		expect(store.text).toContain("- [ ] Timed 📅 2026-12-02 ⏰ 2026-11-30 18:00-19:00");
		expect(store.text).toContain("#### Work\n- [ ] A 📅 2026-12-02");
	});
});

describe("a list or No section renamed in the settings", () => {
	it("keeps the list's tasks: its heading is renamed in the file, a space typed after the name dropped; new tasks go there", async () => {
		const { tasks, store, settings } = service();
		const svc = new SettingsServiceImpl(settings, tasks);
		await svc.setSection("inbox", "Входящие ");
		expect(titles((await tasks.screen(T)).inbox)).toEqual(["Idea"]);
		await tasks.createInPlace("New", { kind: "list", list: "inbox", group: null, before: null });
		expect(store.text).toContain("## Входящие\n\n- [ ] Idea\n- [ ] New");
		expect(store.text).not.toContain("## Inbox");
	});

	it("leaves the file alone when it has a heading of the new name already", async () => {
		const { tasks, store, settings } = service();
		await store.write((text) => `${text}\n## Later\n\n- [ ] Mine\n`);
		await new SettingsServiceImpl(settings, tasks).setSection("backlog", "Later");
		expect(store.text).toContain("## Backlog");
		expect(titles((await tasks.screen(T)).backlog)).toEqual(["Mine"]);
	});

	it("saves the names while there is no tasks file yet", async () => {
		const { tasks, settings } = service({}, null);
		const svc = new SettingsServiceImpl(settings, tasks);
		await svc.setSection("now", "Сегодня");
		await svc.setSection("soonNear", "Неделя");
		await svc.setUngrouped("Без секции");
		expect(settings.get()).toMatchObject({ sections: { now: "Сегодня", soonNear: "Неделя" }, groups: { ungrouped: "Без секции" } });
	});

	it("renames the headings of No section, so its tasks get no section of the old name", async () => {
		const { tasks, store, settings } = service({}, "## Inbox\n\n#### Morning\n- [ ] A\n\n#### No section\n- [ ] B\n");
		await new SettingsServiceImpl(settings, tasks).setUngrouped("Без секции");
		expect(store.text).toContain("#### Без секции\n- [ ] B");
		expect((await tasks.screen(T)).inbox.map((i) => i.group)).toEqual(["Morning", null]);
	});
});

describe("Split Soon switched", () => {
	it("off and on again: sections of one name in both parts keep their tasks each in its part, with its section", async () => {
		const file = "## Inbox\n\n## Now\n\n## Soon\n\n### This month\n- [ ] M1\n#### Work\n- [ ] M2\n### This week\n- [ ] W1\n#### Work\n- [ ] W2\n\n## Backlog\n\n## Done\n";
		const { tasks, store, settings } = service({ soonSplit: false }, file);
		await tasks.normalize();
		expect(store.text).toBe(file);
		expect(titles((await tasks.screen(T)).soon)).toEqual(["M1", "M2", "W1", "W2"]);
		await settings.update({ soonSplit: true });
		const view = await tasks.screen(T);
		expect([...view.soonFar!, ...view.soonNear!].map((i) => `${i.title} ${i.group}`)).toEqual(["M1 null", "M2 Work", "W1 null", "W2 Work"]);
	});

	const OLD = ["## Now", "", "## Soon", "", "- [ ] Loose", "- [ ] Gym 📅 2026-12-02", "### Old", "- [ ] Under old", "#### Evening", "- [ ] Call mom", "", "## Backlog", "", "## Inbox", "", "## Done", ""].join("\n");

	it("on, over a Soon without parts: every Soon task reads as This week's at once; the next write puts both headings at Soon's end and moves the tasks under This week, a #### section kept by name, an old ### left as text", async () => {
		const { tasks, store } = service({ soonSplit: true }, OLD);
		await tasks.normalize();
		expect(store.text).toBe(OLD);
		const screen = await tasks.screen(T);
		expect(titles(screen.soonNear)).toEqual(["Loose", "Under old", "Call mom"]);
		expect(titles(screen.soonFar)).toEqual([]);
		await tasks.createInSoon("New");
		expect(store.text).toBe(
			["## Now", "", "## Soon", "", "### Old", "### This week", "- [ ] Loose", "- [ ] Gym 📅 2026-12-02", "- [ ] Under old", "- [ ] New", "#### Evening", "- [ ] Call mom", "### This month", "", "## Backlog", "", "## Inbox", "", "## Done", ""].join("\n"),
		);
	});

	it("off, over a split file: nothing moves, the part headings read as text", async () => {
		const { tasks, store } = service({ soonSplit: false });
		await tasks.normalize();
		expect(store.text).toBe(FILE);
	});
});

describe("the funnel with Soon split", () => {
	it("walks Inbox, This month, This week, the day: one stop at a time", () => {
		const { days } = service();
		expect(days.stepFunnel({ mode: "inbox", date: T }, 1)).toEqual({ mode: "soonFar", date: T });
		expect(days.stepFunnel({ mode: "soonFar", date: T }, 1)).toEqual({ mode: "soonNear", date: T });
		expect(days.stepFunnel({ mode: "soonNear", date: T }, 1)).toEqual({ mode: "calendar", date: T });
		expect(days.stepFunnel({ mode: "soonFar", date: T }, -1)).toEqual({ mode: "inbox", date: T });
	});

	it("brings a list into sight and names the lists a field stands in by the setting, nothing handed in", () => {
		const { days } = service();
		expect(days.funnelPlaceShowing("soonNear", "inbox")).toBe("soonFar");
		expect(days.viewEntryLists("twoColumns", "soonFar")).toEqual(["soonFar", "soonNear"]);
		const whole = service({ soonSplit: false }).days;
		expect(whole.funnelPlaceShowing("day", "inbox")).toBe("soon");
		expect(whole.viewEntryLists("twoColumns", "inbox")).toEqual(["inbox", "backlog", "soon"]);
	});

	it("keeps a place the device saved under the other Soon as the one it stands for", async () => {
		const { tasks } = service();
		await tasks.setFunnelPlace("soon");
		expect(tasks.firstPlace()).toBe("soonNear");
		const whole = service({ soonSplit: false }).tasks;
		await whole.setFunnelPlace("soonFar");
		expect(whole.firstPlace()).toBe("soon");
	});

	it("lays out the view's columns with both parts in Soon's place", async () => {
		const { tasks } = service();
		const { view } = await tasks.funnelView(true);
		expect(view.layout.columns.map((c) => c.id)).toEqual(["inbox", "soonFar", "soonNear", "day", "timeline"]);
		expect(view.layout.columns.map((c) => c.lists.map((l) => l.title))).toEqual([["Inbox", "Backlog"], ["This month"], ["This week"], [null], []]);
	});
});

describe("Soon whole, as before", () => {
	it("reads no part: Soon's tasks in Soon, the part headings as text, no part in any answer", async () => {
		const { tasks } = service({ soonSplit: false });
		const screen = await tasks.screen(T);
		expect(titles(screen.soon)).toEqual(["Reply to Vanya", "Call mom", "Start the blog", "Think about events"]);
		expect("soonFar" in screen).toBe(false);
		expect(Object.keys(screen.sections)).toEqual(["inbox", "backlog", "now", "soon"]);
		expect(tasks.funnel().split).toBe(false);
	});
});

describe("a later day's section only This month has", () => {
	const DAY = "2026-12-02";
	const text = FILE.replace("- [ ] Think about events", "- [ ] Think about events\n- [ ] Passport 📅 2026-12-02");
	const place = { kind: "day", date: DAY, group: "Not processed" } as const;
	const part = (file: string, heading: string) => file.split(`### ${heading}\n`)[1].split(/\n(?=###? )/)[0];

	it("takes a task typed in it, before its task or at its end: the section opens in This week", async () => {
		for (const before of [true, false]) {
			const { tasks, store } = service({ soonSplit: true }, text);
			const passport = named(await tasks.screen(DAY), "Passport");
			await tasks.createWithId("Photo", { ...place, before: before ? passport.key : null }, null);
			expect(part(store.text!, "This week")).toContain("#### Not processed\n- [ ] Photo 📅 2026-12-02");
			expect(part(store.text!, "This month")).toBe(part(text, "This month"));
			expect(named(await tasks.screen(DAY), "Photo").group).toBe("Not processed");
		}
	});

	it("takes a card dropped in it, alone or in a stack", async () => {
		for (const names of [["Idea"], ["Idea", "Someday"]]) {
			const { tasks, store } = service({ soonSplit: true }, text);
			const screen = await tasks.screen(DAY);
			await tasks.drop(names.map((name) => ({ key: named(screen, name).key, from: originOf(named(screen, name))! })), { kind: "group", list: "soonNear", date: DAY, group: "Not processed", before: named(screen, "Passport").key }, DAY);
			expect(part(store.text!, "This week")).toContain(`#### Not processed\n${names.map((name) => `- [ ] ${name} 📅 2026-12-02`).join("\n")}`);
		}
	});

	it("a section named before its task opens after the week's, the month's task staying where it is", async () => {
		const { tasks, store } = service({ soonSplit: true }, text);
		const passport = named(await tasks.screen(DAY), "Passport");
		await tasks.createSection("Papers", { kind: "day", date: DAY, group: "Not processed", before: passport.key });
		expect(part(store.text!, "This week")).toMatch(/#### Papers$/);
		expect(part(store.text!, "This month")).toBe(part(text, "This month"));
	});

	it("is renamed and removed where it is", async () => {
		const { tasks, store } = service({ soonSplit: true }, text);
		await tasks.renameGroup("soonNear", "Not processed", "Papers");
		expect(part(store.text!, "This month")).toContain("#### Papers\n- [ ] Think about events");
		await tasks.removeGroup("soonNear", "Papers");
		expect(store.text).not.toContain("Papers");
		expect(store.text).toContain("- [ ] Passport 📅 2026-12-02");
	});
});
