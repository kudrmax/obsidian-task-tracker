import type { AssistantAction } from "./action";

/**
 * AI first step (Max, issue #85): for the task its menu was opened on, one very small physical action, about two minutes,
 * Max can start right now. The answer is written as First step is (`TaskService.firstStep`): the task's first subtask,
 * the task folded on it. No popup on success, no review, no second try: the card shows the step.
 */
export const aiFirstStep: AssistantAction = {
	id: "aiFirstStep",
	places: ["task"],
	labels: { idle: "AI first step", running: "Stop" },
	icon: "sparkles",
	title: "AI first step",
	failureTitle: "Couldn't find a first step",
	scope: { kind: "target" },
	briefing: "tasks",
	defaultPrompt:
		"You help me start a task I keep putting off. Below is the task, with its description and its open subtasks. Name one very small physical action that takes about two minutes and that I can do right now to get going: open, write, find, send, put — something my hands do, not a decision, a plan or «think about». It must be the very first move, so small it is easy to start; don't repeat a subtask that is already there. Don't invent facts about the task; judge by what is written. A description line that starts with «Контекст:» is context I added myself: take it as true. Answer with the step alone: a short imperative phrase in the language of the task, without a period at the end.",
	answerSchema: {
		type: "object",
		properties: { step: { type: "string" } },
		required: ["step"],
		additionalProperties: false,
	},
	emptyWords: "The task is closed or gone.",
	read(answer, _briefing, _tasks) {
		const { step } = (answer ?? {}) as { step?: unknown };
		const text = typeof step === "string" ? step.trim() : "";
		return text === "" ? { kind: "failed", why: "badAnswer" } : { kind: "step", text };
	},
};
