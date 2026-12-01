import type { TaskDraft } from "../../domain/Placement";
import type { LocalDate } from "../../domain/Task";
import type { MenuFrom, MenuScreen, PerSection, TaskCard, TaskItem, TaskKey, TaskMenuModel } from "../contracts";
import { ownCard } from "../taskItems";
import type { SectionOffer } from "../sections";

/** The funnel's columns the assistant can read: Today and Soon, as the screen draws them on today. */
export type ListedColumn = "today" | "soon";

/** Every task of each list, each with its subtasks, the columns as the screen draws them, and today: what the assistant reads. */
export interface ListedTasks {
	readonly today: LocalDate;
	readonly lists: PerSection<readonly TaskItem[]>;
	/** Today: the day's list, then its timeline; Soon: the Soon column, its dated and timed tasks left on their days. */
	readonly columns: Readonly<Record<ListedColumn, readonly TaskItem[]>>;
}

/**
 * Where the assistant reads the tasks from, and how it touches them: the task service, over the file it keeps. It writes only
 * through the calls a tap in a task's menu makes (`menu` to see the tile, `toggleLabel` to press it, `rename`), the
 * description write of the answer's field (`addContext`), and First step's write for AI first step's answer (`firstStep`),
 * never its own write.
 */
export interface AssistantTasks {
	listed(): Promise<ListedTasks>;
	sectionOffer(date: LocalDate): Promise<SectionOffer>;
	menu(item: TaskItem, from: MenuFrom, screen: MenuScreen): TaskMenuModel;
	toggleLabel(keys: readonly TaskKey[], name: string): Promise<readonly (TaskItem | null)[]>;
	/** What Max says Claude missed, as a context line at the end of the task's description: the task service's description write, one step to take back; rejects for a task closed or gone. */
	addContext(key: TaskKey, text: string): Promise<void>;
	/** The task's title as typed, its labels kept (`TaskService.rename`): the task as it then stands, null when nothing was written. */
	rename(key: TaskKey, text: string): Promise<TaskItem | null>;
	/** A new last subtask of `parent` with the title `draft.text` (`TaskService.createSubtask`), one step to take back. */
	createSubtask(parent: TaskKey, draft: TaskDraft): Promise<void>;
	/** The task's subtasks folded away under its card, or shown again (`TaskService.toggleCollapsed`). */
	toggleCollapsed(key: TaskKey): Promise<void>;
	/** AI first step's answer written as First step is (`TaskService.firstStep`): the task's first subtask, the task folded; one step to take back. */
	firstStep(key: TaskKey, text: string): Promise<void>;
	/** The tasks an answer found for Max's topic shown, the topic over them (`TaskService.setTopicFilter`), on the device. */
	setTopicFilter(text: string, taskIds: readonly string[]): Promise<void>;
}

/** How several writes of one action become one step to take back (the undo history); left out, each is its own. */
export interface AssistantSteps {
	together<R>(work: () => Promise<R>): Promise<R>;
}

/** The tasks as they are now, by id, closed ones and subtasks at every depth too. */
export class TaskLookup {
	private readonly byId = new Map<string, TaskItem>();
	private readonly parents = new Map<string, TaskItem>();

	constructor(listed: ListedTasks) {
		const add = (item: TaskItem): void => {
			this.byId.set(item.id, item);
			for (const sub of item.allSubtasks) {
				this.parents.set(sub.id, item);
				add(sub);
			}
		};
		for (const items of Object.values(listed.lists)) items.forEach(add);
	}

	/** Every task, closed ones and subtasks at every depth too. */
	all(): readonly TaskItem[] {
		return [...this.byId.values()];
	}

	find(id: string): TaskItem | null {
		return this.byId.get(id) ?? null;
	}

	/** The tasks above this one, the top one first; empty for a task. */
	above(id: string): readonly TaskItem[] {
		const chain: TaskItem[] = [];
		for (let parent = this.parents.get(id); parent; parent = this.parents.get(parent.id)) chain.unshift(parent);
		return chain;
	}
}

/** How the popup draws a chosen task: the card and the task whose marks it carries. */
export interface DrawnAnswer {
	readonly task: TaskItem;
	readonly card: TaskCard;
}

/**
 * The chosen task as the screen draws it: a folded task's next step on that folded task's card (the topmost folded task
 * above it, the one it was chosen from); any other subtask on its own card, its task's title small above; a task alone.
 */
export function drawnAnswer(chosen: TaskItem, tasks: TaskLookup): DrawnAnswer {
	const above = tasks.above(chosen.id);
	const folded = above.find((item) => item.collapsed);
	if (folded && folded.card.step?.id === chosen.id) return { task: folded, card: folded.card };
	const over = above.length > 0 ? above[above.length - 1].title : null;
	return { task: chosen, card: { ...ownCard(chosen), over } };
}
