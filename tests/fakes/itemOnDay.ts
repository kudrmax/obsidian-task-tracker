import type { TaskItem } from "../../core/application/contracts";
import { markColors } from "../../core/application/marks";
import { keyId } from "../../core/application/taskKeys";
import { DayBoundary } from "../../core/domain/DayBoundary";
import { canPostpone, canRemoveDue, dayOfTask } from "../../core/domain/Days";
import { canRemind, type LocalDate } from "../../core/domain/Task";
import { plainText } from "../../core/domain/TaskText";
import { ownCard } from "../../core/application/taskItems";

/** A task item as the service reads it on `today`: its title, its duration, its day and what may be done to it follow from its fields, unless given; no labels (the colours from the labels given), not collapsed, of no project and under no task's key unless given; its id its key's; all its subtasks the open ones unless given. */
export function onDay(item: Omit<TaskItem, "day" | "repeatDay" | "can" | "title" | "shownTitle" | "labels" | "colors" | "collapsed" | "allSubtasks" | "durationMin" | "parentKey" | "project" | "projects" | "id" | "card" | "block" | "drawnOn" | "firstStepCard" | "stepSubtaskCard" | "closedOn" | "decideLater" | "whole"> & Partial<Pick<TaskItem, "day" | "repeatDay" | "can" | "title" | "shownTitle" | "labels" | "colors" | "collapsed" | "allSubtasks" | "durationMin" | "parentKey" | "project" | "projects" | "id" | "card" | "block" | "drawnOn" | "firstStepCard" | "stepSubtaskCard" | "closedOn" | "decideLater" | "whole">>, today: LocalDate): TaskItem {
	const title = item.title ?? plainText(item.text);
	const colors = item.colors ?? markColors(item.labels ?? []);
	return {
		id: keyId(item.key),
		drawnOn: null,
		card: { ...ownCard({ text: item.text, title, labels: [], status: item.status, description: item.description, colors }) },
		block: { text: item.text, title, step: null },
		firstStepCard: { text: "", title: "", over: `first in „${title}“`, step: null, inProgress: item.status === "inProgress", hasDescription: item.description !== null, colors },
		stepSubtaskCard: null,
		labels: [],
		colors,
		collapsed: false,
		closedOn: null,
		decideLater: null,
		whole: { repeat: item.repeat, repeatDay: item.repeatDay ?? item.dueDate ?? item.slot?.date ?? today, repeatable: item.repeatable },
		parentKey: null,
		project: null,
		projects: [],
		allSubtasks: item.subtasks,
		title: plainText(item.text),
		shownTitle: title,
		durationMin: item.slot && item.slot.end !== null ? item.slot.end - item.slot.start : null,
		day: dayOfTask(item.list, item, today, DayBoundary.MIDNIGHT),
		repeatDay: item.dueDate ?? item.slot?.date ?? today,
		can: { postpone: canPostpone(item.list, item.status), removeDue: canRemoveDue(item.dueDate, today), remind: canRemind(item.slot), stop: item.repeat !== null && item.repeatable, addDescription: item.description === null, fold: item.subtasks.length > 0, resize: item.slot !== null, setProject: !item.isSubtask, firstStep: item.open, move: !item.isSubtask && item.list !== "done", toList: !item.isSubtask && item.list !== "done" && item.slot === null, annotate: item.open, decideLater: item.open && item.repeat === null },
		...item,
	};
}
