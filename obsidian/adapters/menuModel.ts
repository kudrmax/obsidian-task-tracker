import { type BulkActionId, editRepeat, type GroupedList, labelTitle, type LocalDate, type MenuProject, onTheDay, pickedWords, REPEAT_WORDS, type RepeatChange, type RepeatDraft, repeatDraft, type RepeatRule, type TaskItem, type TaskMenuActionId, type TaskMenuModel as CoreMenuModel } from "../../core/application/contracts";
import type { ListPlaceId, ProjectPage, RepeatPage, TaskMenuModel } from "../ui/engine/port";

/** The Repeat page over the core's draft, worded as the core words it. */
function repeatPageOf(draft: RepeatDraft): RepeatPage {
	return { draft, monthDay: draft.detail === "monthDay" ? onTheDay(draft.rule) : "", words: REPEAT_WORDS };
}

/** The Repeat page as it opens: `rule`, a new one drawn from `day` (the core's `repeatDraft`). */
export function repeatPageFor(day: LocalDate, rule: RepeatRule | null): RepeatPage {
	return repeatPageOf(repeatDraft(day, rule));
}

/** The page after a tap (the core's `editRepeat`); null when the tap changes nothing. */
export function repeatPageEdited(page: RepeatPage, change: RepeatChange): RepeatPage | null {
	const next = editRepeat(page.draft, change);
	return next && repeatPageOf(next);
}

/** A Project page in the engine's words, from the core's `MenuProject` as it is. */
export function projectPageOf(page: MenuProject): ProjectPage {
	return { options: page.options.map((option) => ({ name: option.project.name, depth: option.depth, on: option.checked, disabled: option.disabled })), none: page.none, noneLabel: page.noneLabel, newLabel: page.newLabel };
}

/** The words of Pick a date's list tiles: the lists' own names as the core's settings give them. */
export type ListNames = (list: GroupedList) => string;

/** What one task's menu and the picked tasks' share, from the core's model as it is: the layout, the tiles and the pages. */
function sharedOf(model: CoreMenuModel<TaskMenuActionId> | CoreMenuModel<BulkActionId>, names: ListNames, today: LocalDate, first: LocalDate) {
	return {
		kind: "task" as const,
		layout: model.layout,
		labels: model.labels.tiles.map(labelTileOf),
		date: { today, picked: model.dueDate, first, removable: model.removeDue },
		places: model.places.flatMap((choice) => (choice.kind === "date" ? [] : [{ id: choice.kind as ListPlaceId, title: names(choice.kind), on: choice.on }])),
		decideLater: model.decideLater && { automatic: model.decideLater.automatic, first: model.decideLater.firstDay },
		sections: sectionPageOf(model),
		repeat: repeatPageFor(model.repeatOf.repeatDay, model.repeatOf.repeat),
		project: projectPageOf(model.project),
	};
}

/**
 * A task's menu in the engine's words, from the core's `TaskMenuModel` as it is: the layout the table of task actions
 * gives, the tiles and pages with what is on, the title the status tiles write. `subtasks`: a calendar task's open ones.
 */
export function menuModelOf(item: TaskItem, model: CoreMenuModel<TaskMenuActionId>, subtasks: readonly string[], names: ListNames, today: LocalDate, first: LocalDate): TaskMenuModel {
	return {
		...sharedOf(model, names, today, first),
		title: item.shownTitle,
		statusTitle: model.statusTasks[0]?.shownTitle ?? item.shownTitle,
		shown: model.statusTasks[0]?.id ?? item.id,
		subtaskOnStep: model.subtaskOnStep,
		reminders: model.reminders.map((row) => ({ kind: row.kind, checked: row.checked })),
		peek: model.peek?.description ?? null,
		peekTask: model.peek?.id ?? null,
		parents: model.parents,
		parentNotes: model.parentNotes,
		subtasks,
	};
}

/** The Section page over the core's sections (null: the menu offers none), No section's row named as the core names it. */
function sectionPageOf(model: CoreMenuModel<TaskMenuActionId> | CoreMenuModel<BulkActionId>): TaskMenuModel["sections"] {
	const sections = model.sections;
	return sections && { options: sections.options.map((option) => ({ name: option.name, label: option.name ?? sections.choice.ungrouped, checked: option.checked })), create: sections.create };
}

/** A label's tile: its tag's name, what a tap writes, and its title as the screen shows labels. */
const labelTileOf = (tile: CoreMenuModel<TaskMenuActionId>["labels"]["tiles"][number]): TaskMenuModel["labels"][number] => ({ name: tile.label.name, title: labelTitle(tile.label.name), color: tile.label.color, on: tile.on });

/**
 * The menu of `count` tasks picked at once (F140–F144) in the engine's words, from the core's bulk menu as it is: its title
 * and Delete as the core words them (`pickedWords`), the groups the table of task actions gives the bulk menu, the tiles and
 * pages with what is on for them all.
 */
export function bulkMenuModelOf(count: number, model: CoreMenuModel<BulkActionId>, names: ListNames, today: LocalDate, first: LocalDate): TaskMenuModel {
	const words = pickedWords(count);
	return {
		...sharedOf(model, names, today, first),
		title: words.title,
		statusTitle: words.title,
		shown: null,
		subtaskOnStep: false,
		reminders: [],
		peek: null,
		peekTask: null,
		parents: [],
		parentNotes: [],
		subtasks: [],
		deleteLabel: words.deleteLabel,
	};
}
