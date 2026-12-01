import { labelTitle } from "../../domain/Label";
import { minutesToHHMM } from "../../domain/LocalDate";
import type { SectionKey } from "../../domain/Task";
import type { TaskItem } from "../contracts";

/**
 * How an action shows the model its tasks. `candidates`: only what Max can start now (`candidatesOf`), each with its
 * goals and the steps after it; for an action that chooses what to do. `tasks`: the tasks sent as they are, each open
 * subtask right after its task; for an action about the tasks pressed on. `step`: the one task pressed on (the target), with
 * the goals above it and every subtask it has, done ones too; for an action that names its next step (AI first step).
 */
export type BriefingKind = "candidates" | "tasks" | "step";

/** What a question tells the model of the tasks, and which task each ref names (`TaskItem.id`). Plain data. */
export interface Briefing {
	/** JSON: today and the candidates (or the tasks), each by its ref. */
	readonly input: string;
	/** Ref → `TaskItem.id`: the candidates only, or every task sent. */
	readonly refs: Readonly<Record<string, string>>;
}

/** Something Max can start now: a task, a folded task's next step, or an unfolded task's subtask. */
export interface Candidate {
	readonly item: TaskItem;
	/** The task at the top of its tree: its list is the candidate's. */
	readonly top: TaskItem;
	/** The tasks above it, the top one first. */
	readonly goals: readonly TaskItem[];
	/** For a folded task's next step: the open tasks of that folded branch after the step, file order, depth first. */
	readonly after: readonly TaskItem[];
}

/** A step after the candidate, as the model reads it: a task is always its title and its description. */
export interface BriefedStep {
	readonly title: string;
	/** Its nested lines without a checkbox, Markdown. */
	readonly description: string | null;
}

/** What a goal tells the model: what it is for, not something to choose. */
export interface BriefedGoal extends BriefedStep {
	/** Its due date, ISO. */
	readonly due: string | null;
	/** The time it is put on: HH:MM today, else ISO, `2026-11-20T10:00`. */
	readonly time: string | null;
	/** Each project with the projects above it, top first: «Люди → Окружение в Сербии → Где знакомиться». */
	readonly projects: readonly string[];
	readonly labels: readonly string[];
}

/** A candidate as the model reads it: words, not codes. */
export interface BriefedCandidate extends BriefedGoal {
	readonly ref: string;
	/** Its top task's list. */
	readonly list: "today" | "soon" | "inbox" | "backlog" | "done";
	readonly inProgress: boolean;
	readonly goals: readonly BriefedGoal[];
	/** The steps after it in its folded branch. */
	readonly after: readonly BriefedStep[];
}

/** A task sent as it is: its ref, its words, and the ref of the task it is a step of. */
export interface BriefedTask extends BriefedGoal {
	readonly ref: string;
	readonly list: BriefedCandidate["list"];
	readonly inProgress: boolean;
	readonly parent: string | null;
	/** Sent for an action on the tasks pressed on (a `target` scope): whether this one is pressed on, or only context under one. */
	readonly picked?: boolean;
}

/** A task kept from the model: it and every task under it are not sent. */
export type KeptBack = (task: TaskItem) => boolean;

const NONE_KEPT: KeptBack = () => false;

const LIST_WORDS: Readonly<Record<SectionKey, BriefedCandidate["list"]>> = { now: "today", soon: "soon", soonFar: "soon", soonNear: "soon", inbox: "inbox", backlog: "backlog", done: "done" };

/**
 * What Max can start now among `tasks` (open, each with its open subtasks), in file order: a task with no open subtask
 * itself; a folded task only its next step, the one its card shows; an unfolded task with open subtasks not itself but
 * each open subtask by these same rules. A task met twice is a candidate once. A task `kept` back is no candidate, nor is
 * anything under it: a candidate is left out when it or any task above it is kept back.
 */
export function candidatesOf(tasks: readonly TaskItem[], kept: KeptBack = NONE_KEPT): readonly Candidate[] {
	const found: Candidate[] = [];
	const seen = new Set<string>();
	const add = (candidate: Candidate): void => {
		if (seen.has(candidate.item.id)) return;
		seen.add(candidate.item.id);
		found.push(candidate);
	};
	const walk = (item: TaskItem, top: TaskItem, goals: readonly TaskItem[]): void => {
		if (!item.open || kept(item)) return;
		const step = item.collapsed ? item.card.step : null;
		if (step) {
			const candidate = stepOf(item, step, top, goals);
			if (!kept(step) && !candidate.goals.some(kept)) add(candidate);
		}
		else if (item.subtasks.length === 0) add({ item, top, goals, after: [] });
		else for (const sub of item.subtasks) walk(sub, top, [...goals, item]);
	};
	for (const item of tasks) walk(item, item, []);
	return found;
}

/** The next step of the folded `folded`: the tasks between them are its goals too, the open ones after it its `after`. */
function stepOf(folded: TaskItem, step: TaskItem, top: TaskItem, goals: readonly TaskItem[]): Candidate {
	const flat: { item: TaskItem; above: readonly TaskItem[] }[] = [];
	const flatten = (item: TaskItem, above: readonly TaskItem[]): void => {
		flat.push({ item, above });
		for (const sub of item.subtasks) flatten(sub, [...above, item]);
	};
	for (const sub of folded.subtasks) flatten(sub, [folded]);
	const at = flat.findIndex((entry) => entry.item.id === step.id);
	return { item: step, top, goals: [...goals, ...flat[at].above], after: flat.slice(at + 1).map((entry) => entry.item) };
}

/**
 * The briefing of `tasks` on `today`, the action's kind, without the tasks `kept` back: refs t1, t2… in the order sent.
 * `targetIds`: the tasks the button was pressed on (`step` reads the first, found at any depth of `tasks`; `tasks` marks
 * each task sent as picked or not, a subtask picked with its task too, when the action's scope is the target's).
 */
export function briefingOf(kind: BriefingKind, today: string, tasks: readonly TaskItem[], kept: KeptBack = NONE_KEPT, targetIds: readonly string[] = []): Briefing {
	if (kind === "step") return stepBriefing(today, tasks, targetIds[0] ?? null);
	return kind === "candidates" ? candidatesBriefing(today, tasks, kept) : tasksBriefing(today, tasks, kept, targetIds.length > 0 ? new Set(targetIds) : null);
}

/** A subtask as `step` sends it: its title, whether it is done (closed), and its own subtasks. */
interface BriefedSubtask {
	readonly title: string;
	readonly done: boolean;
	readonly subtasks: readonly BriefedSubtask[];
}

/** The open task `id` found among `tasks` at any depth, with the goals above it and all its subtasks; none for a task closed or gone. */
function stepBriefing(today: string, tasks: readonly TaskItem[], id: string | null): Briefing {
	const found = id === null ? null : withGoals(tasks, id, []);
	if (!found?.item.open) return { input: JSON.stringify({ today }), refs: {} };
	const { item, goals } = found;
	const subtask = (sub: TaskItem): BriefedSubtask => ({ title: sub.title, done: !sub.open, subtasks: sub.allSubtasks.map(subtask) });
	const { title, description, ...marks } = briefedGoal(item, today);
	const top = goals[0] ?? item;
	const task = { title, description, list: LIST_WORDS[top.list], inProgress: item.status === "inProgress", ...marks, goals: goals.map((goal) => briefedGoal(goal, today)), subtasks: item.allSubtasks.map(subtask) };
	return { input: JSON.stringify({ today, task }), refs: { t1: item.id } };
}

function withGoals(items: readonly TaskItem[], id: string, goals: readonly TaskItem[]): { item: TaskItem; goals: readonly TaskItem[] } | null {
	for (const item of items) {
		if (item.id === id) return { item, goals };
		const found = withGoals(item.subtasks, id, [...goals, item]);
		if (found) return found;
	}
	return null;
}

/** Each open task of `tasks` with its open subtasks right after it, a task met twice sent once. */
function tasksBriefing(today: string, tasks: readonly TaskItem[], kept: KeptBack, picked: ReadonlySet<string> | null): Briefing {
	const briefed: BriefedTask[] = [];
	const refs: Record<string, string> = {};
	const seen = new Set<string>();
	const add = (item: TaskItem, top: TaskItem, parent: string | null): void => {
		if (!item.open || kept(item) || seen.has(item.id)) return;
		seen.add(item.id);
		const ref = `t${briefed.length + 1}`;
		refs[ref] = item.id;
		const { title, description, ...marks } = briefedGoal(item, today);
		briefed.push({ ref, title, list: LIST_WORDS[top.list], inProgress: item.status === "inProgress", ...marks, description, parent, ...(picked ? { picked: picked.has(item.id) } : {}) });
		for (const sub of item.subtasks) add(sub, top, ref);
	};
	for (const item of tasks) add(item, item, null);
	return { input: JSON.stringify({ today, tasks: briefed }), refs };
}

/** What Max can start now among `tasks`, each with what it is for. */
function candidatesBriefing(today: string, tasks: readonly TaskItem[], kept: KeptBack): Briefing {
	const refs: Record<string, string> = {};
	const candidates = candidatesOf(tasks, kept).map((candidate, index): BriefedCandidate => {
		const ref = `t${index + 1}`;
		refs[ref] = candidate.item.id;
		const { title, description, ...marks } = briefedGoal(candidate.item, today);
		return {
			ref,
			title,
			list: LIST_WORDS[candidate.top.list],
			inProgress: candidate.item.status === "inProgress",
			...marks,
			description,
			goals: candidate.goals.map((goal) => briefedGoal(goal, today)),
			after: candidate.after.map((item) => ({ title: item.title, description: item.description })),
		};
	});
	return { input: JSON.stringify({ today, candidates }), refs };
}

/** No task to send. */
export function isEmptyBriefing(briefing: Briefing): boolean {
	return Object.keys(briefing.refs).length === 0;
}

function briefedGoal(item: TaskItem, today: string): BriefedGoal {
	return {
		title: item.title,
		description: item.description,
		due: item.dueDate,
		time: item.slot ? `${item.slot.date === today ? "" : `${item.slot.date}T`}${minutesToHHMM(item.slot.start)}` : null,
		projects: item.projects.map((project) => project.path.join(" → ")),
		labels: item.labels.map((label) => labelTitle(label.name)),
	};
}

