import type { LabelLevel } from "../domain/Label";
import { type PriorityColor, usableColor } from "../domain/Color";
import type { DraftMarks } from "./contracts";

/** The most colours a card of several labels is painted in: its first labels' in the settings' order. */
export const MOST_CARD_COLORS = 4;

/**
 * The colours a task is drawn in: its labels', at most `MOST_CARD_COLORS`; the first tints it. Only colours that can be
 * drawn (`usableColor`): a clear label, or a colour saved broken, paints nothing.
 */
export function markColors(labels: readonly LabelLevel[]): readonly PriorityColor[] {
	return labels.flatMap((label): readonly PriorityColor[] => (usableColor(label.color) ? [label.color] : [])).slice(0, MOST_CARD_COLORS);
}

/** What the bar shows for a task typed with the labels `names`, over the usable `labels` in the settings' order. */
export function draftMarksOf(names: readonly string[], labels: readonly LabelLevel[]): DraftMarks {
	const chosen = labels.filter((l) => names.includes(l.name));
	const colors = markColors(chosen);
	return {
		labels: chosen,
		tint: colors[0] ?? null,
		colors,
		tiles: { labels: labels.map((mark) => ({ mark, on: chosen.includes(mark) })) },
	};
}
