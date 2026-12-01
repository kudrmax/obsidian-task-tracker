import type { Briefing } from "../briefing";
import type { ActionResult, AssistantAction, Rewrite } from "./action";

/**
 * The tasks pressed on (a task's menu, or every picked task's at once), each title the model finds unclear rewritten as
 * «what to do → how I know it's done» (issue #84). Their subtasks go along as context only. The answer names only the
 * tasks it rewrote; the machinery renames each one as it was sent, never over Max's own rename made meanwhile.
 */
export const rephrase: AssistantAction = {
	id: "rephrase",
	places: ["task", "selection"],
	labels: { idle: "Rephrase", running: "Stop" },
	icon: "sparkles",
	title: "Rephrase",
	failureTitle: "Couldn't rephrase",
	scope: { kind: "target" },
	briefing: "tasks",
	defaultPrompt: [
		"You help me word my tasks so that each one is clear to start and clear to finish.",
		"Below are tasks I picked, each with its ref. A task whose parent is null is one I picked; the tasks after it that name a parent are its subtasks, sent only so you know what it is about: never rewrite a subtask.",
		"For each picked task decide whether its title is already a clear task: it starts with a concrete verb, a thing I can physically do, and it is obvious what result means it is done («Купить молоко», «Отправить Ане договор»). Such a task is left out of the answer.",
		"A title is unclear when it has no verb («Отпуск», «Документы для визы»), when its verb is vague («Разобраться с налогами», «Подумать про ремонт», «Заняться сайтом», «Изучить вопрос»), or when nothing says what result ends it.",
		"Rewrite each unclear title as «what to do → how I know it's done»: a concrete verb with its object, then « → », then the result I can see or check once it is done. Example: «Банк» → «Позвонить в банк про перевыпуск карты → знаю срок и что взять с собой». Example: «Подумать про отпуск» → «Выбрать даты и страну отпуска → даты и страна записаны».",
		"Keep my meaning and my scope: use what the title, its description, projects, labels and subtasks say. Never invent facts that aren't written: names, places, numbers, dates, prices, shops. When the result isn't clear from what is written, take the smallest natural result of that action.",
		"A description line that starts with «Контекст:» is context I added myself: take it as true.",
		"Keep it short, under 80 characters when the meaning allows. Write in the language of the task and in my manner of writing; no full stop at the end, no quotes, no emoji, no tags or labels, no dates or times: they are kept apart from the title.",
		"Answer with only the tasks you rewrote, each with its ref and its new title; an empty list when every picked task is clear already.",
	].join("\n\n"),
	answerSchema: {
		type: "object",
		properties: {
			tasks: {
				type: "array",
				items: {
					type: "object",
					properties: { ref: { type: "string" }, title: { type: "string" } },
					required: ["ref", "title"],
					additionalProperties: false,
				},
			},
		},
		required: ["tasks"],
		additionalProperties: false,
	},
	emptyWords: "There is no open task to rephrase.",
	noneWords: "These tasks are clear already: nothing to rephrase.",
	read(answer, briefing) {
		const { tasks } = (answer ?? {}) as { tasks?: unknown };
		if (!Array.isArray(tasks)) return { kind: "failed", why: "badAnswer" };
		if (tasks.length === 0) return { kind: "failed", why: "none" };
		return rewritesOf(tasks, briefing);
	},
};

/** What the briefing sent of each task: its title as it then stood, and whether it was picked (no parent) or only context. */
function sentTasks(briefing: Briefing): ReadonlyMap<string, { readonly title: string; readonly picked: boolean }> {
	const sent = new Map<string, { title: string; picked: boolean }>();
	const { tasks } = JSON.parse(briefing.input) as { tasks?: readonly { ref: string; title: string; parent: string | null }[] };
	for (const task of tasks ?? []) sent.set(task.ref, { title: task.title, picked: task.parent === null });
	return sent;
}

/**
 * The answer's rewrites of picked tasks, each once (the first), on one line and trimmed; a ref not picked, a blank title or
 * the same title is left out. None left: a bad answer.
 */
function rewritesOf(answered: readonly unknown[], briefing: Briefing): ActionResult {
	const sent = sentTasks(briefing);
	const rewrites: Rewrite[] = [];
	for (const each of answered) {
		const { ref, title } = (each ?? {}) as { ref?: unknown; title?: unknown };
		if (typeof ref !== "string" || typeof title !== "string") continue;
		const task = sent.get(ref);
		const id = Object.prototype.hasOwnProperty.call(briefing.refs, ref) ? briefing.refs[ref] : undefined;
		const to = oneLine(title);
		if (!task?.picked || id === undefined || to === "" || to === task.title || rewrites.some((rewrite) => rewrite.taskId === id)) continue;
		rewrites.push({ taskId: id, from: task.title, to });
	}
	return rewrites.length === 0 ? { kind: "failed", why: "badAnswer" } : { kind: "rewrites", rewrites };
}

/** A title on one line: its line breaks spaces, its spaces single, trimmed. */
function oneLine(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

