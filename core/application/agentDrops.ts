import type { TaskItem } from "./contracts";
import type { AgentDropRules, DropRefusal, NestEffects } from "./agent/writeWire";

/**
 * What the agents' program may not drag before it asks the screen's `takes` (Jarvis spec, «Bringing tasks together»):
 * the screen never lifts a closed card, never drops a card into itself, and the program moves no task on a time into a
 * list or a card (Decision 30). The program asks; it compares no field of a task itself.
 */
export const AGENT_DROPS: AgentDropRules = {
	nestRefusal(item, parent) {
		if (parent.id === item.id || holds(item, parent.id)) return "inside";
		return carried(item);
	},
	liftRefusal(item) {
		if (!item.isSubtask) return "notStep";
		return carried(item);
	},
	timeRefusal: (item) => (item.isSubtask && !item.open ? "closed" : null),
	topLevel: (item) => !item.isSubtask,
	openStepTitles: (tasks) => tasks.flatMap((task) => stepTitles(task.allSubtasks)),
	nestEffects(item, parent): NestEffects | undefined {
		const own = item.isSubtask ? [] : item.projects.map((project) => project.name);
		const effects = { ...(own.length > 0 && { projectsRemoved: own }), ...(parent.collapsed && { parentUnfolded: true as const }), ...(item.repeat !== null && { repeatRemoved: true as const }) };
		return Object.keys(effects).length > 0 ? effects : undefined;
	},
};

function carried(item: TaskItem): DropRefusal | null {
	if (!item.open) return "closed";
	return item.slot !== null ? "timed" : null;
}

function stepTitles(items: readonly TaskItem[]): string[] {
	return items.flatMap((item) => [...(item.open ? [item.title] : []), ...stepTitles(item.allSubtasks)]);
}

/** Whether `id` is one of the task's subtasks, at any depth. */
function holds(item: TaskItem, id: string): boolean {
	return item.allSubtasks.some((sub) => sub.id === id || holds(sub, id));
}
