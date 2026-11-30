import { describe, expect, it } from "vitest";
import { findByTopic } from "../../../core/application/assistant/actions/findByTopic";
import type { AssistantOutcome, PreparedQuestion } from "../../../core/application/contracts";
import { type Rig, rig, SETTINGS, settle, TODAY } from "./assistantFakes";

interface SentTask {
	readonly ref: string;
	readonly title: string;
	readonly list: string;
	readonly parent: string | null;
	readonly labels: readonly string[];
	readonly projects: readonly string[];
}

function sent(r: Rig, at = 0): SentTask[] {
	return JSON.parse(r.transport.asked[at].question.input).tasks as SentTask[];
}

function refOf(r: Rig, title: string): string {
	return sent(r).find((task) => task.title === title)!.ref;
}

async function shown(r: Rig): Promise<string[]> {
	const funnel = await r.tasks.funnelView(true);
	const screen = await r.tasks.screen(TODAY, funnel.filter?.node ?? null);
	return [...screen.inbox, ...screen.backlog, ...screen.soon, ...screen.day.list, ...screen.day.slotted].map((item) => item.title);
}

describe("Find by topic", () => {
	it("is a row of «⋯» that asks for a topic first; Best task asks for nothing", () => {
		const { assistant } = rig();
		expect(assistant.offers("more")).toEqual([
			{ actionId: "bestTask", label: "Best task", icon: "sparkles", running: false, input: null },
			{ actionId: "findByTopic", label: "Find by topic", icon: "sparkles", running: false, input: { placeholder: "Topic" } },
		]);
	});

	/** Decision 8: the topic filter lives on the main screen, so a note's block's «⋯» offers Best task alone. */
	it("is not offered in a project note's block, whose «⋯» keeps Best task", async () => {
		const r = rig();
		expect(r.assistant.offers("note").map((offer) => offer.actionId)).toEqual(["bestTask"]);
		const outcome = r.assistant.tap("bestTask", { place: "note" });
		expect(r.assistant.offers("note")[0]).toMatchObject({ label: "Stop", running: true });
		await settle();
		expect(r.transport.asked).toHaveLength(1);
		r.assistant.stop("bestTask", { place: "note" });
		expect(await outcome).toEqual({ kind: "stopped" });
	});

	it("takes a topic only with words in it", () => {
		const { assistant } = rig();
		expect(assistant.acceptsInput("findByTopic", "  \n ")).toBe(false);
		expect(assistant.acceptsInput("findByTopic", "дружба")).toBe(true);
		expect(assistant.acceptsInput("bestTask", "")).toBe(true);
	});

	it("a blank topic asks nothing", async () => {
		const r = rig();
		expect(await r.assistant.press("findByTopic", undefined, "   ")).toEqual({ kind: "stopped" });
		expect(r.transport.asked).toEqual([]);
	});

	it("sends every open task of every list, subtasks under their task, the skip label of Best task aside, with the topic in its prompt", async () => {
		const r = rig({ settings: { ...SETTINGS, assistant: { ...SETTINGS.assistant, options: { bestTask: { skip: "Good_fun" } } } } });
		void r.assistant.press("findByTopic", undefined, "money");
		await settle();
		const { question } = r.transport.asked[0];
		expect(question.instructions).toBe(findByTopic.defaultPrompt.replace("{topic}", "money"));
		expect(question.answerSchema).toBe(findByTopic.answerSchema);
		expect(sent(r).map((task) => [task.title, task.list])).toEqual([
			["Write the offer", "today"],
			["Find the template", "today"],
			["Pay rent", "today"],
			["Call the bank", "soon"],
			["Find the contract", "soon"],
			["Read a book", "soon"],
			["Dentist", "soon"],
			["Sort the mail", "inbox"],
			["Learn Go", "backlog"],
		]);
		const template = sent(r).find((task) => task.title === "Find the template")!;
		expect(template.parent).toBe(refOf(r, "Write the offer"));
		expect(sent(r).find((task) => task.title === "Write the offer")!.projects).toEqual(["Job → Offers"]);
		expect(sent(r).find((task) => task.title === "Read a book")!.labels).toEqual(["Good fun"]);
	});

	it("puts the topic after a prompt edited without its place for it", async () => {
		const r = rig({ settings: { ...SETTINGS, assistant: { ...SETTINGS.assistant, prompts: { findByTopic: "Which tasks are about it?" } } } });
		void r.assistant.press("findByTopic", undefined, " money ");
		await settle();
		expect(r.transport.asked[0].question.instructions).toBe("Which tasks are about it?\n\nTopic: money");
	});

	it("turns the topic filter on with the tasks named: the screen shows their trees, the topic over them", async () => {
		const r = rig();
		const outcome = r.assistant.press("findByTopic", undefined, "money");
		await settle();
		r.transport.answer({ taskRefs: [refOf(r, "Pay rent"), refOf(r, "Find the contract")] });
		expect(await outcome).toEqual({ kind: "stopped", filtered: { title: "Find by topic", topic: "money", count: 2 } });
		expect((await r.tasks.funnelView(true)).filter).toMatchObject({ title: "money", clearable: true });
		expect(await shown(r)).toEqual(["Pay rent"]);
		const node = (await r.tasks.funnelView(true)).filter!.node;
		expect((await r.tasks.screen("2026-11-20", node)).day.list.map((item) => item.title)).toEqual(["Call the bank"]);
	});

	it("an empty answer: nothing matches, no filter", async () => {
		const r = rig();
		const outcome = r.assistant.press("findByTopic", undefined, "money");
		await settle();
		r.transport.answer({ taskRefs: [] });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Find by topic", words: "Nothing matches this topic." });
		expect((await r.tasks.funnelView(true)).filter).toBeNull();
	});

	it("drops the tasks closed while it thought; none left: gone", async () => {
		const r = rig();
		const outcome = r.assistant.press("findByTopic", undefined, "money");
		await settle();
		const listed = await r.tasks.listed();
		const rent = listed.lists.now.find((item) => item.title === "Pay rent")!;
		const refs = [refOf(r, "Pay rent"), refOf(r, "Learn Go")];
		await r.tasks.setStatus(rent.key, "done");
		r.transport.answer({ taskRefs: refs });
		expect(await outcome).toMatchObject({ kind: "stopped", filtered: { count: 1 } });
		expect(await shown(r)).toEqual(["Learn Go"]);

		const again = rig();
		const second = again.assistant.press("findByTopic", undefined, "money");
		await settle();
		const mail = (await again.tasks.listed()).lists.inbox[0];
		const ref = refOf(again, "Sort the mail");
		await again.tasks.setStatus(mail.key, "done");
		again.transport.answer({ taskRefs: [ref] });
		expect(await second).toMatchObject({ kind: "failed", title: "Couldn't find tasks by topic", words: "That task was closed while Claude was thinking." });
	});

	it("an answer naming no task it was sent fails, as Best task's does", async () => {
		const r = rig();
		const outcome = r.assistant.press("findByTopic", undefined, "money");
		await settle();
		r.transport.answer({ taskRefs: ["t99"] });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Couldn't find tasks by topic" });
		expect((await r.tasks.funnelView(true)).filter).toBeNull();
	});

	it("Stop: nothing filtered", async () => {
		const r = rig();
		const outcome = r.assistant.press("findByTopic", undefined, "money");
		await settle();
		expect(r.assistant.offers("more")[1]).toMatchObject({ label: "Stop", running: true });
		r.assistant.stop("findByTopic");
		expect(await outcome).toEqual({ kind: "stopped" });
		expect((await r.tasks.funnelView(true)).filter).toBeNull();
	});

	it("in two halves for a host that asks the model itself: the topic travels in the question", async () => {
		const r = rig();
		const prepared = (await r.assistant.prepare("findByTopic", undefined, "money")) as PreparedQuestion;
		expect(prepared).toMatchObject({ kind: "question", actionId: "findByTopic", input: "money" });
		const tasks = JSON.parse(prepared.question.input).tasks as SentTask[];
		const rent = tasks.find((task) => task.title === "Pay rent")!.ref;
		const outcome: AssistantOutcome = await r.assistant.finish(prepared, { ok: true, answer: { taskRefs: [rent] } });
		expect(outcome).toEqual({ kind: "stopped", filtered: { title: "Find by topic", topic: "money", count: 1 } });
	});

	it("has its prompt on the Assistant page, with the place of the topic", async () => {
		const { assistant } = rig();
		const prompt = (await assistant.page()).prompts.find((p) => p.actionId === "findByTopic")!;
		expect(prompt).toMatchObject({ title: "Find by topic", isDefault: true, options: [] });
		expect(prompt.prompt).toContain("{topic}");
	});

	it("no open task: its own words, no call", async () => {
		const r = rig({ text: "## Inbox\n\n- [x] Done thing\n\n## Done\n" });
		expect(await r.assistant.press("findByTopic", undefined, "money")).toMatchObject({ kind: "failed", words: findByTopic.emptyWords });
		expect(r.transport.asked).toEqual([]);
	});
});
