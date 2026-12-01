import type { Briefing } from "../briefing";
import type { ActionResult, AssistantAction, Rewrite } from "./action";
import { oneLine, sentTasks } from "./picked";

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
		"Below are tasks, each with its ref. The ones with «picked»: true are the ones I picked; the others are their subtasks (they name their parent), sent only so you know what a picked task is about: never rewrite a task that isn't picked.",
		"A title is clear when it starts with a concrete verb, a thing I can physically do, and the verb itself says when it is done: «Купить молоко», «Записаться к стоматологу», «Отправить Ане договор», «Продать велосипед». A meeting, call or appointment with a time is clear too. Leave clear tasks out of the answer: when in doubt, leave it out.",
		"A title is unclear when it has no verb («Отпуск», «Налоги»), when its verb is vague and never ends («Разобраться с…», «Подумать про…», «Заняться…», «Изучить…», «Поработать над…»), or when it can go on forever with no visible end.",
		"Rewrite each unclear title as a concrete verb with its object. Only when that action still doesn't show when it ends, add « → » and the result I can see or check once it's done. Examples of the form only, never copy their words: «Спортзал» → «Отменить или продлить абонемент в зал»; «Диплом» → «Написать введение диплома → черновик отправлен научнику».",
		"The result after « → » is a thing that exists or happened: a file, a message sent, a booking, a decision told to someone, a number known. Never a restatement of the action («книга дочитана», «встреча состоялась») and never a vague one («всё готово», «разобрался», «записан в заметки»): then leave the arrow out.",
		"Keep my meaning and my scope: one task stays one task, don't make it bigger or turn it into a plan. Use what the title, its description, projects, labels and subtasks say. Never invent facts that aren't written: names, places, numbers, dates, prices, shops. A description line that starts with «Контекст:» is context I added myself: take it as true.",
		"Keep it short: under 60 characters with the arrow part, fewer is better. Write in the language of the task and in my manner of writing; no full stop at the end, no quotes, no emoji, no tags or labels, no dates or times: they are kept apart from the title.",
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
		const to = oneLine(title);
		if (!task?.picked || to === "" || to === task.title || rewrites.some((rewrite) => rewrite.taskId === task.id)) continue;
		rewrites.push({ taskId: task.id, from: task.title, to });
	}
	return rewrites.length === 0 ? { kind: "failed", why: "badAnswer" } : { kind: "rewrites", rewrites };
}
