import { describe, expect, it } from "vitest";
import { dayColumn, taskScreen } from "../../core/domain/Days";
import { normalize } from "../../core/domain/normalize";
import { createInList, createInSoon, moveToGroup, moveToSoon, placeTask, placementOfEntry, postpone, sendTo, setSlot } from "../../core/domain/operations";
import { columnGroups, columnList, dayList, soonWithoutDate } from "../../core/domain/queries";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M = { dueDate: "📅", slot: "⏰", repeat: "🔁" };
const OFF = { inbox: "Inbox", backlog: "Backlog", now: "Now", soon: "Soon", done: "Done", ungrouped: "No section" };
const ON = { ...OFF, soonFar: "This month", soonNear: "This week" };
const ALL = ["Inbox", "Now", "Soon", "Backlog", "Done"];
const T = "2026-11-30";

const split = (text: string) => TaskDocument.parse(text, ON, M);
const whole = (text: string) => TaskDocument.parse(text, OFF, M);
const texts = (doc: TaskDocument, key: Parameters<TaskDocument["tasks"]>[0]) => doc.tasks(key).map((e) => [e.task.text, e.group]);

const FILE = [
	"## Now",
	"- [ ] Task",
	"",
	"## Soon",
	"- [ ] Above",
	"### This week",
	"- [ ] Reply to Vanya",
	"#### Evening",
	"- [ ] Gym 📅 2026-12-02",
	"### Somewhere",
	"- [ ] Under an unknown heading",
	"### This month",
	"- [ ] Start the blog",
	"#### Not processed",
	"- [ ] Think about events",
	"",
	"## Backlog",
	"",
].join("\n");

describe("Soon split: the file", () => {
	it("reads the parts at `###` under Soon, sections at `####` inside each, the lines above both parts as Soon's", () => {
		const doc = split(FILE);
		expect(doc.soonSplit()).toBe(true);
		expect(texts(doc, "soon")).toEqual([["Above", null]]);
		expect(texts(doc, "soonNear")).toEqual([["Reply to Vanya", null], ["Gym", "Evening"], ["Under an unknown heading", "Evening"]]);
		expect(texts(doc, "soonFar")).toEqual([["Start the blog", null], ["Think about events", "Not processed"]]);
		expect(doc.groups("soonFar").map((g) => g.name)).toEqual([null, "Not processed"]);
		expect(doc.serialize()).toBe(FILE);
	});

	it("split off reads the part headings as text: every Soon task is Soon's", () => {
		const doc = whole(FILE);
		expect(doc.soonSplit()).toBe(false);
		expect(doc.tasks("soon").map((e) => e.task.text)).toEqual(["Above", "Reply to Vanya", "Gym", "Under an unknown heading", "Start the blog", "Think about events"]);
		expect(doc.hasSection("soonNear")).toBe(false);
		expect(doc.soonKeys()).toEqual(["soon"]);
	});

	it("reads the parts in either order, the first heading of each name", () => {
		const doc = split("## Soon\n### This month\n- [ ] F\n### This week\n- [ ] N\n### This month\n- [ ] N2\n## Done\n");
		expect(texts(doc, "soonFar")).toEqual([["F", null]]);
		expect(texts(doc, "soonNear")).toEqual([["N", null], ["N2", null]]);
	});

	it("reads a `###` under another list as text", () => {
		const doc = split("## Now\n### This week\n- [ ] A\n## Soon\n");
		expect(texts(doc, "now")).toEqual([["A", null]]);
		expect(doc.hasSection("soonNear")).toBe(false);
	});

	it("writes the missing part headings at Soon's end, the near part first", () => {
		const doc = split("## Now\n\n## Soon\n- [ ] A\n\n## Backlog\n").ensureSections(ALL);
		expect(doc.serialize()).toBe("## Now\n\n## Soon\n- [ ] A\n### This week\n### This month\n\n## Backlog\n\n## Inbox\n\n## Done\n");
		const half = split("## Soon\n### This month\n- [ ] F\n").ensureSections(["Soon"]);
		expect(half.serialize()).toBe("## Soon\n### This month\n- [ ] F\n### This week\n");
		expect(whole("## Soon\n").ensureSections(["Soon"]).serialize()).toBe("## Soon\n");
	});

	it("knows where the rules date a task into Soon: the near part, a far part's task staying", () => {
		const doc = split(FILE);
		expect(doc.datedSoon()).toBe("soonNear");
		expect(doc.datedSoon("soonFar")).toBe("soonFar");
		expect(doc.datedSoon("now")).toBe("soonNear");
		expect(whole(FILE).datedSoon("soonFar")).toBe("soon");
	});
});

describe("Soon split: a part renamed", () => {
	it("rewrites the part's heading line under Soon, keeping its tasks under it", () => {
		const doc = split(FILE).renamedSoonPart("This week", "Неделя");
		expect(doc.serialize()).toBe(FILE.replace("### This week", "### Неделя"));
	});

	it("renames the heading while Soon is whole too, a heading of that name under another list never", () => {
		const text = "## Now\n### This week\n## Soon\n### This week\n- [ ] A\n";
		expect(whole(text).renamedSoonPart("This week", "Неделя").serialize()).toBe("## Now\n### This week\n## Soon\n### Неделя\n- [ ] A\n");
	});

	it("changes nothing without such a heading, or for the same name", () => {
		const doc = split(FILE);
		expect(doc.renamedSoonPart("Missing", "X")).toBe(doc);
		expect(doc.renamedSoonPart("This week", "This week")).toBe(doc);
	});
});

describe("Soon split: the rules", () => {
	const read = (text: string) => normalize(split(text).ensureSections(ALL), T, undefined, ["Morning", "Evening"]);

	it("move the tasks above both parts into the near part: into its section of the same name, the others to the start of No section", () => {
		const doc = read("## Soon\n- [ ] A\n- [ ] B\n#### Evening\n- [ ] C\n### This week\n- [ ] D\n### This month\n- [ ] F\n");
		expect(texts(doc, "soon")).toEqual([]);
		expect(texts(doc, "soonNear")).toEqual([["A", null], ["B", null], ["D", null], ["C", "Evening"]]);
		expect(texts(doc, "soonFar")).toEqual([["F", null]]);
	});

	it("leave a split file as it is", () => {
		const text = "## Inbox\n\n## Now\n\n## Soon\n\n### This week\n- [ ] N\n#### Evening\n- [ ] E\n### This month\n- [ ] F\n\n## Backlog\n\n## Done\n";
		expect(read(text).serialize()).toBe(text);
	});

	it("bring a part's task to Now when its day comes, in Now's section of its name", () => {
		const doc = read("## Now\n\n## Soon\n### This week\n#### Evening\n- [ ] E 📅 2026-11-30\n### This month\n- [ ] F 📅 2026-11-29\n");
		expect(texts(doc, "now")).toEqual([["F", null], ["E", "Evening"]]);
	});

	it("send an Inbox task that got a date to the near part", () => {
		const doc = read("## Inbox\n- [ ] I 📅 2026-12-05\n## Soon\n### This week\n### This month\n");
		expect(texts(doc, "soonNear")).toEqual([["I", null]]);
	});

	it("write a repeat's copy into the near part, a far part's into the far part", () => {
		const doc = read("## Now\n- [x] N 🔁 every day\n## Soon\n### This week\n### This month\n- [x] F 🔁 every day\n");
		expect(doc.tasks("soonNear").map((e) => e.task.text)).toEqual(["N"]);
		expect(doc.tasks("soonFar").map((e) => e.task.text)).toEqual(["F"]);
	});

	it("take a timed task out of a part's section", () => {
		const doc = read("## Soon\n### This week\n- [ ] A\n#### Evening\n- [ ] B ⏰ 2026-12-02 10:00-11:00\n### This month\n");
		expect(texts(doc, "soonNear")).toEqual([["A", null], ["B", null]]);
	});

	it("merge two sections of one name inside a part, never across the parts", () => {
		const doc = read("## Soon\n### This week\n#### X\n- [ ] A\n#### X\n- [ ] B\n### This month\n#### X\n- [ ] C\n");
		expect(texts(doc, "soonNear")).toEqual([["A", "X"], ["B", "X"]]);
		expect(texts(doc, "soonFar")).toEqual([["C", "X"]]);
	});
});

describe("Soon split: where the plugin writes", () => {
	const DOC = () => normalize(split("## Now\n- [ ] N\n## Soon\n### This week\n- [ ] W\n### This month\n- [ ] F\n## Backlog\n- [ ] B\n").ensureSections(ALL), T);
	const entry = (doc: TaskDocument, key: Parameters<TaskDocument["tasks"]>[0], i = 0) => doc.tasks(key)[i];

	it("a new task of a later day and a new Soon task go to the near part", () => {
		expect(texts(createInList(DOC(), "2026-12-03", T, "L"), "soonNear").map(([t]) => t)).toEqual(["W", "L"]);
		expect(texts(createInSoon(DOC(), "S"), "soonNear").map(([t]) => t)).toEqual(["W", "S"]);
	});

	it("Tomorrow and Pick a date send a task to the near part, unless it is in the far one", () => {
		const fromNow = postpone(DOC(), entry(DOC(), "now"), "2026-12-01", T);
		expect(fromNow.tasks("soonNear").map((e) => e.task.text)).toEqual(["W", "N"]);
		const fromFar = postpone(DOC(), entry(DOC(), "soonFar"), "2026-12-01", T);
		expect(fromFar.tasks("soonFar").map((e) => [e.task.text, e.task.dueDate])).toEqual([["F", "2026-12-01"]]);
		const picked = placeTask(DOC(), entry(DOC(), "soonFar"), { text: "F", priority: null, placement: { kind: "date", date: "2026-12-04" } }, T);
		expect(picked.tasks("soonFar").map((e) => e.task.dueDate)).toEqual(["2026-12-04"]);
	});

	it("a timed task taken off today and «to Soon» go to the near part", () => {
		const timed = setSlot(DOC(), entry(DOC(), "now"), { date: "2026-12-02", start: 600, end: 660 }, T);
		expect(timed.tasks("soonNear").map((e) => e.task.text)).toEqual(["W", "N"]);
		const soon = moveToSoon(DOC(), entry(DOC(), "now"), T, T);
		expect(soon.tasks("soonNear").map((e) => e.task.text)).toEqual(["W", "N"]);
	});

	it("a placement names a part: the task moves there without a date, its place reads back", () => {
		const doc = sendTo(DOC(), entry(DOC(), "backlog"), { kind: "soonFar" }, T);
		expect(doc.tasks("soonFar").map((e) => e.task.text)).toEqual(["F", "B"]);
		expect(placementOfEntry(entry(doc, "soonFar", 1), T)).toEqual({ kind: "soonFar" });
		const near = sendTo(doc, entry(doc, "soonFar", 1), { kind: "soonNear" }, T);
		expect(near.tasks("soonNear").map((e) => e.task.text)).toEqual(["W", "B"]);
		const soon = sendTo(DOC(), entry(DOC(), "backlog"), { kind: "soon" }, T);
		expect(soon.tasks("soonNear").map((e) => e.task.text)).toEqual(["W", "B"]);
	});

	it("split off, a part's placement is Soon", () => {
		const doc = normalize(whole("## Soon\n- [ ] S\n## Backlog\n- [ ] B\n").ensureSections(ALL), T);
		expect(sendTo(doc, doc.tasks("backlog")[0], { kind: "soonNear" }, T).tasks("soon").map((e) => e.task.text)).toEqual(["S", "B"]);
	});

	it("a drag between the parts moves the line, keeping its date and fields", () => {
		const dated = normalize(split("## Soon\n### This week\n- [ ] W 📅 2026-12-09 #label/x\n### This month\n").ensureSections(ALL), T);
		const moved = moveToGroup(dated, dated.tasks("soonNear")[0], "soonFar", null, null, T);
		expect(moved.tasks("soonFar").map((e) => e.raw)).toEqual(["- [ ] W 📅 2026-12-09 #label/x"]);
	});
});

describe("Soon split: the columns", () => {
	const DOC = () =>
		normalize(split("## Now\n- [ ] N\n## Soon\n### This week\n- [ ] W\n- [ ] Wd 📅 2026-12-02\n#### Evening\n- [ ] We\n### This month\n- [ ] F\n- [ ] Fd 📅 2026-12-02\n").ensureSections(ALL), T);

	it("each part's column shows its own tasks without a date", () => {
		expect(soonWithoutDate(DOC(), "soonNear").map((e) => e.task.text)).toEqual(["W", "We"]);
		expect(soonWithoutDate(DOC(), "soonFar").map((e) => e.task.text)).toEqual(["F"]);
	});

	it("a dated task of either part is on its day only", () => {
		expect(dayList(DOC(), "2026-12-02", T).map((e) => e.task.text)).toEqual(["Wd", "Fd"]);
		expect(taskScreen("soonFar", "2026-12-02")).toEqual({ kind: "day", date: "2026-12-02" });
		expect(taskScreen("soonFar", null)).toEqual({ kind: "list", list: "soonFar" });
	});

	it("a later day's column shows the near part's sections, the far part's task leading No section", () => {
		expect(dayColumn("2026-12-02", T, "soonNear")).toEqual({ list: "soonNear", date: "2026-12-02", sections: true });
		expect(columnList({ kind: "day", date: "2026-12-02" }, T, "soonNear")).toBe("soonNear");
		const groups = columnGroups(DOC(), { kind: "day", date: "2026-12-02" }, T);
		expect(groups.map((g) => [g.list, g.name, g.entries.map((e) => e.task.text)])).toEqual([["soonNear", null, ["Fd", "Wd"]]]);
		const near = columnGroups(DOC(), { kind: "soonNear" }, T);
		expect(near.map((g) => [g.name, g.entries.map((e) => e.task.text)])).toEqual([[null, ["W"]], ["Evening", ["We"]]]);
	});
});
