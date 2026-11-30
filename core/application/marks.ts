import type { LabelLevel } from "../domain/Label";
import { markChoices, type Marks } from "../domain/Marks";
import { type PriorityColor, type PriorityLevel, usableColor } from "../domain/Priority";
import type { DraftMarks } from "./contracts";

/** The most colours a card of several labels is painted in: its first labels' in the settings' order. */
export const MOST_CARD_COLORS = 4;

/**
 * The colours a task is drawn in: its priority's alone, else its labels', at most `MOST_CARD_COLORS`; the first tints it.
 * Only colours that can be drawn (`usableColor`): a clear label, or a colour saved broken, paints nothing.
 */
export function markColors(priority: PriorityLevel | null, labels: readonly LabelLevel[]): readonly PriorityColor[] {
	const drawn = (color: string): readonly PriorityColor[] => (usableColor(color) ? [color] : []);
	if (priority) return drawn(priority.color);
	return labels.flatMap((label) => drawn(label.color)).slice(0, MOST_CARD_COLORS);
}

/** What the bar shows for a task typed with `marks`, over the usable `levels` and `labels` in the settings' order. */
export function draftMarksOf(marks: Marks, levels: readonly PriorityLevel[], labels: readonly LabelLevel[]): DraftMarks {
	const choices = markChoices(marks);
	const priority = levels.find((l) => l.prefix === marks.priority) ?? null;
	const chosen = labels.filter((l) => marks.labels.includes(l.name));
	const colors = markColors(priority, chosen);
	return {
		priority,
		labels: chosen,
		can: { setPriority: choices.priority, setLabels: choices.labels },
		tint: colors[0] ?? null,
		colors,
		tiles: {
			levels: levels.map((mark) => ({ mark, on: mark.prefix === priority?.prefix, enabled: choices.priority })),
			labels: labels.map((mark) => ({ mark, on: chosen.includes(mark), enabled: choices.labels })),
		},
	};
}
