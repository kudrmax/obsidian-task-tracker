import { describe, expect, it } from "vitest";
import { split } from "../../../core/application/assistant/actions/split";
import type { AssistantTarget, TaskItem } from "../../../core/application/contracts";
import { type Rig, rig, settle } from "./assistantFakes";

function sent(r: Rig, at = 0): { ref: string; title: string; parent: string | null }[] {
	return JSON.parse(r.transport.asked[at].question.input).tasks;
}

function refOf(r: Rig, title: string): string {
	return sent(r).find((task) => task.title === title)!.ref;
}

async function task(r: Rig, title: string): Promise<TaskItem> {
	const listed = await r.tasks.listed();
	const all: TaskItem[] = [];
	const add = (item: TaskItem): void => {
		all.push(item);
		item.allSubtasks.forEach(add);
	};
	Object.values(listed.lists).forEach((items) => items.forEach(add));
	return all.find((item) => item.title === title)!;
}

async function on(r: Rig, ...titles: string[]): Promise<AssistantTarget> {
	return { place: titles.length > 1 ? "selection" : "task", taskIds: await Promise.all(titles.map(async (title) => (await task(r, title)).id)) };
}

describe("Split into subtasks (issue #83)", () => {
	it("sends the tasks pressed on with the subtasks they have, with its prompt and shape", async () => {
		const r = rig();
		void r.assistant.press("split", await on(r, "Call the bank"));
		await settle();
		const { question } = r.transport.asked[0];
		expect(question.instructions).toBe(split.defaultPrompt);
		expect(question.answerSchema).toBe(split.answerSchema);
		expect(sent(r).map((each) => each.title)).toEqual(["Call the bank", "Find the contract"]);
	});

	it("adds the new subtasks after the ones the task has, in order, at most five, none repeated; one Undo takes them back", async () => {
		const r = rig();
		const target = await on(r, "Call the bank", "Pay rent");
		const before = r.store.text;
		const outcome = r.assistant.press("split", target);
		await settle();
		r.transport.answer({
			tasks: [
				{ ref: refOf(r, "Call the bank"), subtasks: ["find the contract", "Найти номер банка", " Позвонить\nи спросить срок ", "Найти номер банка", "Записать срок", "Взять паспорт", "Сходить в отделение", "Шестой"] },
			],
		});
		const result = await outcome;
		expect(result).toMatchObject({ kind: "note", title: "Split into subtasks", detail: null });
		expect(r.store.text).toContain(
			["- [ ] Call the bank 📅 2026-11-20", "\t- [ ] Find the contract", "\t- [ ] Найти номер банка", "\t- [ ] Позвонить и спросить срок", "\t- [ ] Записать срок", "\t- [ ] Взять паспорт", "\t- [ ] Сходить в отделение", "- [ ] Read a book"].join("\n"),
		);
		expect(r.store.text).toContain("- [ ] Pay rent 🗂️ Home\n\n## Soon");
		await r.undo.undo();
		expect(r.store.text).toBe(before);
	});

	it("never splits a subtask sent as context: nothing left is a bad answer", async () => {
		const r = rig();
		const target = await on(r, "Call the bank");
		const before = r.store.text;
		const outcome = r.assistant.press("split", target);
		await settle();
		r.transport.answer({ tasks: [{ ref: refOf(r, "Find the contract"), subtasks: ["Открыть папку"] }] });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Couldn't split into subtasks" });
		expect(r.store.text).toBe(before);
	});

	it("an empty answer: the tasks are concrete already", async () => {
		const r = rig();
		const outcome = r.assistant.press("split", await on(r, "Pay rent"));
		await settle();
		r.transport.answer({ tasks: [] });
		expect(await outcome).toMatchObject({ kind: "failed", words: "These tasks are concrete already: nothing to split." });
	});

	it("still adds to a task renamed meanwhile; a task deleted meanwhile gets none, and the popup says so", async () => {
		const r = rig();
		const outcome = r.assistant.press("split", await on(r, "Pay rent", "Sort the mail"));
		await settle();
		const refs = { rent: refOf(r, "Pay rent"), mail: refOf(r, "Sort the mail") };
		await r.tasks.rename((await task(r, "Pay rent")).key, "Pay the rent");
		await r.tasks.remove((await task(r, "Sort the mail")).key);
		r.transport.answer({ tasks: [{ ref: refs.rent, subtasks: ["Открыть банк"] }, { ref: refs.mail, subtasks: ["Открыть ящик"] }] });
		const result = await outcome;
		expect(result.kind === "note" && result.note).toContain("The task was deleted meanwhile.");
		expect(r.store.text).toContain("- [ ] Pay the rent 🗂️ Home\n\t- [ ] Открыть банк");
		expect(r.store.text).not.toContain("Открыть ящик");
	});

	it("keeps a folded task folded, its card on the same next step", async () => {
		const r = rig();
		await r.tasks.toggleCollapsed((await task(r, "Call the bank")).key);
		const outcome = r.assistant.press("split", await on(r, "Call the bank"));
		await settle();
		r.transport.answer({ tasks: [{ ref: refOf(r, "Call the bank"), subtasks: ["Найти номер банка"] }] });
		await outcome;
		const bank = await task(r, "Call the bank");
		expect(bank.collapsed).toBe(true);
		expect(bank.card.step?.title).toBe("Find the contract");
		expect(bank.subtasks.map((sub) => sub.title)).toEqual(["Find the contract", "Найти номер банка"]);
	});
});
