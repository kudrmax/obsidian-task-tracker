import type { Briefing } from "../briefing";
import type { TaskLookup } from "../tasks";
import type { ActionResult, AssistantAction } from "./action";

/**
 * Of every open task in every list, with their open subtasks at any depth, the ones about the topic Max typed, generously:
 * one too many rather than one missed. The answer is a set of refs, no reasons; the screen then shows only their trees.
 */
export const findByTopic: AssistantAction = {
	id: "findByTopic",
	places: ["more"],
	labels: { idle: "Find by topic", running: "Stop" },
	icon: "sparkles",
	title: "Find by topic",
	failureTitle: "Couldn't find tasks by topic",
	scope: { kind: "all" },
	briefing: "tasks",
	defaultPrompt:
		"You help me gather my tasks on one topic. The topic, in my words: «{topic}». Below is each of my open tasks with its ref, its list, its projects, its labels and its description; a subtask names the task it belongs to by that task's ref. Pick every task that relates to this topic by meaning, not by shared words: a task belongs when doing it serves the topic or is a part of it, even if none of the topic's words are in it. Be generous: when a task may well belong, include it — one task too many is better than one missed. Judge each task by itself: a subtask can belong while its task doesn't, and the other way round. Don't invent what a task is about; judge by what is written. A description line that starts with «Контекст:» is context I added myself: take it as true. Answer with the refs of the tasks that belong and nothing else; an empty list when none does.",
	answerSchema: {
		type: "object",
		properties: { taskRefs: { type: "array", items: { type: "string" } } },
		required: ["taskRefs"],
		additionalProperties: false,
	},
	emptyWords: "There are no open tasks.",
	noneWords: "Nothing matches this topic.",
	input: { placeholder: "Topic", slot: "{topic}", label: "Topic" },
	read(answer, briefing, tasks) {
		const { taskRefs } = (answer ?? {}) as { taskRefs?: unknown };
		if (!Array.isArray(taskRefs) || !taskRefs.every((ref) => typeof ref === "string")) return { kind: "failed", why: "badAnswer" };
		if (taskRefs.length === 0) return { kind: "failed", why: "none" };
		return foundIn(taskRefs as readonly string[], briefing, tasks);
	},
};

/** The tasks the refs name that are still open, each once; a ref the briefing didn't give is left out, and so is a closed task. */
function foundIn(refs: readonly string[], briefing: Briefing, tasks: TaskLookup): ActionResult {
	const named = [...new Set(refs.filter((ref) => Object.prototype.hasOwnProperty.call(briefing.refs, ref)).map((ref) => briefing.refs[ref]))];
	if (named.length === 0) return { kind: "failed", why: "badAnswer" };
	const open = named.filter((id) => tasks.find(id)?.open === true);
	return open.length === 0 ? { kind: "failed", why: "gone" } : { kind: "tasks", taskIds: open };
}
