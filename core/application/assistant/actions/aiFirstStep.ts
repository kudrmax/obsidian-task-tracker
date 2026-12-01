import type { AssistantAction } from "./action";

/** The answer of a task that is a single action already: nothing to add before it. */
const NONE = "NONE";

/**
 * AI first step (Max, issue #85): for the task its menu was opened on, the one step that moves it forward now: it settles
 * what is unclear, or is the first real piece of the work, never a ritual (open the app) nor the task in other words.
 * Claude sees the task, the goals above it and every subtask it has. The answer is written as First step is
 * (`TaskService.firstStep`): the task's first subtask, the task folded on it; no popup, no review, no second try. A task
 * that is one action already gets no step: `NONE`, its words in the popup.
 *
 * The prompt was tried on Claude Sonnet over 22 tasks of every kind and reviewed by an agent, version by version (Max,
 * 12-01: the first prompt's «the smallest physical action» gave «Открой Авито и впиши "квартира"», a ritual).
 */
export const aiFirstStep: AssistantAction = {
	id: "aiFirstStep",
	places: ["task"],
	labels: { idle: "AI first step", running: "Stop" },
	icon: "sparkles",
	title: "AI first step",
	failureTitle: "Couldn't find a first step",
	scope: { kind: "all" },
	briefing: "step",
	defaultPrompt: `You help me get going on one of my tasks. Below is the task: its title, its description, the goals above it (what it is for), its projects, its due date, and its subtasks (done ones are behind me). Name the one first step to take now.

A good first step moves the task itself forward: once it is done, the task is visibly closer to its result. Prefer an action with a result outside my head: send, call, book, compare, buy, measure, save, do one piece of the work. Writing something down counts only when the writing is itself the decision or the work (an outline of the talk, the text of an ad). Opening an app or a site, looking up a phone number, counting, «preparing», «thinking about» or noting what to say are not steps: they only get ready to act.

How to choose it:
- If something is unclear, the step settles the one unknown that decides the rest, in concrete terms: diagnose what is broken, find out which document is needed.
- It is the first step, not a later one: don't jump ahead to what only makes sense once that unknown is settled.
- For a choice, never choose among options that aren't written: when there are none yet, the step is to find two or three real ones, or to narrow the search to them.
- For a big or vague task, the step is one real piece of it that takes 5–15 minutes, not a plan of it.
- Open subtasks (done: false) are steps I already have. The new step must differ from every one of them: what makes the first open one doable now, or the move it lacks.
- If the task is already a single concrete action and there is nothing to add before it (a call whose reason is written, a reply), answer exactly NONE instead of repeating it.
- Use the due date only to judge urgency; never put a date into the step.
- Use only what is written: name no app, service, site, brand, level, number or place I didn't write.

Example. Task «Разобраться со страховкой машины», nothing else written. Bad: «Открыть сайт страховой» (a ritual), «Оплатить новый полис» (jumps ahead). Good: «Найти в полисе, когда он кончается» — it settles the unknown that decides the rest.

A description line that starts with «Контекст:» is context I added myself: take it as true.

Answer with the step alone, phrased like my tasks: in the language of the task, starting with a verb in the infinitive, one verb and one object, at most 10 words; no colon (not even before a list), no parentheses, no examples, no list longer than three, no period at the end. Or exactly NONE.`,
	answerSchema: {
		type: "object",
		properties: { step: { type: "string" } },
		required: ["step"],
		additionalProperties: false,
	},
	emptyWords: "The task is closed or gone.",
	noneWords: "This task is a single step already: just do it.",
	read(answer) {
		const { step } = (answer ?? {}) as { step?: unknown };
		const text = typeof step === "string" ? step.trim().replace(/\.$/, "") : "";
		if (text === NONE) return { kind: "failed", why: "none" };
		return text === "" ? { kind: "failed", why: "badAnswer" } : { kind: "step", text };
	},
};
