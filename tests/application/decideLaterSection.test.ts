import { describe, expect, it } from "vitest";
import type { ColumnList, DropTo, GroupName, ListCard, ScreenView, TaskItem } from "../../core/application/contracts";
import { type EntryLook, QuickEntry } from "../../core/application/QuickEntry";
import type { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { projectNodeOf } from "../../core/application/projectsScreen";
import { DECIDE_LATER_GROUP } from "../../core/domain/decideLater";
import { memoryCore } from "../../obsidian/memoryCore";

const T = "2026-12-23";
const LATER = "2026-12-26";
const clock = { now: () => new Date(2026, 11, 23, 12, 0) };

const PLAIN = `## Now

- [ ] Loose 📅 ${T}

#### Home

- [ ] Wash 📅 ${T}
- [ ] Iron 📅 ${T}

#### Work

- [ ] Write 📅 ${T}

## Soon

- [ ] Ride 📅 ${LATER}
`;
/** The same lists with tasks put off to today and to the later day. */
const WITH_PUT_OFF = PLAIN.replace("- [ ] Loose", `- [ ] Early 🤔 3 📅 ${T}\n- [ ] Loose`).replace(`- [ ] Loose 📅 ${T}\n`, `- [ ] Loose 📅 ${T}\n- [ ] Late 🤔 7 📅 ${T}\n\t- [ ] Step\n`).replace("- [ ] Ride", `- [ ] Muse 🤔 3 📅 ${LATER}\n- [ ] Ride`);

function setup(text = WITH_PUT_OFF) {
	const { core, file } = memoryCore(text, clock);
	const { tasks } = core;
	const item = async (title: string): Promise<TaskItem> => (await tasks.search(title)).flatMap((group) => group.hits).find((hit) => hit.item.title === title)!.item;
	const screen = (day = T): Promise<ScreenView> => tasks.screen(day);
	const column = async (day = T): Promise<ColumnList> => tasks.columnView(await screen(day), "day");
	/** The titles under each heading of the file's list. */
	const written = (list: string): Record<string, string[]> => {
		const lines = file.text!.split(`## ${list}\n`)[1].split(/\n## /)[0].split("\n");
		const found: Record<string, string[]> = {};
		let at = "";
		for (const line of lines) {
			if (line.startsWith("#### ")) found[(at = line.slice(5))] = [];
			else if (line.startsWith("- [")) (found[at] ??= []).push(line.slice(6).replace(/ (?:📅|🤔|🗂).*$/u, ""));
		}
		return found;
	};
	return { core, tasks, file, item, screen, column, written };
}

const drawn = (list: ColumnList) => list.groups.map((g) => [g.name, g.header, g.items.map((i) => i.title)]);

describe("the Decide later section of a day", () => {
	it("is the last group, with an identity, a title and no menu; its tasks' own section stays none", async () => {
		const list = await setup().column();
		const last = list.groups[list.groups.length - 1];
		expect(last).toMatchObject({ id: "decideLater", kind: "decideLater", title: "Decide later", name: DECIDE_LATER_GROUP, menu: null, reorder: false, header: true, empty: false });
		expect(last.items.map((i) => [i.title, i.group, i.decideLater])).toEqual([["Early", null, 3], ["Late", null, 7]]);
		expect(last.rows.map((r) => [r.item.title, r.level])).toEqual([["Early", 0], ["Late", 0], ["Step", 1]]);
		expect(list.groups.map((g) => [g.kind, g.title])).toEqual([["none", "No section"], ["section", "Home"], ["section", "Work"], ["decideLater", "Decide later"]]);
	});

	it("leaves the other groups exactly as they are without it, today and on a later day", async () => {
		for (const day of [T, LATER]) {
			const plain = await setup(PLAIN).column(day);
			const list = await setup().column(day);
			expect(drawn({ ...list, groups: list.groups.slice(0, -1) })).toEqual(drawn(plain));
			expect(plain.groups.some((g) => g.kind === "decideLater")).toBe(false);
		}
	});

	it("puts no header over the day's own tasks where no other section shows; readers of one flag for all see the headers on", async () => {
		const list = await setup(`## Now\n\n- [ ] A 📅 ${T}\n- [ ] B 🤔 3 📅 ${T}\n`).column();
		expect(list.showsHeaders).toBe(true);
		expect(list.groups.map((g) => [g.kind, g.header, g.reorder])).toEqual([["none", false, false], ["decideLater", true, false]]);
	});

	it("stands alone on a day of nothing else", async () => {
		const list = await setup(`## Now\n\n- [ ] B 🤔 3 📅 ${T}\n`).column();
		expect(list.groups.map((g) => g.kind)).toEqual(["decideLater"]);
	});

	it("never meets a section Max named the same, whose tasks stay its own", async () => {
		const text = `## Now\n\n- [ ] B 🤔 3 📅 ${T}\n\n#### Decide later\n\n- [ ] A 📅 ${T}\n`;
		const { column, core, item, written } = setup(text);
		const list = await column();
		expect(list.groups.map((g) => [g.kind, g.title, g.items.map((i) => i.title)])).toEqual([["section", "Decide later", ["A"]], ["decideLater", "Decide later", ["B"]]]);
		expect(new Set(list.groups.map((g) => g.id)).size).toBe(2);
		await core.tasks.toSection([(await item("B")).key], "Decide later ");
		expect(written("Now")).toEqual({ "Decide later": ["A", "B"] });
	});

	it("has a name no heading can hold", () => {
		expect(DECIDE_LATER_GROUP.trim()).toBe("Decide later");
		expect(DECIDE_LATER_GROUP).not.toBe("Decide later");
	});

	it("is offered as no section, and its tasks add none to the offer", async () => {
		const { offer } = await setup().screen();
		expect(offer).toEqual((await setup(PLAIN).screen()).offer);
	});

	it("offers none of its tasks to Best task, which still finds each in its list", async () => {
		const listed = await (setup().tasks as TaskServiceImpl).listed();
		expect(listed.columns.today.map((i) => i.title)).toEqual(["Loose", "Wash", "Iron", "Write"]);
		expect(listed.lists.now!.map((i) => i.title)).toContain("Late");
	});

	it("shows its tasks in the search and by project as any dated task", async () => {
		const { item } = setup();
		expect((await item("Late")).day).toBe(T);
		expect((await item("Step")).decideLater).toBeNull();
	});
});

/** Every way a frontend can address the section as a place. */
describe("what is put in the Decide later section goes to the end of the last section above it", () => {
	const into = (before: TaskItem | null = null): DropTo => ({ kind: "place", column: "day", place: { kind: "task", group: DECIDE_LATER_GROUP, before: before?.key ?? null } });

	it("a card dropped on it, before one of its cards or at its end", async () => {
		for (const before of [null, "Late"]) {
			const { tasks, item, written } = setup();
			await tasks.drop([{ key: (await item("Loose")).key, from: "day" }], into(before === null ? null : await item(before)), T);
			expect(written("Now")).toEqual({ "": ["Early", "Late"], Home: ["Wash", "Iron"], Work: ["Write", "Loose"] });
		}
	});

	it("its own card let go elsewhere in it: an ordinary placing", async () => {
		const { tasks, item, written } = setup();
		await tasks.drop([{ key: (await item("Late")).key, from: "day" }], into(await item("Early")), T);
		expect(written("Now").Work).toEqual(["Write", "Late"]);
		expect((await item("Late")).decideLater).toBeNull();
	});

	it("several cards, and the preview of a drop", async () => {
		const { tasks, item, written } = setup();
		const cards = [{ key: (await item("Loose")).key, from: "day" as const }, { key: (await item("Wash")).key, from: "day" as const }];
		const [landing] = await tasks.landing(cards.slice(0, 1), into(), T);
		expect(landing).toMatchObject({ kind: "list", column: "day", group: "Work", index: 1 });
		await tasks.drop(cards, into(), T);
		expect(written("Now").Work).toEqual(["Write", "Loose", "Wash"]);
	});

	it("on a later day, the end of that day's last section", async () => {
		const { tasks, item, written } = setup();
		await tasks.drop([{ key: (await item("Loose")).key, from: "day" }], into(), LATER);
		expect(written("Soon")).toEqual({ "": ["Muse", "Ride", "Loose"] });
	});

	it("a new task, whichever way its place is said", async () => {
		const { tasks, written } = setup();
		await tasks.createInPlace("New", { kind: "day", date: T, group: DECIDE_LATER_GROUP, before: null });
		await tasks.createInPlace("Newer", { kind: "list", list: "now", group: DECIDE_LATER_GROUP, before: null });
		expect(written("Now").Work).toEqual(["Write", "New", "Newer"]);
	});

	it("a new section, which takes none of the tasks put off", async () => {
		const { tasks, written, column } = setup();
		await tasks.createSection("Rest", { kind: "day", date: T, group: DECIDE_LATER_GROUP, before: null });
		await tasks.createSection("Top", { kind: "day", date: T, group: null, before: null });
		expect(Object.keys(written("Now"))).toEqual(["", "Top", "Home", "Work", "Rest"]);
		expect((await column()).groups.map((g) => g.title)).toContain("Rest");
		expect((await column()).groups[(await column()).groups.length - 1].items.map((i) => i.title)).toEqual(["Early", "Late"]);
	});

	it("a section over the day's own tasks swallows no task put off", async () => {
		const { tasks, item, column } = setup();
		await tasks.createSection("Top", { kind: "day", date: T, group: null, before: (await item("Loose")).key });
		const groups = (await column()).groups;
		expect(groups.find((g) => g.name === "Top")!.items.map((i) => i.title)).toEqual(["Loose"]);
		expect(groups[groups.length - 1].items.map((i) => i.title)).toEqual(["Early", "Late"]);
	});

	it("a section moved before it goes last; it is itself never moved, renamed or removed", async () => {
		const { tasks, file, written } = setup();
		const before = (await setup().screen(), file.text);
		await tasks.moveGroup("now", DECIDE_LATER_GROUP, "end");
		expect(await tasks.renameGroup("now", DECIDE_LATER_GROUP, "X")).toBe(false);
		await tasks.removeGroup("now", DECIDE_LATER_GROUP);
		expect(file.text).toBe(before);
		await tasks.moveGroup("now", "Home", { before: DECIDE_LATER_GROUP });
		expect(Object.keys(written("Now")).slice(-2)).toEqual(["Work", "Home"]);
	});

	it("under a filter, the last section the filter shows", async () => {
		const text = WITH_PUT_OFF.replace("- [ ] Wash", "- [ ] Wash 🗂️ House").replace("- [ ] Late 🤔 7", "- [ ] Late 🤔 7 🗂️ House");
		const { tasks, item, written } = setup(text);
		const node = (await item("Wash")).project;
		expect(node?.name).toBe("House");
		await tasks.drop([{ key: (await item("Late")).key, from: "day" }], into(await item("Late")), T, projectNodeOf("House"));
		expect(written("Now").Home).toEqual(["Wash", "Late", "Iron"]);
	});
});

describe("the entry field beside the Decide later section", () => {
	/** The entry over the day's column as `memoryCore` reads it; `flagged`: the sections of a host with one flag for all headers. */
	async function entry(text: string, flagged: boolean) {
		const { core } = setup(text);
		const list = core.tasks.columnView(await core.tasks.screen(T), "day");
		const cards: ListCard[] = list.groups.flatMap((g) => g.rows.map(({ item, level }) => ({ key: item.key, id: item.id, level, group: g.name })));
		const sections: GroupName[] = list.groups.filter((g) => (flagged ? list.showsHeaders : g.header)).map((g) => g.name);
		const look: EntryLook = { cards: (c) => (c === "day" ? cards : []), sections: (c) => (c === "day" ? sections : []), sectioned: (c) => c === "day", day: () => T, today: () => T, shown: () => ["day"] };
		const items = new Map(list.groups.flatMap((g) => g.rows.map(({ item }) => [item.title, item] as const)));
		return { quick: new QuickEntry(core.tasks, look), item: (title: string) => items.get(title)!, cards };
	}
	const ONLY = `## Now\n\n- [ ] A 📅 ${T}\n- [ ] B 🤔 3 📅 ${T}\n`;
	const ALONE = `## Now\n\n- [ ] B 🤔 3 📅 ${T}\n`;

	it("opens at the end of the last section above it, however the end is asked for", async () => {
		for (const flagged of [true, false]) {
			const { quick, item } = await entry(WITH_PUT_OFF, flagged);
			const asks = [
				() => quick.openAtEnd("day"),
				() => quick.openFromPlus(),
				() => quick.openAbove("day", DECIDE_LATER_GROUP),
				() => quick.openIn("day", DECIDE_LATER_GROUP),
				() => quick.openAtDrop("day", { kind: "place", column: "day", place: { kind: "task", group: DECIDE_LATER_GROUP, before: item("Late").key } }),
				() => quick.choosePlace({ kind: "inbox" }) && quick.choosePlace({ kind: "now" }),
			];
			for (const ask of asks) {
				ask();
				expect(quick.state!.spot).toEqual({ kind: "list", column: "day", place: { kind: "gap", index: 4, level: 0, group: "Work" } });
			}
			expect(quick.listEntry("day")!.at).toMatchObject({ kind: "in", card: 4 });
		}
	});

	it("stands under the day's own tasks where no other section shows, above the section where there are none", async () => {
		for (const flagged of [true, false]) {
			const only = (await entry(ONLY, flagged)).quick;
			only.openAtEnd("day");
			expect(only.state!.spot).toMatchObject({ place: { index: 1, group: null } });
			expect(only.listEntry("day")!.at).toMatchObject({ kind: "in", section: 0, card: 1 });
			const alone = (await entry(ALONE, flagged)).quick;
			alone.openAtEnd("day");
			expect(alone.state!.spot).toMatchObject({ place: { index: 0, group: null } });
			expect(alone.listEntry("day")!.at).toEqual({ kind: "top" });
		}
	});

	it("a card put off is renamed where it stands; the line after it opens above the section, a step's stays under its task", async () => {
		const { quick, item } = await entry(WITH_PUT_OFF, true);
		quick.open(quick.renameSpot(item("Early"), false)!, item("Early"));
		expect(quick.state!.spot).toMatchObject({ place: { index: 4, group: DECIDE_LATER_GROUP } });
		expect(quick.listEntry("day")!.at).toEqual({ kind: "in", section: 3, card: 4, keepsPlate: false });
		quick.enter();
		expect(quick.state!.spot).toMatchObject({ place: { index: 4, group: "Work" } });
		quick.open(quick.subtaskSpot(item("Late").key));
		expect(quick.state).toMatchObject({ canOutdent: false, spot: { place: { index: 7, level: 1, group: DECIDE_LATER_GROUP } } });
		quick.toggleSection();
		expect(quick.state!.spot).toMatchObject({ place: { index: 4, group: "Work" } });
	});
});

describe("the whole task's repeat on its steps", () => {
	it("a step carries its top task's rule, day and whether it may repeat, apart from its own", async () => {
		const { item } = setup(`## Now\n\n- [ ] Gym 📅 ${T} 🔁 every day\n\t- [ ] Warm\n\t\t- [ ] Stretch\n- [ ] Plain 📅 ${T}\n\t- [ ] Part\n`);
		const rule = (await item("Gym")).repeat;
		expect(rule).not.toBeNull();
		for (const title of ["Gym", "Warm", "Stretch"]) {
			const found = await item(title);
			expect(found.whole).toEqual({ repeat: rule, repeatDay: T, repeatable: true });
			expect(found.can.decideLater).toBe(false);
		}
		expect((await item("Stretch")).repeat).toBeNull();
		expect([(await item("Gym")).repeatable, (await item("Stretch")).repeatable]).toEqual([true, false]);
		expect((await item("Part")).can.decideLater).toBe(true);
	});
});
