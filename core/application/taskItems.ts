import { canPostpone, canRemoveDue, dayOfTask } from "../domain/Days";
import { descriptionLines, descriptionMarkdown } from "../domain/description";
import { type LabelLevel, prefixedTitle } from "../domain/Label";
import { DayBoundary } from "../domain/DayBoundary";
import { dayOf, hasOpenSubtask } from "../domain/operations";
import { repeatDay } from "../domain/RepeatDraft";
import { repeatable } from "../domain/queries";
import { canRemind, isOpen, type LocalDate } from "../domain/Task";
import type { TaskEntry } from "../domain/TaskDocument";
import { plainText } from "../domain/TaskText";
import { nextStep } from "../domain/NextStep";
import { markColors } from "./marks";
import { canDecideLater } from "../domain/wholeTask";
import type { ProjectRef, SubtaskProgress, TaskBlock, TaskCard, TaskItem } from "./contracts";
import { keyOf } from "./taskKeys";

/** Of the task's own subtasks, the done ones out of all but those given up. */
function progressOf(entry: TaskEntry): SubtaskProgress | null {
	if (entry.subtasks.length === 0) return null;
	const counted = entry.subtasks.filter((s) => s.task.status !== "cancelled");
	return { done: counted.filter((s) => s.task.status === "done").length, total: counted.length };
}


/** How the items read the settings: the labels of names in the settings' order. */
export interface ItemLevels {
	labelsOf(names: readonly string[]): readonly LabelLevel[];
	/** A task's projects as the screen shows them, by their names. */
	projectsOf(names: readonly string[]): readonly ProjectRef[];
}

const NO_LEVELS: ItemLevels = { labelsOf: () => [], projectsOf: () => [] };

/**
 * The labels in the settings' order, a label by a usable name; `prefixes`
 * false: the labels show no prefix before a title (the phone's door: the app shows titles as written).
 */
export function itemLevels(labels: readonly LabelLevel[], projectOf: (name: string) => ProjectRef = (name) => ({ name, path: [name], note: null, canOpenNote: false, mark: true, folder: false }), prefixes = true): ItemLevels {
	const shown = prefixes ? labels : labels.map((label) => ({ ...label, titlePrefix: "" }));
	return {
		labelsOf: (names) => shown.filter((l) => names.includes(l.name)),
		projectsOf: (names) => names.map(projectOf),
	};
}

/** The item of the task with this id among `items` and their subtasks, at every depth. */
function itemWithId(items: readonly TaskItem[], id: string): TaskItem | null {
	for (const item of items) {
		if (item.id === id) return item;
		const inner = itemWithId(item.allSubtasks, id);
		if (inner) return inner;
	}
	return null;
}

/** What a card shows of its own task, whatever line it draws: the title, the labels whose prefixes go before it, and its marks. */
type OwnTask = Pick<TaskItem, "text" | "title" | "labels" | "status" | "description" | "colors">;

/** The task's text and title as the screen draws them: its labels' prefixes before them. */
function withPrefixes(item: Pick<TaskItem, "text" | "title" | "labels">): { readonly text: string; readonly title: string } {
	return { text: prefixedTitle(item.labels, item.text), title: prefixedTitle(item.labels, item.title) };
}

/** The marks a card draws of the task it shows: the dot of a task in progress, the description mark. */
function marksOf(item: Pick<TaskItem, "status" | "description">): Pick<TaskCard, "inProgress" | "hasDescription"> {
	return { inProgress: item.status === "inProgress", hasDescription: item.description !== null };
}

/** A card of one line: the task's own title. */
export function ownCard(item: OwnTask): TaskCard {
	return { ...withPrefixes(item), over: null, step: null, ...marksOf(item), colors: item.colors };
}

/**
 * The card of a task: a folded task's next step under its own title, small, with the step's marks and `colors`, the
 * task's and the step's together; any other task's own title (Max, issue #71: a folded card is the step he looks at).
 */
function cardOf(item: OwnTask, step: TaskItem | null, colors: TaskCard["colors"], worn: readonly LabelLevel[], over: string | null, chainNotes: boolean): TaskCard {
	return step ? { ...withPrefixes({ ...step, labels: worn }), over, step, ...marksOf(step), hasDescription: step.description !== null || chainNotes, colors } : ownCard(item);
}

/** Whether the folded task or a task between it and its step has a description (Max, issue #100: the card's mark says the chain has notes). */
function chainHasNotes(at: TaskEntry, step: TaskEntry): boolean {
	const chain: TaskEntry[] = [];
	for (let parent = parentOf(at, step); parent && parent !== at; parent = parentOf(at, parent)) chain.push(parent);
	return [at, ...chain].some((entry) => descriptionLines(entry).length > 0);
}

/**
 * A folded card's small line: the task the step really lies in, its parent, plain; a step deeper than the folded task's
 * own subtasks has the folded task before it, «Task › Parent» (Max, issue #89: the step alone, under the folded task's
 * title, read as nonsense).
 */
function overOf(own: string, steps: TaskEntry, step: TaskEntry): string {
	const parent = parentOf(steps, step);
	return parent === null || parent === steps ? own : `${own} › ${plainText(parent.task.text)}`;
}

/** The task right above `step` in the tree under `at`; null when it isn't there. */
function parentOf(at: TaskEntry, step: TaskEntry): TaskEntry | null {
	for (const sub of at.subtasks) {
		if (sub === step || sub.id === step.id) return at;
		const inner = parentOf(sub, step);
		if (inner) return inner;
	}
	return null;
}

/** The timeline's block of a task: a folded task's next step, else its own title. */
function blockOf(item: Pick<TaskItem, "text" | "title" | "labels">, step: TaskItem | null, worn: readonly LabelLevel[]): TaskBlock {
	return { ...withPrefixes(step ? { ...step, labels: worn } : item), step };
}

/** Where a step typed in First step's field will stand (issue #101): the small line over the field. */
function firstIn(title: string): string {
	return `first in „${title}“`;
}

/** The card First step's field is drawn as: a folded card whose small line says where the step will stand, its step line the field. */
function fieldCard(over: string, own: Pick<TaskItem, "status" | "description">, colors: TaskItem["colors"]): TaskCard {
	return { text: "", title: "", over, step: null, ...marksOf(own), colors };
}

/** The step a folded task shows, by its id, and the task it is drawn on. */
interface DrawnStep {
	readonly id: string;
	readonly on: TaskEntry;
}

/** The task as the UI sees it on `today`; `parent`, the task a subtask sits under; `boundary`, where the day begins; `drawn`, the step of a folded task above it; `whole`, the top-most task it belongs to, itself when it is one. */
export function toItem(entry: TaskEntry, today: LocalDate, levels: ItemLevels = NO_LEVELS, parent: TaskEntry | null = null, boundary: DayBoundary = DayBoundary.MIDNIGHT, drawn: DrawnStep | null = null, whole: TaskEntry = parent ?? entry): TaskItem {
	const labels = levels.labelsOf(entry.task.labels);
	const open = isOpen(entry.task.status);
	const collapsed = entry.task.collapsed && hasOpenSubtask(entry);
	const shown = collapsed && open ? nextStep(entry) : null;
	const drawnBelow = shown ? { id: shown.id, on: entry } : drawn;
	const allSubtasks = entry.subtasks.map((sub) => toItem(sub, today, levels, entry, boundary, drawnBelow, whole));
	const description = descriptionMarkdown(entry);
	const step = shown && itemWithId(allSubtasks, shown.id);
	const colors = markColors(labels);
	const own = { text: entry.task.text, title: plainText(entry.task.text), labels, status: entry.task.status, description, colors };
	/** A folded card wears its task's labels and its step's, their prefixes before the step it shows (Max, issue #89). */
	const worn = step ? levels.labelsOf([...labels, ...step.labels].map((label) => label.name)) : labels;
	const cardColors = step ? markColors(worn) : colors;
	const projects = levels.projectsOf(entry.projects);
	return {
		id: entry.id,
		key: keyOf(entry),
		text: entry.task.text,
		title: own.title,
		shownTitle: withPrefixes(own).title,
		status: entry.task.status,
		dueDate: entry.task.dueDate,
		slot: entry.task.slot,
		durationMin: entry.task.slot && entry.task.slot.end !== null ? entry.task.slot.end - entry.task.slot.start : null,
		reminder: entry.task.reminder,
		repeat: entry.task.repeat?.rule ?? null,
		open,
		closedOn: open ? null : entry.task.closedOn,
		repeatable: repeatable(entry),
		decideLater: entry.task.decideLater,
		whole: { repeat: whole.task.repeat?.rule ?? null, repeatDay: repeatDay(dayOf(whole.task, boundary), today), repeatable: repeatable(whole) },
		labels,
		colors,
		group: entry.group,
		project: projects[0] ?? null,
		projects,
		list: entry.section,
		isSubtask: entry.path.length > 0,
		day: dayOfTask(entry.section, entry.task, today, boundary),
		repeatDay: repeatDay(dayOf(entry.task, boundary), today),
		can: {
			postpone: canPostpone(entry.section, entry.task.status),
			removeDue: canRemoveDue(entry.task.dueDate, today),
			remind: canRemind(entry.task.slot),
			stop: entry.task.repeat !== null && repeatable(entry),
			addDescription: description === null,
			fold: hasOpenSubtask(entry),
			resize: entry.task.slot !== null,
			setProject: entry.path.length === 0,
			firstStep: open,
			move: entry.path.length === 0 && entry.section !== "done",
			toList: entry.path.length === 0 && entry.section !== "done" && entry.task.slot === null,
			annotate: open,
			decideLater: canDecideLater(whole),
		},
		card: cardOf(own, step, cardColors, worn, shown && overOf(own.title, entry, shown), shown !== null && chainHasNotes(entry, shown)),
		block: blockOf(own, step, worn),
		firstStepCard: fieldCard(firstIn(withPrefixes(own).title), own, colors),
		stepSubtaskCard: step && fieldCard(firstIn(step.shownTitle), own, colors),
		drawnOn: drawn?.id === entry.id ? { key: keyOf(drawn.on), slot: drawn.on.task.slot, title: plainText(drawn.on.task.text) } : null,
		subtasks: allSubtasks.filter((sub) => sub.open),
		allSubtasks,
		progress: progressOf(entry),
		collapsed,
		description,
		parentText: parent?.task.text ?? null,
		parentKey: parent ? keyOf(parent) : null,
	};
}
