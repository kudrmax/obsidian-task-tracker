import type { Briefing } from "../briefing";
import type { ActionResult, AssistantAction, Split } from "./action";
import { oneLine, sentTasks } from "./picked";

/** How many subtasks a task gets at most: the prompt asks for three to five; more are cut. */
export const MOST_SUBTASKS = 5;

/**
 * The tasks pressed on (a task's menu, or every picked task's at once), each vague one split into three to five concrete
 * subtasks that start with a verb (issue #83), added after the subtasks it has. Their subtasks go along so none is
 * repeated. The answer names only the tasks it split.
 */
export const split: AssistantAction = {
	id: "split",
	places: ["task", "selection"],
	labels: { idle: "Split into subtasks", running: "Stop" },
	icon: "sparkles",
	title: "Split into subtasks",
	failureTitle: "Couldn't split into subtasks",
	scope: { kind: "target" },
	briefing: "tasks",
	defaultPrompt: [
		"You help me turn vague tasks into concrete steps.",
		"Below are tasks, each with its ref. The ones with «picked»: true are the ones I picked; the others are subtasks they already have (each names its parent). Split only picked tasks.",
		"For each picked task, write the 3 to 5 subtasks that, done in order, get it done. Each subtask is one concrete action I can physically do in one sitting and starts with a verb; never a vague one («Подумать», «Разобраться», «Изучить вопрос»). Examples of the form only, never copy their words: «Сдать машину в сервис» → «Найти телефон сервиса», «Записаться на ближайшую дату», «Отвезти машину».",
		"The subtasks stay inside the task: once they are done, the task is done, and nothing after it is included. «Выбрать подарок» ends with the gift chosen, not bought.",
		"Its subtasks already there count: write only what is missing after them, never repeat or reword one of them. A picked task whose subtasks already cover it, or that is already one small concrete action that splitting would only make longer, is left out of the answer.",
		"Keep my meaning and my scope: use what the title, its description, projects, labels and subtasks say. Never invent facts that aren't written: names, places, numbers, dates, prices, shops. A description line that starts with «Контекст:» is context I added myself: take it as true.",
		"Keep each subtask short, under 60 characters when the meaning allows. Write in the language of the task and in my manner of writing; no full stop at the end, no numbering, no quotes, no emoji, no tags, no dates or times.",
		"Answer with only the tasks you split, each with its ref and its new subtasks in the order to do them; an empty list when none needs splitting.",
	].join("\n\n"),
	answerSchema: {
		type: "object",
		properties: {
			tasks: {
				type: "array",
				items: {
					type: "object",
					properties: { ref: { type: "string" }, subtasks: { type: "array", items: { type: "string" } } },
					required: ["ref", "subtasks"],
					additionalProperties: false,
				},
			},
		},
		required: ["tasks"],
		additionalProperties: false,
	},
	emptyWords: "There is no open task to split.",
	noneWords: "These tasks are concrete already: nothing to split.",
	read(answer, briefing) {
		const { tasks } = (answer ?? {}) as { tasks?: unknown };
		if (!Array.isArray(tasks)) return { kind: "failed", why: "badAnswer" };
		if (tasks.length === 0) return { kind: "failed", why: "none" };
		return splitsOf(tasks, briefing);
	},
};

/**
 * The answer's subtasks of picked tasks, each task once (the first), each subtask on one line and trimmed, a blank one or
 * one the task has already left out, at most `MOST_SUBTASKS`; a ref not picked, or none left for it, is left out. None
 * left: a bad answer.
 */
function splitsOf(answered: readonly unknown[], briefing: Briefing): ActionResult {
	const sent = sentTasks(briefing);
	const { tasks: briefed } = JSON.parse(briefing.input) as { tasks: readonly { ref: string; title: string; parent: string | null }[] };
	const splits: Split[] = [];
	for (const each of answered) {
		const { ref, subtasks } = (each ?? {}) as { ref?: unknown; subtasks?: unknown };
		if (typeof ref !== "string" || !Array.isArray(subtasks)) continue;
		const task = sent.get(ref);
		if (!task?.picked || splits.some((done) => done.taskId === task.id)) continue;
		const had = new Set(briefed.filter((sub) => sub.parent === ref).map((sub) => sub.title.toLowerCase()));
		const fresh = [...new Set(subtasks.filter((sub): sub is string => typeof sub === "string").map(oneLine))].filter((sub) => sub !== "" && !had.has(sub.toLowerCase()));
		if (fresh.length > 0) splits.push({ taskId: task.id, title: task.title, subtasks: fresh.slice(0, MOST_SUBTASKS) });
	}
	return splits.length === 0 ? { kind: "failed", why: "badAnswer" } : { kind: "splits", splits };
}
