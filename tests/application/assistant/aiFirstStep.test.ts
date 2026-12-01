import { describe, expect, it } from "vitest";
import { type Rig, rig, settle, TODAY } from "./assistantFakes";
import { oneTaskMenu } from "../../../core/application/menus";
import type { TaskItem } from "../../../core/application/contracts";

async function itemOf(r: Rig, title: string): Promise<TaskItem> {
	const screen = await r.tasks.screen(TODAY);
	return [...screen.inbox, ...screen.backlog, ...screen.soon, ...screen.day.list, ...screen.day.slotted].find((item) => item.title === title)!;
}

interface SentStep {
	readonly title: string;
	readonly goals: readonly { title: string }[];
	readonly subtasks: readonly { title: string; done: boolean }[];
}

function sent(r: Rig): SentStep {
	return JSON.parse(r.transport.asked[0].question.input).task as SentStep;
}

/** Max, issue #85: AI first step names one tiny physical action and writes it as First step does, at once. */
describe("AI first step", () => {
	it("is a row of a task's menu only, never of «⋯»", () => {
		const { assistant } = rig();
		expect(assistant.offers("task").map((offer) => offer.actionId)).toEqual(["aiFirstStep", "rephrase", "split"]);
		expect(assistant.offers("more").map((offer) => offer.actionId)).not.toContain("aiFirstStep");
	});

	it("sends the task pressed on, with its open subtasks, and writes the answer as its first subtask, the task folded", async () => {
		const r = rig();
		const task = await itemOf(r, "Write the offer");
		const outcome = r.assistant.press("aiFirstStep", { place: "task", taskIds: [task.id] });
		await settle();
		expect(sent(r)).toMatchObject({ title: "Write the offer", goals: [], subtasks: [{ title: "Find the template", done: false }, { title: "Old step", done: true }] });
		r.transport.answer({ step: "  Открыть шаблон  " });
		expect(await outcome).toEqual({ kind: "stopped" });
		expect(r.store.text).toMatch(/- \[\/\] Write the offer .*\n\t- \[ \] Открыть шаблон\n\t- \[ \] Find the template/);
		expect((await itemOf(r, "Write the offer")).collapsed).toBe(true);
		await r.undo.undo();
		expect(r.store.text).not.toContain("Открыть шаблон");
	});

	it("a subtask is sent with the goals above it", async () => {
		const r = rig();
		const offer = await itemOf(r, "Write the offer");
		const template = offer.subtasks.find((sub) => sub.title === "Find the template")!;
		const outcome = r.assistant.press("aiFirstStep", { place: "task", taskIds: [template.id] });
		await settle();
		expect(sent(r)).toMatchObject({ title: "Find the template", goals: [{ title: "Write the offer" }], subtasks: [] });
		r.transport.answer({ step: "Спросить шаблон у коллеги." });
		expect(await outcome).toEqual({ kind: "stopped" });
		expect(r.store.text).toMatch(/\t- \[ \] Find the template.*\n\t\t- \[ \] Спросить шаблон у коллеги\n/);
	});

	it("a task that is one action already gets no step: NONE says so and writes nothing", async () => {
		const r = rig();
		const task = await itemOf(r, "Pay rent");
		const before = r.store.text;
		const outcome = r.assistant.press("aiFirstStep", { place: "task", taskIds: [task.id] });
		await settle();
		r.transport.answer({ step: "NONE" });
		expect(await outcome).toMatchObject({ kind: "failed", title: "AI first step", words: "This task is a single step already: just do it." });
		expect(r.store.text).toBe(before);
	});

	it("an empty step is a bad answer and writes nothing", async () => {
		const r = rig();
		const task = await itemOf(r, "Pay rent");
		const before = r.store.text;
		const outcome = r.assistant.press("aiFirstStep", { place: "task", taskIds: [task.id] });
		await settle();
		r.transport.answer({ step: "  " });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Couldn't find a first step" });
		expect(r.store.text).toBe(before);
	});

	it("a task closed while Claude thinks gets no step", async () => {
		const r = rig();
		const task = await itemOf(r, "Pay rent");
		const outcome = r.assistant.press("aiFirstStep", { place: "task", taskIds: [task.id] });
		await settle();
		await r.tasks.pickStatus([task.key], "done");
		const before = r.store.text;
		r.transport.answer({ step: "Открыть банк" });
		expect(await outcome).toMatchObject({ kind: "failed" });
		expect(r.store.text).toBe(before);
	});

	it("stands in a task's menu beside First step only where a model is served", async () => {
		const r = rig();
		const task = await itemOf(r, "Pay rent");
		const rows = (assistant: boolean) => oneTaskMenu(task, TODAY, [], null, "day", [], undefined, undefined, assistant).layout.find((g) => g.group === "rows")!.actions.map((a) => a.id);
		expect(rows(true)).toEqual(["firstStep", "aiFirstStep", "subtask", "openFull", "openInObsidian"]);
		expect(rows(false)).toEqual(["firstStep", "subtask", "openFull", "openInObsidian"]);
	});
});
