import { PROJECT_MARKER } from "../domain/Project";
import type { TaskCalendarSettings } from "../settings";

/**
 * Structure a typed text would make in the tasks file: a project, a label of the label folder, a date, a time, a repeat,
 * the fold mark, the Decide later mark, a status, or (in a description) a checkbox line, which is a subtask.
 */
export type TypedStructure = "project" | "label" | "date" | "time" | "repeat" | "fold" | "decideLater" | "status" | "checkbox";

/** A text as typed for a title (a task's or a step's) or for a description's lines. */
export type TypedAs = "title" | "description";

/** Emoji compared without their variation selector: `🗂` is `🗂️`. */
const bare = (text: string) => text.replace(/️/gu, "");

/** A checkbox at a title's start: the status the line would take. */
const STATUS_RE = /^\s*\[.\]\s/u;
/** A line of a description that is a checkbox, with or without its bullet: a subtask. */
const CHECKBOX_RE = /^\s*(?:[-*+]\s+)?\[.\](?:\s|$)/u;

/**
 * Typed text never becomes structure (Jarvis spec, Decision 32): what a title's text would make of itself in the file, by
 * the settings' own markers, anywhere in it (a marker that reads as text now becomes a field once the line gains one after
 * it), or a checkbox line in a description; null for plain text, links, wikilinks, URLs and ordinary #tags.
 */
export function typedStructure(text: string, settings: TaskCalendarSettings, as: TypedAs): TypedStructure | null {
	if (as === "description") return text.split(/\r\n|[\r\n\p{Zl}\p{Zp}]/u).some((line) => CHECKBOX_RE.test(line)) ? "checkbox" : null;
	if (STATUS_RE.test(text)) return "status";
	const words = bare(text);
	const has = (marker: string) => marker.trim() !== "" && words.includes(bare(marker.trim()));
	if (has(PROJECT_MARKER)) return "project";
	if (settings.labelTag.trim() !== "" && words.toLowerCase().includes(`#${settings.labelTag.trim().toLowerCase()}/`)) return "label";
	if (has(settings.dueDateMarker)) return "date";
	if ([settings.slotMarker, settings.alarmSlotMarker, settings.liveSlotMarker, settings.silentSlotMarker].some(has)) return "time";
	if (has(settings.repeatMarker)) return "repeat";
	if (has(settings.collapsedMarker)) return "fold";
	if (has(settings.decideLaterMarker)) return "decideLater";
	return null;
}

/**
 * A title as a model wrote it, its words alone: the markers and labels that would write the task's fields taken out
 * (`typedStructure`), so an answer never changes a date, a time, a project or a label. Text without them is left as it is.
 */
export function withoutStructure(text: string, settings: TaskCalendarSettings): string {
	if (typedStructure(text, settings, "title") === null) return text;
	const markers = [PROJECT_MARKER, settings.dueDateMarker, settings.slotMarker, settings.alarmSlotMarker, settings.liveSlotMarker, settings.silentSlotMarker, settings.repeatMarker, settings.collapsedMarker, settings.decideLaterMarker];
	const marks = markers.map((marker) => bare(marker.trim())).filter((marker) => marker !== "");
	const tag = settings.labelTag.trim();
	const labels = tag === "" ? [] : [`#${escaped(tag)}/\\S*`];
	const words = bare(text).replace(new RegExp([...marks.map(escaped), ...labels].join("|"), "giu"), " ");
	const plain = words.replace(/\s+/gu, " ").replace(/^(?:\s*\[.\]\s)+/u, "").trim();
	return plain === text ? plain : withoutStructure(plain, settings);
}

const escaped = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
