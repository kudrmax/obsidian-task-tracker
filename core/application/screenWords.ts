/** What the screen says while the tasks file is missing: where it was looked for, and the button that creates it. */
export interface MissingFileWords {
	readonly text: string;
	readonly create: string;
}

/** The words of a screen without its tasks file at `path`. */
export function missingFileWords(path: string): MissingFileWords {
	return { text: `No tasks file at ${path}`, create: "Create file" };
}

/** How many tasks, as a menu of picked tasks names them: «1 task», «3 tasks». */
export function tasksCount(count: number): string {
	return count === 1 ? "1 task" : `${count} tasks`;
}

/** The words of the menu of `count` picked tasks: its title, and its Delete row's. */
export interface PickedWords {
	readonly title: string;
	readonly deleteLabel: string;
}

export function pickedWords(count: number): PickedWords {
	return { title: tasksCount(count), deleteLabel: `Delete ${tasksCount(count)}` };
}
