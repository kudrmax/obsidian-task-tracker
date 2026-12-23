import { describe, expect, it } from "vitest";
import { makeVault, NOW, run, tasksOf } from "./vault";

/** `decide-later <ref> [<day>]` and what the reads say of a task put off. Today is 2026-11-18, a Wednesday. */
const T = "2026-11-18";
const TASKS = [
	"## Now",
	"",
	`- [ ] Loose 📅 ${T}`,
	`- [ ] Again 🤔 3 📅 ${T}`,
	"\t- [ ] Think",
	`- [ ] Gym 📅 ${T} 🔁 every day`,
	"\t- [ ] Warm up",
	"",
	"#### Home",
	"",
	`- [ ] Iron 📅 ${T}`,
	"",
	"## Soon",
	"",
	"- [ ] Muse 🤔 7 📅 2026-11-25",
	"",
	"## Inbox",
	"",
	"- [ ] Trip",
	"\t- [ ] Dates",
	"\t\t- [ ] Ask Ann",
	"",
	"## Done",
	"",
	"- [x] Old thing",
	"",
].join("\n");

type Wired = { readonly ref: string; readonly title: string; readonly subtasks?: readonly Wired[] };

/** Every open task and subtask of the vault by its title. */
async function refs(vault: string): Promise<Record<string, string>> {
	const flat = (tasks: readonly Wired[]): Wired[] => tasks.flatMap((t) => [t, ...flat(t.subtasks ?? [])]);
	return Object.fromEntries(flat((await run(vault, ["all"])).answer.tasks).map((t) => [t.title, t.ref]));
}

const middle = { random: { next: () => 0.5 } };
const setup = async () => {
	const vault = makeVault({ tasks: TASKS });
	return { vault, r: await refs(vault) };
};
const lineOf = (vault: string, title: string) => tasksOf(vault).split("\n").find((line) => line.includes(`] ${title}`));

describe("reads of a task put off", () => {
	it("say its interval, brief too, and nothing for any other", async () => {
		const { vault } = await setup();
		for (const argv of [["all"], ["all", "--brief"]]) {
			const tasks = (await run(vault, argv)).answer.tasks as { title: string; decideLater?: number }[];
			expect(tasks.filter((t) => t.decideLater !== undefined).map((t) => [t.title, t.decideLater])).toEqual([["Again", 3], ["Muse", 7]]);
		}
	});

	it("a day's answer ends with the Decide later section, told from a section Max named so", async () => {
		const vault = makeVault({ tasks: TASKS.replace("#### Home", "#### Decide later") });
		const { sections } = (await run(vault, ["today"])).answer.list;
		expect(sections.map((s: { name: string | null; decideLater?: true; tasks: Wired[] }) => [s.name, s.decideLater, s.tasks.map((t) => t.title)])).toEqual([
			[null, undefined, ["Loose", "Gym"]],
			["Decide later", undefined, ["Iron"]],
			["Decide later", true, ["Again"]],
		]);
		const later = (await run(vault, ["day", "2026-11-25"])).answer.list.sections;
		expect(later.at(-1)).toMatchObject({ name: "Decide later", decideLater: true, tasks: [{ title: "Muse" }] });
	});
});

describe("decide-later", () => {
	it("without a day goes up the ladder, the day spread by chance", async () => {
		const { vault, r } = await setup();
		const { answer, code } = await run(vault, ["decide-later", r.Iron], NOW, middle);
		expect(code).toBe(0);
		expect(answer.items[0].steps[0]).toMatchObject({ do: "decide-later", changed: ["place", "date", "section", "decideLater"], after: { title: "Iron", place: "day", date: "2026-11-21", decideLater: 3 } });
		expect(answer.items[0].steps[0]).not.toHaveProperty("effects");
		expect(lineOf(vault, "Iron")).toBe("- [ ] Iron 🤔 3 📅 2026-11-21");
		await run(vault, ["decide-later", r.Again], NOW, middle);
		expect(lineOf(vault, "Again")).toBe("- [ ] Again 🤔 7 📅 2026-11-25");
	});

	it("with a day puts it off to that very day; that day again writes nothing", async () => {
		const { vault, r } = await setup();
		await run(vault, ["decide-later", r.Loose, "+10"]);
		expect(lineOf(vault, "Loose")).toBe("- [ ] Loose 🤔 10 📅 2026-11-28");
		const again = (await run(vault, ["decide-later", (await refs(vault)).Loose, "2026-11-28"])).answer;
		expect(again.items[0].steps[0]).toMatchObject({ changed: [], note: expect.any(String) });
		expect(again).not.toHaveProperty("pack");
	});

	it("on a step puts off the whole task, and the answer is that task's", async () => {
		const { vault, r } = await setup();
		const step = (await run(vault, ["decide-later", r["Ask Ann"], "+3"])).answer.items[0].steps[0];
		expect(step).toMatchObject({ before: { title: "Trip" }, after: { title: "Trip", decideLater: 3 }, effects: { wholeTask: "Trip" } });
		expect(step.changed).toContain("decideLater");
		expect(lineOf(vault, "Ask Ann")).toBe("\t\t- [ ] Ask Ann");
	});

	it("in a pack: to names the day, none is automatic; dry run writes nothing, undo puts the file back", async () => {
		const { vault, r } = await setup();
		const stdin = JSON.stringify({ steps: [{ do: "decide-later", task: r.Loose, to: "+5" }, { do: "decide-later", task: r.Iron }] });
		expect((await run(vault, ["apply", "-", "--dry-run"], NOW, { stdin, ...middle })).code).toBe(0);
		expect(tasksOf(vault)).toBe(TASKS);
		const { answer } = await run(vault, ["apply", "-"], NOW, { stdin, ...middle });
		expect([lineOf(vault, "Loose"), lineOf(vault, "Iron")]).toEqual(["- [ ] Loose 🤔 5 📅 2026-11-23", "- [ ] Iron 🤔 3 📅 2026-11-21"]);
		await run(vault, ["undo", answer.pack]);
		expect(tasksOf(vault)).toBe(TASKS);
	});

	it("is ended by any other placing", async () => {
		const { vault, r } = await setup();
		const { answer } = await run(vault, ["move", r.Muse, "+2"]);
		expect(answer.items[0].steps[0].changed).toEqual(["date", "decideLater"]);
		await run(vault, ["section", r.Again, "Home"]);
		expect([lineOf(vault, "Muse"), lineOf(vault, "Again")]).toEqual(["- [ ] Muse 📅 2026-11-20", `- [ ] Again 📅 ${T}`]);
	});

	it("is refused for a repeating or closed task, a day not after today, and as a place", async () => {
		const { vault, r } = await setup();
		const old = (await run(vault, ["search", "Old thing"])).answer.groups[0].tasks[0].ref;
		for (const [argv, code] of [
			[["decide-later", r.Gym], "notAllowed"],
			[["decide-later", r["Warm up"], "+3"], "notAllowed"],
			[["decide-later", old], "notAllowed"],
			[["decide-later", r.Loose, "today"], "badArgument"],
			[["decide-later", r.Loose, "yesterday"], "badArgument"],
			[["decide-later", r.Loose, "someday"], "badArgument"],
			[["decide-later"], "badArgument"],
			[["move", r.Loose, "today", "--section", "Decide later"], "unknownSection"],
		] as const) {
			expect((await run(vault, argv)).answer.error, argv.join(" ")).toMatchObject({ code });
		}
		expect(tasksOf(vault)).toBe(TASKS);
	});
});

describe("Repeat is the whole task's", () => {
	it("on a step the answer is the task's that repeats, never an empty changed", async () => {
		const { vault, r } = await setup();
		const step = (await run(vault, ["repeat", r.Dates, "every day"])).answer.items[0].steps[0];
		expect(step).toMatchObject({ after: { title: "Trip", repeat: "Every day" }, effects: { wholeTask: "Trip" } });
		expect(step.changed).toContain("repeat");
		const same = (await run(vault, ["repeat", (await refs(vault)).Dates, "every day"])).answer.items[0].steps[0];
		expect(same).toMatchObject({ changed: [], note: expect.stringContaining("already"), effects: { wholeTask: "Trip" } });
	});

	it("nesting a repeating task says its repeat is gone", async () => {
		const { vault, r } = await setup();
		const step = (await run(vault, ["nest", r.Gym, r.Loose])).answer.items[0].steps[0];
		expect(step).toMatchObject({ effects: { repeatRemoved: true } });
		expect(step.changed).toContain("repeat");
	});
});
