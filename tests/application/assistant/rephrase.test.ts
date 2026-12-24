import { describe, expect, it } from "vitest";
import { rephrase } from "../../../core/application/assistant/actions/rephrase";
import type { AssistantTarget, TaskItem } from "../../../core/application/contracts";
import { type Rig, rig, settle } from "./assistantFakes";

interface SentTask {
	readonly ref: string;
	readonly title: string;
	readonly parent: string | null;
}

function sent(r: Rig, at = 0): SentTask[] {
	return JSON.parse(r.transport.asked[at].question.input).tasks as SentTask[];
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

async function on(r: Rig, place: "task" | "selection", ...titles: string[]): Promise<AssistantTarget> {
	return { place, taskIds: await Promise.all(titles.map(async (title) => (await task(r, title)).id)) };
}

describe("Rephrase (issue #84)", () => {
	it("is a row of a task's menu and of the picked tasks', never of «⋯»; AI first step stays the menu table's own", async () => {
		const r = rig();
		const { assistant } = r;
		const rent = await task(r, "Pay rent");
		expect(assistant.menuRows("task", { place: "task", taskIds: [rent.id] }, [rent]).map((offer) => [offer.actionId, offer.label])).toEqual([["rephrase", "Rephrase"], ["split", "Split into subtasks"]]);
		expect(assistant.menuRows("selection", { place: "selection", taskIds: [rent.id] }, [rent]).map((offer) => offer.actionId)).toEqual(["rephrase", "split"]);
		expect(assistant.offers("more").map((offer) => offer.actionId)).not.toContain("rephrase");
	});

	it("sends the tasks pressed on, each with its subtasks as context, with its prompt and shape", async () => {
		const r = rig();
		void r.assistant.press("rephrase", await on(r, "selection", "Call the bank", "Sort the mail"));
		await settle();
		const { question } = r.transport.asked[0];
		expect(question.instructions).toBe(rephrase.defaultPrompt);
		expect(question.answerSchema).toBe(rephrase.answerSchema);
		expect(sent(r).map((each) => [each.title, each.parent === null])).toEqual([
			["Call the bank", true],
			["Find the contract", false],
			["Sort the mail", true],
		]);
	});

	it("renames the tasks it rewrote, the rest as they were; one Undo takes every rename back", async () => {
		const r = rig();
		const target = await on(r, "selection", "Call the bank", "Sort the mail");
		const before = r.store.text;
		const outcome = r.assistant.press("rephrase", target);
		await settle();
		r.transport.answer({ tasks: [{ ref: refOf(r, "Call the bank"), title: " Позвонить в банк\nпро карту → знаю срок " }] });
		const result = await outcome;
		expect(result).toMatchObject({ kind: "note", title: "Rephrase", detail: null });
		expect(result.kind === "note" && result.note).toContain("**Позвонить в банк про карту → знаю срок**");
		expect(r.store.text).toContain("- [ ] Позвонить в банк про карту → знаю срок 📅 2026-11-20");
		expect(r.store.text).toContain("- [ ] Sort the mail");
		await r.undo.undo();
		expect(r.store.text).toBe(before);
	});

	it("never rewrites a subtask sent as context, nor a ref it wasn't sent: nothing left is a bad answer", async () => {
		const r = rig();
		const target = await on(r, "task", "Call the bank");
		const before = r.store.text;
		const outcome = r.assistant.press("rephrase", target);
		await settle();
		r.transport.answer({ tasks: [{ ref: refOf(r, "Find the contract"), title: "Найти договор → он в папке" }, { ref: "t99", title: "x" }] });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Couldn't rephrase" });
		expect(r.store.text).toBe(before);
	});

	it("an empty answer: the tasks are clear already, nothing written", async () => {
		const r = rig();
		const target = await on(r, "task", "Pay rent");
		const before = r.store.text;
		const outcome = r.assistant.press("rephrase", target);
		await settle();
		r.transport.answer({ tasks: [] });
		expect(await outcome).toMatchObject({ kind: "failed", title: "Rephrase", words: "These tasks are clear already: nothing to rephrase." });
		expect(r.store.text).toBe(before);
	});

	it("keeps Max's own rename made during the wait, and skips a task deleted meanwhile, saying why", async () => {
		const r = rig();
		const outcome = r.assistant.press("rephrase", await on(r, "selection", "Call the bank", "Sort the mail", "Learn Go"));
		await settle();
		const refs = { bank: refOf(r, "Call the bank"), mail: refOf(r, "Sort the mail"), go: refOf(r, "Learn Go") };
		await r.tasks.rename((await task(r, "Call the bank")).key, "Call the bank today");
		await r.tasks.remove((await task(r, "Sort the mail")).key);
		r.transport.answer({
			tasks: [
				{ ref: refs.bank, title: "Позвонить в банк → знаю срок" },
				{ ref: refs.mail, title: "Разобрать почту → входящие пусты" },
				{ ref: refs.go, title: "Пройти тур по Go → решены все упражнения" },
			],
		});
		const result = await outcome;
		expect(result.kind).toBe("note");
		const note = result.kind === "note" ? result.note : "";
		expect(note).toContain("You renamed it meanwhile: your title stays.");
		expect(note).toContain("The task was deleted meanwhile.");
		expect(r.store.text).toContain("- [ ] Call the bank today 📅 2026-11-20");
		expect(r.store.text).toContain("- [ ] Пройти тур по Go → решены все упражнения 🗂️ Job");
	});

	it("is not offered on closed tasks alone", async () => {
		const r = rig();
		const closed = (await r.tasks.listed()).lists.done[0];
		const open = await task(r, "Pay rent");
		expect(r.assistant.menuRows("task", { place: "task", taskIds: [closed.id] }, [closed])).toEqual([]);
		expect(r.assistant.menuRows("selection", { place: "selection", taskIds: [closed.id, open.id] }, [closed, open]).map((offer) => offer.actionId)).toEqual(["rephrase", "split"]);
	});

	it("rewrites a subtask picked together with its task", async () => {
		const r = rig();
		const outcome = r.assistant.press("rephrase", await on(r, "selection", "Call the bank", "Find the contract"));
		await settle();
		expect(sent(r).map((each) => [each.title, (each as SentTask & { picked: boolean }).picked])).toEqual([
			["Call the bank", true],
			["Find the contract", true],
		]);
		r.transport.answer({ tasks: [{ ref: refOf(r, "Find the contract"), title: "Найти договор с банком" }] });
		await outcome;
		expect(r.store.text).toContain("\t- [ ] Найти договор с банком");
	});

	it("leaves a title with a link as it is, its suggestion shown", async () => {
		const r = rig();
		await r.tasks.rename((await task(r, "Learn Go")).key, "Learn [[Go]]");
		const target = await on(r, "task", "Learn Go");
		const before = r.store.text;
		const outcome = r.assistant.press("rephrase", target);
		await settle();
		r.transport.answer({ tasks: [{ ref: refOf(r, "Learn Go"), title: "Пройти тур по Go" }] });
		const result = await outcome;
		expect(result.kind === "note" && result.note).toContain("Its title has a link");
		expect(r.store.text).toBe(before);
	});

	it.each(["rephrase", "split", "aiFirstStep"])("%s writes the answer's words alone: a marker or a label in them changes no field of the task", async (action) => {
		const r = rig();
		const target = await on(r, "task", "Pay rent");
		const outcome = r.assistant.press(action, target);
		await settle();
		const title = "[x] Оплатить аренду 📅 2026-12-01 #label/Good_fun 🗂️ Job";
		r.transport.answer(action === "aiFirstStep" ? { step: title } : { tasks: [action === "split" ? { ref: refOf(r, "Pay rent"), subtasks: [title, "📌"] } : { ref: refOf(r, "Pay rent"), title }] });
		await outcome;
		const written = await task(r, "Оплатить аренду 2026-12-01 Job");
		expect(written).toMatchObject({ status: "todo", labels: [], dueDate: null });
		expect(r.store.text!.split("\n").filter((line) => line.includes("📌")).length).toBe(0);
		expect(r.store.text).toContain("🗂️ Home");
	});
});
