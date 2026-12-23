import { describe, expect, it } from "vitest";
import { itemLevels, toItem } from "../../core/application/taskItems";
import { DayBoundary } from "../../core/domain/DayBoundary";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰" };
const SECTIONS = { inbox: "Inbox", now: "Now", soon: "Soon", done: "Done" };
const T = "2026-10-30";

function parse(text: string): TaskDocument {
	return TaskDocument.parse(text, SECTIONS, M);
}

const queried = parse("## Now\n- [ ] Plain\n- [/] Slotted today ⏰ 2026-10-30 10:00-11:00\n\n## Soon\n\n## Done\n");
const TRIP = "## Now\n- [ ] Trip 📅 2026-11-03\n\t- [x] Compare\n\t- [/] Seats\n\t\t- [ ] Window\n\t\tnote\n\t- [ ] Pay\n- [ ] Call\n\n## Soon\n- [ ] Later\n\n## Done\n";
const described = parse([
	"## Now",
	"- [ ] Задача 1",
	"\t- Описание её",
	"\t- Ещё её описание",
	"\t- [ ] Задача 2 (подзадача)",
	"\t\t- Описание подзадачи",
	"\t- Снова описание задачи 1",
	"- [ ] Другая",
	"",
	"## Soon",
	"",
	"## Done",
	"",
].join("\n"));

describe("toItem", () => {
	it("carries the key and the fields the UI shows", () => {
		expect(toItem(queried.tasks("now")[1], T)).toEqual({
			id: queried.tasks("now")[1].id,
			key: { section: "now", index: 1, path: [], raw: "- [/] Slotted today ⏰ 2026-10-30 10:00-11:00", id: queried.tasks("now")[1].id },
			text: "Slotted today",
			title: "Slotted today",
			shownTitle: "Slotted today",
			status: "inProgress",
			closedOn: null,
			dueDate: null,
			slot: { date: T, start: 600, end: 660 },
			durationMin: 60,
			reminder: "notification",
			repeat: null,
			open: true,
			repeatable: true,
			decideLater: null,
			whole: { repeat: null, repeatDay: T, repeatable: true },
			labels: [],
			colors: [],
			group: null,
			project: null,
			projects: [],
			list: "now",
			isSubtask: false,
			day: T,
			repeatDay: T,
			can: { postpone: true, removeDue: false, remind: true, stop: false, addDescription: true, fold: false, resize: true, setProject: true, firstStep: true, move: true, toList: false, annotate: true, decideLater: true },
			drawnOn: null,
			card: { text: "Slotted today", title: "Slotted today", over: null, step: null, inProgress: true, hasDescription: false, colors: [] },
			block: { text: "Slotted today", title: "Slotted today", step: null },
			firstStepCard: { text: "", title: "", over: "first in „Slotted today“", step: null, inProgress: true, hasDescription: false, colors: [] },
			stepSubtaskCard: null,
			subtasks: [],
			allSubtasks: [],
			progress: null,
			collapsed: false,
			parentText: null,
			parentKey: null,
			description: null,
		});
	});

	it("a new rule's day: the day setRepeat anchors at, its due date, else its slot's by the day's boundary; else today", () => {
		const doc = parse("## Now\n- [ ] Due 📅 2026-11-03\n- [ ] Slot ⏰ 2026-11-07 10:00\n- [ ] Late ⏰ 2026-11-07 02:00\n- [ ] Plain\n\n## Soon\n\n## Done\n");
		const days = (boundary?: DayBoundary) => doc.tasks("now").map((e) => toItem(e, T, undefined, null, boundary).repeatDay);
		expect(days()).toEqual(["2026-11-03", "2026-11-07", "2026-11-07", T]);
		expect(days(new DayBoundary(4))).toEqual(["2026-11-03", "2026-11-07", "2026-11-06", T]);
	});

	it("tells the list a task is in and whether it is a subtask, a subtask's list its task's", () => {
		const trip = toItem(parse(TRIP).tasks("now")[0], T);
		const later = toItem(parse(TRIP).tasks("soon")[0], T);
		expect([trip.list, trip.isSubtask]).toEqual(["now", false]);
		expect([later.list, later.isSubtask]).toEqual(["soon", false]);
		expect(trip.subtasks.map((s) => [s.list, s.isSubtask])).toEqual([["now", true], ["now", true]]);
		expect(trip.subtasks[0].subtasks.map((s) => [s.list, s.isSubtask])).toEqual([["now", true]]);
	});

	it("tells whether the task may repeat: an open whole task; not a subtask, nor a closed task", () => {
		const d = TaskDocument.parse("## Now\n- [ ] A\n\t- [ ] A1\n- [x] B\n- [-] C\n- [/] D\n", SECTIONS, M);
		const [a, b, c, dd] = d.tasks("now");
		expect([toItem(a, T).repeatable, toItem(a, T).subtasks[0].repeatable, toItem(b, T).repeatable, toItem(c, T).repeatable, toItem(dd, T).repeatable]).toEqual([true, false, false, false, true]);
	});

	it("tells whether the task is open: todo or in progress, not done nor given up", () => {
		const d = parse("## Now\n- [ ] A\n- [/] B\n- [x] C\n- [-] D\n");
		expect(d.tasks("now").map((e) => toItem(e, T).open)).toEqual([true, true, false, false]);
	});

	it("shows the open subtasks and counts the done ones among those not given up", () => {
		const item = toItem(parse("## Now\n- [ ] A\n  - [x] B\n  - [-] C\n  - [ ] D\n").tasks("now")[0], T);
		expect(item.progress).toEqual({ done: 1, total: 2 });
		expect(item.subtasks.map((s) => [s.text, s.parentText, s.key.path])).toEqual([["D", "A", [2]]]);
		expect(toItem(parse(TRIP).tasks("now")[1], T).progress).toBeNull();
	});

	it("carries every subtask too, done and given up ones among them, in file order", () => {
		const item = toItem(parse("## Now\n- [ ] A\n  - [x] B\n    - [ ] B1\n  - [-] C\n  - [ ] D\n").tasks("now")[0], T);
		expect(item.allSubtasks.map((s) => [s.text, s.status, s.key.path])).toEqual([["B", "done", [0]], ["C", "cancelled", [1]], ["D", "todo", [2]]]);
		expect(item.allSubtasks[0].allSubtasks.map((s) => [s.text, s.parentText])).toEqual([["B1", "B"]]);
		expect(item.subtasks).toEqual([item.allSubtasks[2]]);
	});

	it("tells a task is collapsed only while it has an open subtask to fold", () => {
		const d = TaskDocument.parse("## Now\n- [ ] A 📁\n  - [ ] B\n- [ ] C 📁\n  - [x] D\n- [ ] E\n  - [ ] F\n", SECTIONS, { ...M, collapsed: "📁" });
		expect(d.tasks("now").map((e) => toItem(e, T).collapsed)).toEqual([true, false, false]);
		expect(toItem(d.tasks("now")[0], T).subtasks.map((s) => s.text)).toEqual(["B"]);
	});

	/** Max, issue #71: a folded card is the step he looks at, so its dot and its description mark are the step's. */
	it("marks a card with its own task's progress and description, a folded card with its shown step's", () => {
		const doc = TaskDocument.parse("## Now\n- [/] Going\n\t- Notes\n- [/] Folded 📁\n\t- Task notes\n\t- [ ] Step\n- [ ] Busy 📁\n\t- [/] Working\n\t\t- Step notes\n- [ ] Plain\n", SECTIONS, { ...M, collapsed: "📁" });
		const cards = doc.tasks("now").map((e) => toItem(e, T).card);
		expect(cards.map((c) => [c.over, c.inProgress, c.hasDescription])).toEqual([[null, true, true], ["Folded", false, true], ["Busy", true, true], [null, false, false]]);
	});

	/** Max, issue #100: a folded card's description mark says the step or a task of its chain has notes. */
	it("marks a folded card with a description when a task between it and its step has one", () => {
		const doc = TaskDocument.parse("## Now\n- [ ] Top 📁\n\t- [ ] Middle\n\t\t- Middle notes\n\t\t- [ ] Step\n- [ ] Bare 📁\n\t- [ ] Middle\n\t\t- [ ] Step\n", SECTIONS, { ...M, collapsed: "📁" });
		expect(doc.tasks("now").map((e) => toItem(e, T).card.hasDescription)).toEqual([true, false]);
	});

	it("carries the description of the task and of its subtasks", () => {
		expect(toItem(described.tasks("now")[0], T).description).toBe("- Описание её\n- Ещё её описание\n- Снова описание задачи 1");
		expect(toItem(described.tasks("now")[0], T).subtasks[0].description).toBe("- Описание подзадачи");
		expect(toItem(described.tasks("now")[1], T).description).toBeNull();
	});
});

describe("toItem on a day", () => {
	const d = parse("## Now\n- [ ] Plain\n- [ ] Due today 📅 2026-10-30\n- [ ] Due later 📅 2026-11-03\n\n## Soon\n- [ ] Undated\n- [ ] Dated 📅 2026-11-03\n- [ ] On a slot 📅 2026-11-04 ⏰ 2026-11-02 10:00\n\n## Done\n- [x] Closed 📅 2026-11-03\n");

	it("stands on its slot's day, on today in Now, else on its due date", () => {
		expect(d.tasks("now").map((e) => toItem(e, T).day)).toEqual([T, T, T]);
		expect(d.tasks("soon").map((e) => toItem(e, T).day)).toEqual([null, "2026-11-03", "2026-11-02"]);
		expect(toItem(parse(TRIP).tasks("now")[0], T).subtasks.map((s) => s.day)).toEqual([T, T]);
	});

	it("may be put off unless done, and its due date taken off unless it has none or today's", () => {
		const pick = ({ postpone, removeDue, remind }: ReturnType<typeof toItem>["can"]) => ({ postpone, removeDue, remind });
		expect(d.tasks("now").map((e) => pick(toItem(e, T).can))).toEqual([
			{ postpone: true, removeDue: false, remind: false },
			{ postpone: true, removeDue: false, remind: false },
			{ postpone: true, removeDue: true, remind: false },
		]);
		expect(pick(toItem(d.tasks("soon")[0], T).can)).toEqual({ postpone: true, removeDue: false, remind: false });
		expect(pick(toItem(d.tasks("done")[0], T).can)).toEqual({ postpone: false, removeDue: true, remind: false });
		expect(toItem(d.tasks("now")[0], T).can).not.toHaveProperty("setPriority");
		expect(toItem(d.tasks("now")[0], T).can).not.toHaveProperty("setLabels");
	});

	it("has a title with each link's word in its place", () => {
		const linked = parse("## Now\n- [ ] Позвонить [[Люди/Петя|Пете]] про [договор](https://x.ru)\n\n## Soon\n\n## Done\n");
		expect(toItem(linked.tasks("now")[0], T).title).toBe("Позвонить Пете про договор");
	});

	it("reminds only on a time", () => {
		expect(d.tasks("soon").map((e) => toItem(e, T).can.remind)).toEqual([false, false, true]);
	});

	it("is moved as a whole (a list, a day, a section) only as a task out of Done; a subtask stands under its task", () => {
		const d = parse("## Now\n- [ ] A\n\t- [ ] A1\n- [/] B\n\n## Soon\n- [x] Closed in Soon\n\n## Done\n- [x] C\n- [-] D\n");
		const [a, b] = d.tasks("now").map((e) => toItem(e, T));
		expect([a.can.move, a.subtasks[0].can.move, b.can.move]).toEqual([true, false, true]);
		expect(d.tasks("done").map((e) => toItem(e, T).can.move)).toEqual([false, false]);
	});

	it("is sent to a list (Inbox, Backlog, Soon) as it is only when it moves and stands on no time: a timed task's time comes off first", () => {
		const d = parse("## Now\n- [ ] A\n\t- [ ] A1\n- [ ] B ⏰ 2026-11-18 10:00-11:00\n\n## Soon\n- [ ] C 📅 2026-11-20\n\n## Done\n- [x] D\n");
		const [a, b] = d.tasks("now").map((e) => toItem(e, T));
		const [c] = d.tasks("soon").map((e) => toItem(e, T));
		expect([a.can.toList, a.subtasks[0].can.toList, b.can.toList, c.can.toList]).toEqual([true, false, false, true]);
		expect(d.tasks("done").map((e) => toItem(e, T).can.toList)).toEqual([false]);
	});

	it("takes a point, a context line or the work trace in its description only while open, a subtask too", () => {
		const d = parse("## Now\n- [ ] A\n\t- [ ] A1\n\t- [x] A2\n- [/] B\n- [-] C\n\n## Done\n- [x] D\n");
		const [a, b, c] = d.tasks("now").map((e) => toItem(e, T));
		expect([a.can.annotate, a.allSubtasks[0].can.annotate, a.allSubtasks[1].can.annotate, b.can.annotate, c.can.annotate]).toEqual([true, true, false, true, false]);
		expect(d.tasks("done").map((e) => toItem(e, T).can.annotate)).toEqual([false]);
	});
});

describe("toItem of a title starting with p1 (issue #73)", () => {
	it("keeps the p1 in its text and paints nothing for it", () => {
		const d = TaskDocument.parse("## Now\n- [ ] p1 A\n", SECTIONS, { ...M });
		const item = toItem(d.tasks("now")[0], T, itemLevels([]));
		expect(item).toMatchObject({ text: "p1 A", title: "p1 A", colors: [] });
		expect(item).not.toHaveProperty("priority");
	});
});

describe("toItem with labels", () => {
	const URGENT = { name: "Срочное", color: "orange", titlePrefix: "" } as const;
	const IMPORTANT = { name: "Важное", color: "red", titlePrefix: "" } as const;
	const levels = itemLevels([IMPORTANT, URGENT]);
	const markers = { ...M, labelTag: "label", labels: ["Важное", "Срочное"] };

	it("gives the task's labels in the settings' order, whatever order the line has them in", () => {
		const d = TaskDocument.parse("## Now\n- [ ] A #label/Срочное #label/Важное\n", SECTIONS, markers);
		expect(toItem(d.tasks("now")[0], T, levels)).toMatchObject({ text: "A", labels: [IMPORTANT, URGENT], colors: [IMPORTANT.color, URGENT.color] });
	});

	/** Max, issue #71: a folded card shows its task's labels and its shown step's together. */
	it("colours a folded card with its task's labels and its shown step's together, in the settings' order", () => {
		const d = TaskDocument.parse("## Now\n- [ ] A #label/Срочное 📁\n\t- [ ] Step #label/Важное #label/Срочное\n- [ ] B 📁\n\t- [ ] Step\n", SECTIONS, { ...markers, collapsed: "📁" });
		const [a, b] = d.tasks("now").map((e) => toItem(e, T, levels));
		expect([a.colors, a.card.colors]).toEqual([[URGENT.color], [IMPORTANT.color, URGENT.color]]);
		expect(b.card.colors).toEqual([]);
	});

	it("gives a title starting with p1 its labels and their colours", () => {
		const d = TaskDocument.parse("## Now\n- [ ] p1 A #label/Срочное\n", SECTIONS, markers);
		expect(toItem(d.tasks("now")[0], T, levels)).toMatchObject({ text: "p1 A", labels: [URGENT], colors: [URGENT.color] });
	});
});

describe("toItem with labels' prefixes", () => {
	const FIRE = { name: "Fire", color: "red", titlePrefix: "🔥" } as const;
	const CLOCK = { name: "Clock", color: "orange", titlePrefix: " ⏰ " } as const;
	const URGENT = { name: "Urgent", color: "blue", titlePrefix: "СРОЧНО" } as const;
	const levels = itemLevels([FIRE, CLOCK, URGENT]);
	const markers = { ...M, collapsed: "📁", labelTag: "label", labels: ["Fire", "Clock", "Urgent"] };
	const parsed = (text: string) => TaskDocument.parse(text, SECTIONS, markers);

	it("shows the title with the prefixes in the settings' order, and keeps the task's own text and title as written", () => {
		const d = parsed("## Now\n- [ ] Call [[Bank]] #label/Urgent #label/Clock #label/Fire\n");
		const item = toItem(d.tasks("now")[0], T, levels);
		expect(item).toMatchObject({ text: "Call [[Bank]]", title: "Call Bank", shownTitle: "🔥⏰ СРОЧНО Call Bank" });
		expect(item.card).toMatchObject({ text: "🔥⏰ СРОЧНО Call [[Bank]]", title: "🔥⏰ СРОЧНО Call Bank", over: null });
		expect(item.block).toMatchObject({ text: "🔥⏰ СРОЧНО Call [[Bank]]", title: "🔥⏰ СРОЧНО Call Bank" });
	});

	it("puts a folded task's prefixes and its step's before the step it shows, its small line plain (Max, issue #89)", () => {
		const d = parsed("## Now\n- [ ] Trip #label/Fire 📁\n\t- [ ] Pay #label/Urgent\n");
		const item = toItem(d.tasks("now")[0], T, levels);
		expect(item.card).toMatchObject({ over: "Trip", title: "🔥 СРОЧНО Pay", text: "🔥 СРОЧНО Pay" });
		expect(item.block).toMatchObject({ title: "🔥 СРОЧНО Pay", text: "🔥 СРОЧНО Pay" });
		expect(item.firstStepCard.over).toBe("first in „🔥 Trip“");
		expect(item.stepSubtaskCard?.over).toBe("first in „СРОЧНО Pay“");
		expect(item.shownTitle).toBe("🔥 Trip");
	});

	it("names a deeper step's parent on the small line, after the folded task (Max, issue #89)", () => {
		const d = parsed("## Now\n- [ ] Happiness 📁\n\t- [ ] Read the notes\n\t\t- [ ] Make tasks\n");
		expect(toItem(d.tasks("now")[0], T, levels).card).toMatchObject({ over: "Happiness › Read the notes", title: "Make tasks" });
	});

	it("shows the label's prefix before a title starting with p1", () => {
		const d = parsed("## Now\n- [ ] p1 A #label/Fire\n");
		const item = toItem(d.tasks("now")[0], T, levels);
		expect(item).toMatchObject({ title: "p1 A", shownTitle: "🔥 p1 A" });
		expect(item.card).toMatchObject({ text: "🔥 p1 A", title: "🔥 p1 A" });
	});

	it("shows no prefix where the levels leave prefixes out: the phone's door", () => {
		const d = parsed("## Now\n- [ ] A #label/Fire\n");
		const item = toItem(d.tasks("now")[0], T, itemLevels([FIRE], undefined, false));
		expect(item).toMatchObject({ shownTitle: "A" });
		expect(item.card).toMatchObject({ text: "A", title: "A" });
		expect(item.block).toMatchObject({ text: "A", title: "A" });
	});
});
