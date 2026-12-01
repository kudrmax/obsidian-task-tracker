import type { AssistantOutcome } from "../contracts";
import type { AssistantAction, Rewrite } from "./actions/action";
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

/** A rewrite as a list item: the new title in bold, the old one struck under it, and why it wasn't written. */
function item(rewrite: Rewrite, why?: string): string {
	const under = `~~${escaped(rewrite.from)}~~${why ? ` ${why}` : ""}`;
	return `- **${escaped(rewrite.to)}**  \n  ${under}`;
}

/** Plain text in markdown: every mark that could start formatting, a link or a tag taken as itself. */
function escaped(text: string): string {
	return text.replace(/[\\`*_~[\]()<>#|!]/g, (mark) => `\\${mark}`);
}
