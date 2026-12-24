import type { DropColumn, MenuFrom, ProjectsNodeId, TaskItem } from "./contracts";
import type { TaskScreen } from "../domain/Days";
import { listCardMenuFrom } from "./menus";

/**
 * A list a screen draws: a funnel column (`DropColumn`), Done (a found task of Done brings the screen there, F257), or By
 * project's, the chosen node's tasks in their parts (F229).
 */
export type ScreenList = DropColumn | "done" | "projects";

/** What a list of the screen does with its cards and its title. */
export interface ScreenListDoes {
	/** Select tasks picks its cards: a funnel column's, By project's as their tasks' own columns allow (F235, Decision 175); never Done's. */
	readonly pick: boolean;
	/** Its cards are carried: every list's but Done's, whose cards are only tapped for their menu. */
	readonly carry: boolean;
	/** A new task is typed into it, at its end too: every list's but Done's. */
	readonly type: boolean;
	/** A card let go on its title goes into its list, the part without a section (Decision 190): a funnel column's; By project's cards go by their parts. */
	readonly titleDrop: boolean;
	/**
	 * The column a new task's field open in it goes on in once the screen shows its lists again: a done project comes back
	 * with the task just written (#179), and its part, which writes to Inbox, is no longer drawn; null where the field stays.
	 */
	readonly typesOnIn: DropColumn | null;
}

const COLUMN_DOES: ScreenListDoes = { pick: true, carry: true, type: true, titleDrop: true, typesOnIn: null };

const DOES: Readonly<Record<ScreenList, ScreenListDoes>> = {
	day: COLUMN_DOES,
	soon: COLUMN_DOES,
	soonFar: COLUMN_DOES,
	soonNear: COLUMN_DOES,
	inbox: COLUMN_DOES,
	backlog: COLUMN_DOES,
	done: { pick: false, carry: false, type: false, titleDrop: false, typesOnIn: null },
	projects: { pick: true, carry: true, type: true, titleDrop: false, typesOnIn: "inbox" },
};

/** What `list` does with its cards and its title. */
export function screenListDoes(list: ScreenList): ScreenListDoes {
	return DOES[list];
}

/** The column of the core `list` is, where a task is carried and typed into; Done and By project are none (By project's cards go by their parts). */
export function screenListColumn(list: ScreenList): DropColumn | null {
	return list === "done" || list === "projects" ? null : list;
}

/**
 * Where a card of `list` opens its menu from and is picked by (`MenuFrom`): a funnel column's its column; By project's as its
 * task's own list card (`listCardMenuFrom`); Done's, and a By project card whose task is gone, Done.
 */
export function screenCardFrom(list: ScreenList, item: TaskItem | null): MenuFrom {
	if (list === "projects" && item) return listCardMenuFrom(item);
	return screenListColumn(list) ?? "done";
}

/** A found task's screen draws Done in sight: the task is in Done (F257). */
export function foundDrawsDone(screen: TaskScreen): boolean {
	return screen.kind === "list" && screen.list === "done";
}

/** A search over a screen in `node` shows each find's project path: a project is chosen (null: every task). */
export function searchShowsPaths(node: ProjectsNodeId | null): boolean {
	return node !== null;
}
