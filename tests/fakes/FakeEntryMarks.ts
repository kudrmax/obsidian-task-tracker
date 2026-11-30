import type { LabelLevel, TaskService } from "../../core/application/contracts";
import { draftMarksOf } from "../../core/application/marks";

/** What the task service answers about a typed title and its labels, over `labels` as the settings hold them. */
export function entryMarks(labels: readonly LabelLevel[] = []): Pick<TaskService, "isBlank" | "draftMarks"> {
	return {
		isBlank: (text) => text.trim() === "",
		draftMarks: (chosen) => draftMarksOf(chosen, labels),
	};
}
