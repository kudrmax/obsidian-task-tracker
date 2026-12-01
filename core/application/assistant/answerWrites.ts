import type { AssistantOutcome } from "../contracts";
import type { AssistantAction, Rewrite, Split } from "./actions/action";
import { type AssistantTasks, TaskLookup } from "./tasks";

/** Why a new title was not written: the task removed, closed or renamed by Max during the wait, a link in its title, or the write failed. */
type Kept = "removed" | "closed" | "edited" | "links" | "failed";

const KEPT_WORDS: Readonly<Record<Kept, string>> = {
	removed: "The task was deleted meanwhile.",
	closed: "The task was closed meanwhile.",
	edited: "You renamed it meanwhile: your title stays.",
	links: "Its title has a link, which a new title would lose: rename it by hand.",
	failed: "Couldn't rename it.",
};

const RENAMED = "Renamed. Undo takes it back.";
const NOT_RENAMED = "Not renamed:";

/**
 * The rewrites written, each only on the task as it was sent: one deleted, closed, or renamed by Max during the wait keeps
 * its title (his edit is never overwritten), and so does one whose title holds a link. Each task is read anew before its
 * rename, so every write takes its key as the file then has it. The answer says what was renamed and what wasn't, and why.
 */
export async function rewritten(action: AssistantAction, rewrites: readonly Rewrite[], tasks: AssistantTasks): Promise<AssistantOutcome> {
	const done: Rewrite[] = [];
	const kept: { readonly rewrite: Rewrite; readonly why: Kept }[] = [];
	const errors: string[] = [];
	for (const rewrite of rewrites) {
		const why = await renamed(rewrite, tasks).catch((error: unknown) => {
			errors.push(`${rewrite.from}: ${String(error)}`);
			return "failed" as const;
		});
		if (why === null) done.push(rewrite);
		else kept.push({ rewrite, why });
	}
	const lines: string[] = [];
	if (done.length > 0) lines.push(RENAMED, "", ...done.map((rewrite) => item(rewrite)));
	if (kept.length > 0) lines.push(...(lines.length > 0 ? [""] : []), NOT_RENAMED, "", ...kept.map(({ rewrite, why }) => item(rewrite, KEPT_WORDS[why])));
	return { kind: "note", title: action.title, note: lines.join("\n"), detail: errors.length > 0 ? errors.join("\n") : null };
}

/** One rewrite written: null once renamed, else why not. */
async function renamed(rewrite: Rewrite, tasks: AssistantTasks): Promise<Kept | null> {
	const task = new TaskLookup(await tasks.listed()).find(rewrite.taskId);
	if (task === null) return "removed";
	if (!task.open) return "closed";
	if (task.title !== rewrite.from) return "edited";
	if (task.text !== task.title) return "links";
	return (await tasks.rename(task.key, rewrite.to)) === null ? "failed" : null;
}

const ADDED = "Subtasks added. Undo takes them back.";
const NOT_ADDED = "Not split:";
type SplitKept = "removed" | "closed" | "failed";
const SPLIT_KEPT: Readonly<Record<SplitKept, string>> = { removed: KEPT_WORDS.removed, closed: KEPT_WORDS.closed, failed: "Couldn't add its subtasks." };
/** Some subtasks went in, then the task went or a write failed: how many. */
const PART_ADDED = "Only {added} of {all} were added: {why}";

/** How far a task's subtasks went in: how many, and why it stopped there (null: all of them). */
interface Added {
	readonly added: number;
	readonly why: SplitKept | null;
	readonly error: string | null;
}

/**
 * The splits written: each task's subtasks added after the ones it has, in order, on the task as it now stands (a rename
 * meanwhile changes nothing: nothing is overwritten); a folded task stays folded. One deleted or closed during the wait gets
 * none. The answer lists each task with the subtasks that went in, and says what didn't and why.
 */
export async function splitDone(action: AssistantAction, splits: readonly Split[], tasks: AssistantTasks): Promise<AssistantOutcome> {
	const lines: string[] = [];
	const kept: string[] = [];
	const errors: string[] = [];
	for (const split of splits) {
		const { added, why, error } = await subtasksAdded(split, tasks);
		if (error !== null) errors.push(`${split.title}: ${error}`);
		const head = `- **${escaped(split.title)}**`;
		if (added === 0) {
			kept.push(`${head} ${SPLIT_KEPT[why ?? "failed"]}`);
			continue;
		}
		const part = why === null ? "" : ` ${PART_ADDED.replace("{added}", String(added)).replace("{all}", String(split.subtasks.length)).replace("{why}", SPLIT_KEPT[why])}`;
		lines.push(`${head}${part}`, ...split.subtasks.slice(0, added).map((sub) => `  - ${escaped(sub)}`));
	}
	const note = [...(lines.length > 0 ? [ADDED, "", ...lines] : []), ...(kept.length > 0 ? [...(lines.length > 0 ? [""] : []), NOT_ADDED, "", ...kept] : [])];
	return { kind: "note", title: action.title, note: note.join("\n"), detail: errors.length > 0 ? errors.join("\n") : null };
}

/**
 * One task's subtasks added, the task read anew before each so its key is the file's. Adding a subtask unfolds its task
 * (as the menu's Subtask on an unfolded card does); a task that was folded is folded again after the last one, so its card
 * still shows its next step.
 */
async function subtasksAdded(split: Split, tasks: AssistantTasks): Promise<Added> {
	let added = 0;
	let folded: boolean | null = null;
	const end = (why: SplitKept | null, error: string | null = null): Added => ({ added, why, error });
	try {
		for (const text of split.subtasks) {
			const task = new TaskLookup(await tasks.listed()).find(split.taskId);
			if (task === null) return end("removed");
			if (!task.open) return end("closed");
			folded ??= task.collapsed;
			await tasks.createSubtask(task.key, { text, placement: { kind: "inbox" } });
			added++;
		}
		const task = new TaskLookup(await tasks.listed()).find(split.taskId);
		if (folded && task && !task.collapsed) await tasks.toggleCollapsed(task.key);
		return end(null);
	} catch (error) {
		return end("failed", String(error));
	}
}

/** A rewrite as a list item: the new title in bold, the old one struck under it, and why it wasn't written. */
function item(rewrite: Rewrite, why?: string): string {
	const under = `~~${escaped(rewrite.from)}~~${why ? ` ${why}` : ""}`;
	return `- **${escaped(rewrite.to)}**  \n  ${under}`;
}

/** Plain text in markdown: every mark that could start formatting, a link or a tag taken as itself. */
function escaped(text: string): string {
	return text.replace(/[\\`*_~[\]()<>#|!]/g, (mark) => `\\${mark}`);
}
