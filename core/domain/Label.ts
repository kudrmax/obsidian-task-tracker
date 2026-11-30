import { PRIORITY_COLORS, type PriorityColor } from "./Priority";

/** A label's colour that paints nothing: a card carrying it looks as it would without it. Priorities never take it. */
export const CLEAR_COLOR = "clear";
/** A label's colour: a level's, or none (`CLEAR_COLOR`). */
export type LabelColor = PriorityColor | typeof CLEAR_COLOR;

/** The colours the settings offer a label, in order: the presets, then no colour. */
export const LABEL_SWATCHES: readonly LabelColor[] = [...PRIORITY_COLORS, CLEAR_COLOR];

/** A label: a task tagged `#<tag>/<name>` gets the tint of `color` (none for `CLEAR_COLOR`); a task may carry several. */
export interface LabelLevel {
	/** As the tag writes it: `Важное_и_срочное`. */
	readonly name: string;
	readonly color: LabelColor;
	/** What the screen shows before the title of a task with this label, as typed in the settings; empty: nothing. */
	readonly titlePrefix: string;
}

/** A label's name as the screen shows it: the tag's underscores read as spaces. */
export function labelTitle(name: string): string {
	return name.replace(/_/g, " ");
}

/** A name as typed in the settings, the spaces made underscores, so it is one word of a tag. */
export function labelNameOf(title: string): string {
	return title.trim().replace(/\s+/g, "_");
}

/** A name tags a task only when it is one word without `#`. */
export function usableLabelName(name: string): boolean {
	return /^[^\s#]+$/.test(name);
}

/** The labels that mark tasks: a usable name, the first of two with the same one. */
export function usableLabels(labels: readonly LabelLevel[]): readonly LabelLevel[] {
	return labels.filter((label, i) => usableLabelName(label.name) && labels.findIndex((l) => l.name === label.name) === i);
}

export function sameLabels(a: readonly LabelLevel[], b: readonly LabelLevel[]): boolean {
	return a.length === b.length && a.every((label, i) => label.name === b[i].name && label.color === b[i].color && label.titlePrefix === b[i].titlePrefix);
}

const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3|\p{Emoji_Modifier}|[\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}])+$/u;
const HAS_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

function emojiOnly(text: string): boolean {
	return EMOJI_ONLY.test(text) && HAS_EMOJI.test(text);
}

/**
 * What goes before a title under these labels: their prefixes trimmed, in the labels' order, an empty one left out; two
 * emoji-only prefixes side by side with no space, any other two with one; one space after the last. Empty for none.
 */
export function labelsPrefix(labels: readonly LabelLevel[]): string {
	const prefixes = labels.map((label) => label.titlePrefix.trim()).filter((prefix) => prefix !== "");
	if (prefixes.length === 0) return "";
	const joined = prefixes.reduce((line, prefix, i) => line + (emojiOnly(prefixes[i - 1]) && emojiOnly(prefix) ? "" : " ") + prefix);
	return `${joined} `;
}

/** A title as the screen shows it under its labels: `labelsPrefix`, then the title. */
export function prefixedTitle(labels: readonly LabelLevel[], title: string): string {
	return labelsPrefix(labels) + title;
}

/** A tag folder marks labels when it is one word without `#`. */
export function usableLabelTag(tag: string): boolean {
	return /^[^\s#/]+$/.test(tag);
}

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The labels a text is tagged with, in the order it has them: each `#<tag>/<name>` whose name is one of `names`, and the
 * text without those tags. A tag of another name stays part of the text.
 */
export function labelsOfText(text: string, tag: string, names: readonly string[]): { labels: readonly string[]; text: string } {
	if (!usableLabelTag(tag) || names.length === 0) return { labels: [], text };
	const labels: string[] = [];
	const rest = text.replace(new RegExp(`(^|\\s)#${escapeRegExp(tag)}/(\\S+)(?=\\s|$)`, "g"), (whole, space: string, name: string) => {
		if (!names.includes(name)) return whole;
		if (!labels.includes(name)) labels.push(name);
		return space;
	});
	return labels.length === 0 ? { labels, text } : { labels, text: rest.replace(/\s{2,}/g, " ").trim() };
}

/** `text` with each tag `#<tag>/<from>` written `#<tag>/<to>`: a label renamed keeps its tasks. */
export function renamedLabelTags(text: string, tag: string, from: string, to: string): string {
	if (!usableLabelTag(tag)) return text;
	return text.replace(new RegExp(`(^|\\s)#${escapeRegExp(tag)}/${escapeRegExp(from)}(?=\\s|$)`, "g"), (_, space: string) => `${space}#${tag}/${to}`);
}

export function labelTags(tag: string, labels: readonly string[]): string {
	return labels.map((name) => ` #${tag}/${name}`).join("");
}

/** `labels` with `name` taken off when they have it, else put at the end. */
export function toggledLabel(labels: readonly string[], name: string): readonly string[] {
	return labels.includes(name) ? labels.filter((l) => l !== name) : [...labels, name];
}
