import type { AssistantContextWords } from "../../contracts";
import type { Briefing, BriefingKind } from "../briefing";
import type { JsonSchema } from "../model";
import type { AssistantPlace, TaskScope } from "../scope";
import type { ActionOption } from "../options/option";
import type { TaskLookup } from "../tasks";

/** What an answer, read, comes to: a task with the model's note, a set of tasks, a step to write, or why it names none. */
export type ActionResult =
	| { readonly kind: "task"; readonly taskId: string; readonly note: string }
	/** The open tasks the answer names (`TaskItem.id`), in the order named; never empty. */
	| { readonly kind: "tasks"; readonly taskIds: readonly string[] }
	/** New titles for some of the tasks sent (`TaskItem.id`), each with the title it was sent with; never empty. */
	| { readonly kind: "rewrites"; readonly rewrites: readonly Rewrite[] }
	/** New subtasks for some of the tasks sent (`TaskItem.id`), in order, each task with the title it was sent with; never empty. */
	| { readonly kind: "splits"; readonly splits: readonly Split[] }
	/** A first step for the task pressed on (the target's), written as First step's text. */
	| { readonly kind: "step"; readonly text: string }
	/**
	 * `badAnswer`: it names no task of the question. `gone`: its tasks were closed or removed while the model was thinking.
	 * `none`: it names no task on purpose (an empty set): the action's `noneWords`.
	 */
	| { readonly kind: "failed"; readonly why: "badAnswer" | "gone" | "none" };

/** A task's new title, and the title it had when it was sent: the machinery renames it only while it still has that one. */
export interface Rewrite {
	readonly taskId: string;
	readonly from: string;
	readonly to: string;
}

/** The subtasks a task gets, in order, and the title it had when it was sent (for the popup's words). */
export interface Split {
	readonly taskId: string;
	readonly title: string;
	readonly subtasks: readonly string[];
}

/** What Max types before an action runs: the field's placeholder, where the text goes in the prompt, and its name. */
export interface ActionInput {
	readonly placeholder: string;
	/** The prompt's mark the text replaces, `{topic}`; a prompt without it gets the text after it, on a line `<label>: <text>`. */
	readonly slot: string;
	readonly label: string;
}

/** A button: everything about it in one file. The machinery goes over `ASSISTANT_ACTIONS` and never names one. */
export interface AssistantAction {
	/** The key of its prompt in the settings. */
	readonly id: string;
	readonly places: readonly AssistantPlace[];
	readonly labels: { readonly idle: string; readonly running: string };
	readonly icon: string;
	/** The popup's title. */
	readonly title: string;
	readonly failureTitle: string;
	readonly scope: TaskScope;
	/** How its tasks are shown to the model: what Max can start now, or the tasks as they are. */
	readonly briefing: BriefingKind;
	readonly defaultPrompt: string;
	readonly answerSchema: JsonSchema;
	/** No tasks to send: the words shown instead of a call. */
	readonly emptyWords: string;
	/** What it does besides its answer, each set on the Assistant page under its prompt; none when left out. */
	readonly options?: readonly ActionOption[];
	/** Its answer's field for what the model missed, with the field's words; none when left out. */
	readonly context?: AssistantContextWords;
	/** The text it asks Max for before it runs (Find by topic's topic); none when left out. */
	readonly input?: ActionInput;
	/** The popup's words for an answer that names no task on purpose; an action that may give one has them. */
	readonly noneWords?: string;
	/** The answer read against the briefing and the tasks as they are now. */
	read(answer: unknown, briefing: Briefing, tasks: TaskLookup): ActionResult;
}
