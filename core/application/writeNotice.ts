import type { DocChange } from "./TaskWrites";

const REPEAT_REMOVED = "Repeat removed";

/** What a notice says once a write is in the file, about what it took from a task unasked; null: nothing. A repeating task put under another one lost its rule. */
export function writeNotice({ before, after }: DocChange): string | null {
	const repeating = before.allTasks().filter((entry) => entry.task.repeat !== null);
	if (repeating.length === 0) return null;
	return after.movedSince(before, repeating).some((entry) => entry !== undefined && entry.path.length > 0) ? REPEAT_REMOVED : null;
}
