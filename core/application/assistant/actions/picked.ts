import type { Briefing } from "../briefing";

/** A task the briefing sent: its title as it then stood, and whether it was pressed on (no parent) or sent only as context. */
export interface SentTask {
	readonly id: string;
	readonly title: string;
	readonly picked: boolean;
}

/** A `tasks` briefing's tasks by ref: what an action on the tasks pressed on reads its answer against. */
export function sentTasks(briefing: Briefing): ReadonlyMap<string, SentTask> {
	const sent = new Map<string, SentTask>();
	const { tasks } = JSON.parse(briefing.input) as { tasks?: readonly { ref: string; title: string; parent: string | null; picked?: boolean }[] };
	for (const task of tasks ?? []) {
		const id = Object.prototype.hasOwnProperty.call(briefing.refs, task.ref) ? briefing.refs[task.ref] : undefined;
		if (id !== undefined) sent.set(task.ref, { id, title: task.title, picked: task.picked ?? task.parent === null });
	}
	return sent;
}

/** A title on one line: its line breaks spaces, its spaces single, trimmed. */
export function oneLine(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}
