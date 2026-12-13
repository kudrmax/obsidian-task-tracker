import type { Placement } from "../domain/Placement";
import type { LocalDate, SectionKey } from "../domain/Task";
import type { MenuHandoff, MenuHandoffRow, TaskItem } from "./contracts";
import { plainText } from "../domain/TaskText";
import { dayTitle } from "./dayLabels";
import { isUnder } from "./taskKeys";

/**
 * A hand-off of the menu's tasks to Claude Code in the vault: a row of the menu (`label`, `icon`) whose page opens a new
 * session with the tasks or copies them, the prompt starting with `command` (a vault skill's slash command, or any
 * leading instruction). Another hand-off is one more entry of `CLAUDE_HANDOFFS`: the prompt, the link, the page and the
 * frontends' rows come with it.
 */
export interface ClaudeHandoff {
	readonly id: string;
	readonly label: string;
	readonly icon: string;
	readonly command: string;
}

/** The hand-offs a task's menu and the picked tasks' menu offer, in this order, after the assistant's rows. */
export const CLAUDE_HANDOFFS: readonly ClaudeHandoff[] = [
	{ id: "unstick", label: "Improve tasks with Claude", icon: "sparkles", command: "/unstick-tasks" },
	{ id: "do", label: "Do it in Claude", icon: "sparkles", command: "/do-tasks" },
];

/** Improve tasks with Claude's command: the vault's skill `unstick-tasks` leads the conversation. */
export const DISCUSS_COMMAND = CLAUDE_HANDOFFS[0].command;

/**
 * The most characters of a prompt: what Claude Desktop keeps of a link's `q` (the decoded text, «Open Claude Desktop
 * with a link»). Copy prompt gives the same prompt, so it keeps to it too.
 */
export const PROMPT_LIMIT = 14_000;

/** Where Discuss in Claude can open Claude Code: `folder`, the vault's absolute path; null for a vault with none (only Copy prompt). */
export interface DiscussHost {
	readonly folder: string | null;
}

/** A task of the prompt and the place Max sees it in. */
export interface DiscussTask {
	readonly item: TaskItem;
	readonly where: string;
}

/** How the core names and orders a task's place: its placement, the lists' names Max set, today. */
export interface DiscussPlaces {
	placement(item: TaskItem): Placement;
	listName(list: SectionKey): string;
	readonly today: LocalDate;
}

const WORDS = {
	open: { id: "open", label: "Open in Claude", icon: "openFile" },
	copy: { id: "copy", label: "Copy prompt", icon: "description" },
	copied: "Prompt copied",
	today: "Today",
} as const;

const INDENT = "   ";
const STEP_INDENT = "      ";
const CUT = "…";

/** The places left to right as the screen stands them: Inbox, Backlog, Soon (its far part, then its near), Today, then the days. */
const PLACE_ORDER: Readonly<Record<Placement["kind"], number>> = { inbox: 0, backlog: 1, soonFar: 2, soon: 3, soonNear: 4, now: 5, date: 6 };
const SECTION_ORDER: readonly SectionKey[] = ["inbox", "backlog", "soonFar", "soon", "soonNear", "now", "done"];

/** The link that opens a new Claude Code session in `folder` with `prompt` in its composer. */
export function claudeLink(folder: string, prompt: string): string {
	return `claude://code/new?folder=${encodeURIComponent(folder)}&q=${encodeURIComponent(prompt)}`;
}

/**
 * A prompt of any text as a link opens it (an agent's brief for a new dialog): cut to `PROMPT_LIMIT` as Discuss in
 * Claude's prompt is, `cut` saying so, and the link that opens a new Claude Code session in `folder` with it.
 */
export function promptLink(folder: string, prompt: string): { readonly link: string; readonly cut: boolean } {
	const cut = prompt.length > PROMPT_LIMIT;
	const kept = cut ? `${prompt.slice(0, PROMPT_LIMIT - CUT.length)}${CUT}` : prompt;
	return { link: claudeLink(folder, kept), cut };
}

/** A place as Max sees it: a list by the name he gave it, Today, or a day's weekday and date. */
function whereOf(placement: Placement, places: DiscussPlaces): string {
	if (placement.kind === "now") return WORDS.today;
	if (placement.kind === "date") return dayTitle(placement.date, "other", places.today);
	return places.listName(placement.kind);
}

/** File order: the section's place, then the task's index and its path among the subtasks. */
function byFile(a: TaskItem, b: TaskItem): number {
	const section = SECTION_ORDER.indexOf(a.key.section) - SECTION_ORDER.indexOf(b.key.section);
	if (section !== 0) return section;
	if (a.key.index !== b.key.index) return a.key.index - b.key.index;
	const depth = Math.min(a.key.path.length, b.key.path.length);
	for (let i = 0; i < depth; i++) if (a.key.path[i] !== b.key.path[i]) return a.key.path[i] - b.key.path[i];
	return a.key.path.length - b.key.path.length;
}

/**
 * The menu's tasks the prompt lists: the open ones, each once, a subtask whose task (at any depth) is among them going
 * with that task only; in the screen's order (the places left to right, the days by date, a place's tasks in file order).
 */
export function discussTasks(items: readonly TaskItem[], places: DiscussPlaces): readonly DiscussTask[] {
	const open = items.filter((item, i) => item.open && items.findIndex((other) => other.id === item.id) === i);
	const kept = open.filter((item) => !open.some((other) => other !== item && isUnder(item.key, other.key)));
	const placed = kept.map((item) => ({ item, placement: places.placement(item) }));
	placed.sort((a, b) => {
		const kind = PLACE_ORDER[a.placement.kind] - PLACE_ORDER[b.placement.kind];
		if (kind !== 0) return kind;
		const day = a.placement.kind === "date" && b.placement.kind === "date" ? (a.placement.date < b.placement.date ? -1 : a.placement.date > b.placement.date ? 1 : 0) : 0;
		return day !== 0 ? day : byFile(a.item, b.item);
	});
	return placed.map(({ item, placement }) => ({ item, where: whereOf(placement, places) }));
}

/** The lines of a description, blank ones left out. */
function descriptionLines(item: TaskItem): readonly string[] {
	return (item.description ?? "").split("\n").filter((line) => line.trim() !== "");
}

/** The open subtasks under `item`, each a line indented by its depth, «(next)» on the step its folded card shows. */
function stepLines(item: TaskItem, next: TaskItem | null, depth = 0): readonly string[] {
	return item.subtasks.flatMap((sub) => [`${STEP_INDENT}${"   ".repeat(depth)}- ${sub.title}${sub.id === next?.id ? " (next)" : ""}`, ...stepLines(sub, next, depth + 1)]);
}

/** One task's block, numbered `n`; `cut`, its description kept to its first line. */
function taskBlock(task: DiscussTask, n: number, cut: boolean): string {
	const { item } = task;
	const where = [task.where, ...item.projects.map((p) => `project ${p.name}`)];
	if (item.labels.length > 0) where.push(`${item.labels.length === 1 ? "label" : "labels"} ${item.labels.map((l) => l.name).join(", ")}`);
	const lines = [`${n}. ${item.title}`, `${INDENT}Where: ${where.join(", ")}`];
	if (item.isSubtask && item.parentText !== null) lines.push(`${INDENT}Part of: ${plainText(item.parentText)}`);
	const description = descriptionLines(item);
	if (description.length > 0) {
		const shown = cut && description.length > 1 ? [`${description[0]}${CUT}`] : description;
		lines.push(`${INDENT}Description:`, ...shown.map((line) => `${STEP_INDENT}${line}`));
	}
	const steps = stepLines(item, item.collapsed ? item.card.step : null);
	if (steps.length > 0) lines.push(`${INDENT}Subtasks:`, ...steps);
	return lines.join("\n");
}

function moreLine(left: number): string {
	return `${CUT}and ${left} more ${left === 1 ? "task" : "tasks"}`;
}

/**
 * The prompt for these tasks, in this order: the skill's command, then each task numbered. Past `limit` characters, the
 * descriptions are cut to their first line with «…», the last task's first; then the last tasks are left out, a line
 * «…and N more tasks» in their place. A first task longer than the limit alone is cut off at it.
 */
export function discussPrompt(tasks: readonly DiscussTask[], limit = PROMPT_LIMIT, command = DISCUSS_COMMAND): string {
	const cut = tasks.map(() => false);
	const text = (count: number) => {
		const blocks = tasks.slice(0, count).map((task, i) => taskBlock(task, i + 1, cut[i]));
		const more = count < tasks.length ? [moreLine(tasks.length - count)] : [];
		return [`${command}\n`, ...blocks, ...more].join("\n");
	};
	let whole = text(tasks.length);
	for (let i = tasks.length - 1; i >= 0 && whole.length > limit; i--) {
		cut[i] = true;
		whole = text(tasks.length);
	}
	for (let count = tasks.length - 1; count >= 1 && whole.length > limit; count--) whole = text(count);
	return whole.length > limit ? `${whole.slice(0, limit - CUT.length)}${CUT}` : whole;
}

/**
 * The menu's hand-offs to Claude, each its page ready: offered where the host gives them (`host`, null at the phone's door) while
 * one of the menu's tasks is open, whether a model is chosen or not. Open in Claude only with the vault's folder (never on the phone, issue #103).
 */
export function menuHandoffs(items: readonly TaskItem[], places: DiscussPlaces, host: DiscussHost | null, handoffs: readonly ClaudeHandoff[] = CLAUDE_HANDOFFS): readonly MenuHandoff[] {
	if (host === null) return [];
	const tasks = discussTasks(items, places);
	if (tasks.length === 0) return [];
	return handoffs.map(({ id, label, icon, command }) => {
		const prompt = discussPrompt(tasks, PROMPT_LIMIT, command);
		const link = host.folder === null ? null : claudeLink(host.folder, prompt);
		const rows: readonly MenuHandoffRow[] = link === null ? [WORDS.copy] : [WORDS.open, WORDS.copy];
		return { id, label, icon, prompt, link, rows, copied: WORDS.copied };
	});
}
