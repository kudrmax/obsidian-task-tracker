import { isOpen, type Task } from "./Task";
import { flatten, type TaskDocument, type TaskEntry } from "./TaskDocument";

/** The top-most task `entry` is or belongs to: what a repeat, Decide later and the projects are set on. */
export function wholeTaskOf(doc: TaskDocument, entry: TaskEntry): TaskEntry {
	return entry.path.length === 0 ? entry : doc.find(entry.section, entry.index, [])!;
}

/** A repeat belongs to a whole task: a line at the top, never a subtask. */
export function keepsRepeat(entry: TaskEntry): boolean {
	return entry.path.length === 0;
}

/** Decide later belongs to an open whole task that waits for its day and nothing else: no time, no repeat, no section. */
export function keepsDecideLater(entry: TaskEntry): boolean {
	const { task, path, group } = entry;
	return path.length === 0 && group === null && isOpen(task.status) && task.dueDate !== null && task.slot === null && task.repeat === null;
}

/** Decide later takes an open whole task that does not repeat, wherever it stands and whatever time it has. */
export function canDecideLater(whole: TaskEntry): boolean {
	return isOpen(whole.task.status) && whole.task.repeat === null;
}

/** The whole-task fields the entry's line holds and may not, taken off; null when it holds none of those. */
function taken(entry: TaskEntry): Partial<Task> | null {
	const repeat = entry.task.repeat !== null && !keepsRepeat(entry);
	const decideLater = entry.task.decideLater !== null && !keepsDecideLater(entry);
	return repeat || decideLater ? { ...(repeat && { repeat: null }), ...(decideLater && { decideLater: null }) } : null;
}

/** Every line without the whole-task fields it may not hold, each task where it stands. */
export function wholeTaskFieldsOnly(doc: TaskDocument): TaskDocument {
	const changes = flatten(doc.allTasks()).flatMap((entry) => {
		const fields = taken(entry);
		return fields ? [[entry, { ...entry.task, ...fields }] as const] : [];
	});
	return changes.length === 0 ? doc : doc.replaceAll(changes);
}
