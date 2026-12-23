import type { DropLanding, LandingColumn, ScreenView, TaskItem } from "./contracts";
import type { LocalDate } from "../domain/Task";
import { drawnGroup } from "../domain/decideLater";
import type { TimelineSpans } from "./TimelineSpans";

/** Where the task `id` stands on `screen`, the screen of `day`: a block of its timeline, a card of a column, a subtask, or away. */
export function landingOf(screen: ScreenView, id: string, day: LocalDate, timeline: TimelineSpans): DropLanding {
	const span = (item: TaskItem) => timeline.shown({ slot: item.slot!, open: item.open }, day);
	const block = screen.day.slotted.find((item) => item.id === id);
	if (block) {
		const shown = span(block);
		return { kind: "timeline", id, item: block, span: shown, ridesNow: timeline.ridesNow({ slot: block.slot!, open: block.open }, day), slotted: screen.day.slotted.map((item) => ({ id: item.id, span: span(item) })) };
	}
	const columns: readonly [LandingColumn, readonly TaskItem[]][] = [["day", screen.day.list], ["soon", screen.soon], ["soonFar", screen.soonFar ?? []], ["soonNear", screen.soonNear ?? []], ["inbox", screen.inbox], ["backlog", screen.backlog], ["done", screen.done]];
	for (const [column, items] of columns) {
		const card = items.find((item) => item.id === id);
		if (card) return { kind: "list", id, item: card, column, group: drawnGroup(card), index: items.filter((item) => drawnGroup(item) === drawnGroup(card)).indexOf(card) };
		for (const top of items) {
			const under = subtaskOf(top, id);
			if (under) return under;
		}
	}
	return { kind: "away", id, item: null };
}

/** The task `id` among the open subtasks of `parent`, at any depth. */
function subtaskOf(parent: TaskItem, id: string): DropLanding | null {
	const index = parent.subtasks.findIndex((sub) => sub.id === id);
	if (index >= 0) return { kind: "subtask", id, item: parent.subtasks[index], parent: parent.id, index };
	for (const sub of parent.subtasks) {
		const deeper = subtaskOf(sub, id);
		if (deeper) return deeper;
	}
	return null;
}
