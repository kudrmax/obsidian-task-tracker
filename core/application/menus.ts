import { repeatRow } from "./repeatWords";
import { drawnGroup, firstDecideLaterDay } from "../domain/decideLater";
import { addDays } from "../domain/LocalDate";
import type { LabelLevel } from "../domain/Label";
import { type LocalDate, nextProgress, REMINDER_KINDS, type SectionKey, type TaskStatus } from "../domain/Task";
import { projectKey } from "../domain/Project";
import { NO_PROJECT } from "./projects";
import type { ColumnSections, DropColumn, MenuAction, MenuActionGroup, MenuHandoff, MenuEditId, MenuGroupId, MenuFrom, MenuOpenId, MenuProject, MenuRepeatOf, ProjectRef, MenuScreen, MenuSections, MenuStatus, MenuStatusId, QuickMove, QuickMoveId, TaskItem, TaskKey, TaskMenuModel } from "./contracts";
import type { Placement } from "../domain/Placement";
import { type RepeatRule, sameRule } from "../domain/Repeat";
import type { GroupedList } from "../domain/Lists";
import { ENTRY_PLACES, listChoices, placeable } from "./placeChoices";
import { type BulkActionId, type MenuContext, type MenuOf, menuActions, statusOf, TASK_MENU_GROUPS, writesOf, type TaskActionId, type TaskMenuActionId } from "./taskActions";
import { type SectionOffer, sectionChoice } from "./sections";
import { isUnder, keyId, samePlace } from "./taskKeys";

/** The labels a task's card wears: its own, and a folded card's shown step's too (Max, issue #89). */
function wears(item: TaskItem, name: string): boolean {
	return [...item.labels, ...(item.card.step?.labels ?? [])].some((label) => label.name === name);
}

/** The label is on: every task's card wears it. */
export function labelOn(items: readonly TaskItem[], name: string): boolean {
	return items.length > 0 && items.every((item) => wears(item, name));
}

/**
 * A tap on a label: the tasks' labels after it, each task by its key. On, it goes off them all, and off a folded card's
 * shown step too; else it goes last on each task whose card doesn't wear it (a folded task, not its step: it stays
 * through the steps done, Max, issue #89). The tasks' own come first, in the order given, the steps after them.
 */
export function toggledLabels(items: readonly TaskItem[], name: string): readonly { readonly key: TaskKey; readonly labels: readonly string[] }[] {
	const on = labelOn(items, name);
	const names = (item: TaskItem) => item.labels.map((label) => label.name);
	const own = items.map((item) => ({ key: item.key, labels: on ? names(item).filter((n) => n !== name) : wears(item, name) ? names(item) : [...names(item), name] }));
	const steps = on ? items.flatMap((item) => (item.card.step && names(item.card.step).includes(name) ? [{ key: item.card.step.key, labels: names(item.card.step).filter((n) => n !== name) }] : [])) : [];
	/** A shown step picked too, or shown by two folded cards, is written once. */
	return [...own, ...steps].filter((step, i, all) => i < own.length || !all.slice(0, i).some((other) => samePlace(other.key, step.key)));
}

const MOVE_ORDER: readonly QuickMoveId[] = ["today", "tomorrow", "pick"];

/** Today, Tomorrow and Pick a date, without the day the task stands on already; a task that may not be put off has none. */
export function quickMoves(item: TaskItem, today: LocalDate): readonly QuickMove[] {
	if (!item.can.postpone) return [];
	const moves: readonly QuickMove[] = [
		{ id: "today", date: today },
		{ id: "tomorrow", date: addDays(today, 1) },
		{ id: "pick", date: null },
	];
	return moves.filter((move) => move.date === null || move.date !== item.day);
}

/** The moves any of the tasks has, in the order Today, Tomorrow, Pick a date. */
function sharedMoves(items: readonly TaskItem[], today: LocalDate): readonly QuickMove[] {
	const offered = items.flatMap((item) => quickMoves(item, today));
	return MOVE_ORDER.flatMap((id) => offered.find((move) => move.id === id) ?? []);
}

/** The due date every task has; none when they differ. */
function sharedDueDate(items: readonly TaskItem[]): LocalDate | null {
	const first = items[0]?.dueDate ?? null;
	return items.every((item) => item.dueDate === first) ? first : null;
}

export type { MenuOf } from "./taskActions";

const A_LIST_CARD: MenuOf = { kind: "task", from: "day" };

const COLUMNS: ReadonlySet<MenuFrom> = new Set<DropColumn>(["day", "soon", "soonFar", "soonNear", "inbox", "backlog"]);


const LIST_CARD_MENU: Readonly<Record<SectionKey, MenuFrom>> = { now: "day", soon: "soon", soonFar: "soonFar", soonNear: "soonNear", inbox: "inbox", backlog: "backlog", done: "done" };

/** Where the screen opens a task's menu from when it is drawn as its list's card: its list's column, or Done. */
export function listCardMenuFrom(item: TaskItem): MenuFrom {
	return LIST_CARD_MENU[item.list];
}

/** Whether Select tasks picks a card drawn there: a list column's; never the timeline's, Done's, a stack's or the whole screen's. */
export function canPick(from: MenuFrom): boolean {
	return COLUMNS.has(from);
}

/**
 * The sections a menu offers, opened from cards at `froms`: the screen's offer when every card stands in a list column
 * that shows its list's sections (`columnSections`); none from the timeline, Done, a stack or the whole screen.
 */
export function menuOffer(froms: readonly MenuFrom[], screen: MenuScreen, columnSections: (column: DropColumn, date: LocalDate) => ColumnSections | null): SectionOffer | null {
	const shown = froms.every((from) => COLUMNS.has(from) && columnSections(from as DropColumn, screen.day) !== null);
	return shown ? screen.offer : null;
}

/** What a status tile writes; null for Stop, which stops the task as `stop` does. */
export function tileStatus(id: MenuStatusId): TaskStatus | null {
	const statuses: Readonly<Record<MenuStatusId, TaskStatus | null>> = { done: "done", inProgress: "inProgress", stopProgress: "todo", wontDo: "cancelled", stop: null };
	return statuses[id];
}

/**
 * The task a status tile of a card's menu writes: a folded card's shown step (Max, 11-12: Done, In progress and Won't
 * do on a folded card are for the task he looks at), any other card's own task. The rest of the menu stays the folded
 * task's: a move or a label is for the whole group.
 */
function statusTask(item: TaskItem, from: MenuFrom): TaskItem {
	if (from === "timeline") return item.block.step ?? item;
	return COLUMNS.has(from) ? (item.card.step ?? item) : item;
}

/** The tasks the status tiles write: one task's menu from `of.from`, the bulk menu's each from its column (`froms`). */
function statusTasks(items: readonly TaskItem[], of: MenuOf, froms: readonly MenuFrom[]): readonly TaskItem[] {
	return items.map((item, i) => statusTask(item, of.kind === "task" ? of.from : (froms[i] ?? "full")));
}

/** The older menu's edit rows, in its order: each one the table offers, but Repeat on a step, whose sheet there reads the step alone. */
const OLD_EDITS: readonly MenuEditId[] = ["rename", "reminder", "description", "repeat", "section", "project", "subtask", "firstStep"];
const OLD_OPENS: readonly MenuOpenId[] = ["openFull", "openInObsidian"];

/** The progress tile is named for what it sets: In progress, or Stop progress once every task is in progress. */
function progressOf(items: readonly TaskItem[]): Extract<MenuStatusId, "inProgress" | "stopProgress"> {
	return nextProgress(items.map((item) => item.status)) === "todo" ? "stopProgress" : "inProgress";
}

/** The table's groups for these tasks, each action with what it writes: a status tile its status, Today or Tomorrow its day. */
function menuLayout(ctx: MenuContext, statusFor: readonly TaskItem[], moves: readonly QuickMove[]): readonly MenuActionGroup[] {
	const progress = progressOf(statusFor);
	const dayOf = (id: TaskActionId): LocalDate | null => moves.find((move) => move.id === id)?.date ?? (id === "today" ? ctx.today : id === "tomorrow" ? addDays(ctx.today, 1) : null);
	const groups = menuActions(ctx).map(({ group, actions }) => ({ group, actions: actions.map((action): MenuAction => ({ ...action, status: statusOf(action.id, progress), date: dayOf(action.id), writes: writesOf(action.id) })) }));
	if (ctx.of.kind === "bulk") return groups;
	const copyAt = TASK_MENU_GROUPS.indexOf("copy");
	const before = groups.filter((g) => TASK_MENU_GROUPS.indexOf(g.group) < copyAt);
	return [...before, { group: "copy", actions: [] }, ...groups.slice(before.length)];
}

/** The ids the layout offers. */
function offeredIds(layout: readonly MenuActionGroup[]): ReadonlySet<TaskActionId> {
	return new Set(layout.flatMap((group) => group.actions.map((action) => action.id)));
}

/** The status tiles as the layout offers them, each with whether it asks. */
function menuStatuses(layout: readonly MenuActionGroup[]): readonly MenuStatus[] {
	return layout.flatMap((group) => group.actions.flatMap((action) => (action.status ? [{ id: action.status, confirm: action.asks }] : [])));
}

function menuSections(items: readonly TaskItem[], offer: SectionOffer | null, of: MenuOf): MenuSections | null {
	const choice = offer ? sectionChoice(items, offer) : null;
	if (!choice) return null;
	const shared = items.every((item) => drawnGroup(item) === choice.current);
	const names = [...choice.names, null];
	return { choice, options: names.map((name) => ({ name, checked: shared && name === choice.current })), create: of.kind === "task" };
}

/** A project the Project page offers, with its indent in the tree. */
export interface ProjectChoice {
	readonly project: ProjectRef;
	readonly depth: number;
}

/** The Project page of these tasks: the tree's projects, each checked while every task has it. Only subtasks: disabled, showing their parent's. */
export function menuProject(items: readonly TaskItem[], known: readonly ProjectChoice[]): MenuProject {
	return projectPage(
		items.map((item) => item.projects),
		known,
		items.every((item) => !item.can.setProject),
	);
}

/** «New project…»: the Project page's last option. */
export const NEW_PROJECT = "New project…";

/**
 * A Project page for `chosen`, the projects of each of the tasks or fields it is for: the tree's projects in its order,
 * then a chosen one the tree lacks; each checked while all have it; No project checked while none has any.
 */
export function projectPage(chosen: readonly (readonly ProjectRef[])[], known: readonly ProjectChoice[], disabled = false): MenuProject {
	const key = (ref: ProjectRef) => projectKey(ref.name);
	const options = [...known];
	for (const refs of chosen) for (const ref of refs) if (!options.some((option) => key(option.project) === key(ref))) options.push({ project: { ...ref, mark: true }, depth: 0 });
	const all = (ref: ProjectRef) => chosen.length > 0 && chosen.every((refs) => refs.some((r) => key(r) === key(ref)));
	const first = chosen[0] ?? [];
	const same = chosen.every((refs) => refs.length === first.length && refs.every((ref, i) => key(ref) === key(first[i])));
	const none = chosen.every((refs) => refs.length === 0);
	const shared = first.find(all) ?? null;
	return {
		value: none ? NO_PROJECT : same ? (first.length === 1 ? first[0].name : `${first[0].name} +${first.length - 1}`) : "",
		current: shared,
		options: options.map(({ project, depth }) => {
			const checked = all(project);
			return { project, depth, checked, disabled: project.folder && !checked };
		}),
		none,
		noneLabel: NO_PROJECT,
		disabled,
		newLabel: NEW_PROJECT,
	};
}

/** The menu's groups top to bottom, the same in every frontend. */
export const MENU_GROUPS: readonly MenuGroupId[] = ["statuses", "labels", "moves", "edits", "opens", "remove"];

/** The rule every task shares, a step's its whole task's; none when they differ. */
function sharedRule(items: readonly TaskItem[]): RepeatRule | null {
	const first = items[0]?.whole.repeat ?? null;
	return items.every((item) => sameRule(item.whole.repeat, first)) ? first : null;
}

/** What the Repeat page starts from: the shared rule, and the first task's day that may repeat (else the first's, else today). */
function repeatOf(items: readonly TaskItem[], today: LocalDate): MenuRepeatOf {
	const holder = items.find((item) => item.whole.repeatable) ?? items[0];
	return { repeat: sharedRule(items), repeatDay: holder?.whole.repeatDay ?? today };
}

/** The Decide later page's tile that lets the core pick the day. */
export const AUTOMATICALLY = "Automatically";

/**
 * The menu of one task or of several picked at once: what each group offers, what is on, what can't be pressed, what
 * asks first. Which actions stand where is the table's (`TASK_ACTIONS`); `placements`, each task's place, light Pick a
 * date's list tiles.
 */
export function taskMenu(items: readonly TaskItem[], today: LocalDate, labels: readonly LabelLevel[], offer: SectionOffer | null, of: MenuOf = A_LIST_CARD, projects: readonly ProjectChoice[] = [], froms: readonly MenuFrom[] = [], placements: readonly Placement[] = [], places: readonly GroupedList[] = ENTRY_PLACES, assistant = false, handoffs: readonly MenuHandoff[] = []): TaskMenuModel {
	const sections = menuSections(items, offer, of);
	const statusFor = statusTasks(items, of, froms);
	const project = menuProject(items, projects);
	const moves = sharedMoves(items, today);
	const ctx: MenuContext = { items, statusTasks: statusFor, of, today, sections, project, labels: labels.length, assistant };
	const layout = menuLayout(ctx, statusFor, moves);
	const offered = offeredIds(layout);
	const edits = OLD_EDITS.filter((id) => offered.has(id) && (id !== "repeat" || items.every((item) => !item.isSubtask)));
	return {
		layout,
		groups: MENU_GROUPS,
		opens: OLD_OPENS.filter((id) => offered.has(id)),
		places: placeable(items) && offered.has("pickDate") ? listChoices(placements, places) : [],
		repeatOf: repeatOf(items, today),
		decideLater: offered.has("decideLater") ? { automatic: AUTOMATICALLY, firstDay: firstDecideLaterDay(today) } : null,
		statuses: menuStatuses(layout),
		statusTasks: statusFor,
		peek: of.kind === "task" && of.from !== "full" && statusFor[0]?.description != null ? statusFor[0] : null,
		parents: [],
		parentNotes: [],
		labels: { tiles: labels.map((label) => ({ label, on: labelOn(items, label.name) })) },
		moves,
		removeDue: items.some((item) => item.can.removeDue),
		dueDate: sharedDueDate(items),
		sections,
		project,
		edits,
		subtaskOnStep: of.kind === "task" && COLUMNS.has(of.from) && statusFor[0] !== items[0],
		reminders: edits.includes("reminder") ? REMINDER_KINDS.map((kind) => ({ kind, checked: kind === items[0].reminder })) : [],
		repeat: repeatRow(sharedRule(items)),
		remove: offered.has("delete") ? { confirm: layout.some((g) => g.actions.some((a) => a.id === "delete" && a.asks)) } : null,
		handoffs,
	};
}

/** One task's menu: the table offers it only its own actions (`TaskMenuActionId`); `assistant`, a model is served for it (AI first step); `handoffs`, its hand-offs to Claude (Discuss in Claude). */
export function oneTaskMenu(item: TaskItem, today: LocalDate, labels: readonly LabelLevel[], offer: SectionOffer | null, from: MenuFrom, projects: readonly ProjectChoice[] = [], placement?: Placement, places: readonly GroupedList[] = ENTRY_PLACES, assistant = false, handoffs: readonly MenuHandoff[] = []): TaskMenuModel<TaskMenuActionId> {
	return taskMenu([item], today, labels, offer, { kind: "task", from }, projects, [], placement ? [placement] : [], places, assistant, handoffs) as TaskMenuModel<TaskMenuActionId>;
}

/** The bulk menu: the table offers it only its own actions (`BulkActionId`); `handoffs`, its hand-offs to Claude (Discuss in Claude). */
export function bulkMenuOf(items: readonly TaskItem[], today: LocalDate, labels: readonly LabelLevel[], offer: SectionOffer | null, projects: readonly ProjectChoice[] = [], froms: readonly MenuFrom[] = [], placements: readonly Placement[] = [], places: readonly GroupedList[] = ENTRY_PLACES, handoffs: readonly MenuHandoff[] = []): TaskMenuModel<BulkActionId> {
	return taskMenu(items, today, labels, offer, { kind: "bulk" }, projects, froms, placements, places, false, handoffs) as TaskMenuModel<BulkActionId>;
}

/** The picked tasks a lifted one carries along: all but itself and those under another picked one, which go with it. */
export function carriedWith(lifted: TaskKey, picked: readonly TaskKey[]): readonly TaskKey[] {
	const id = keyId(lifted);
	if (!picked.some((key) => keyId(key) === id)) return [];
	return picked.filter((key) => keyId(key) !== id && !picked.some((other) => other !== key && isUnder(key, other)));
}
