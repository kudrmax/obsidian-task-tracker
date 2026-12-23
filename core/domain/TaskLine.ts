import { Repeat } from "./Repeat";
import { isValidLocalDate, MINUTES_PER_DAY, minutesToHHMM, parseHHMM } from "./LocalDate";
import { labelsOfText, labelTags } from "./Label";
import { PROJECT_MARK, projectFields, projectsOfText } from "./Project";

import { DEFAULT_REMINDER, isOpen, STATUS_CHARS, type ReminderKind, type Slot, type Task, type TaskStatus } from "./Task";

/** Any day: a rule without its `from` is read at it first, then anchored at the line's own. */
const ANY_DAY = "2000-01-01";

export interface Markers {
	readonly dueDate: string;
	/** Precedes a slot that rings as a notification; also the marker written when a kind has none of its own. */
	readonly slot: string;
	readonly alarmSlot?: string;
	readonly liveSlot?: string;
	readonly silentSlot?: string;
	readonly repeat?: string;
	/** Stands alone among the fields of a task whose subtasks are folded away. */
	readonly collapsed?: string;
	/** Precedes the last interval, in days, of a task put off with Decide later. */
	readonly decideLater?: string;
	/** The tag folder of the labels: `label` for `#label/<name>`. */
	readonly labelTag?: string;
	/** Names of the labels: a tag `#<labelTag>/<name>` anywhere in the text is that label. */
	readonly labels?: readonly string[];
}

export interface ParsedTaskLine {
	readonly indent: string;
	readonly bullet: string;
	readonly task: Task;
}

/** The closing day's marks, as Obsidian Tasks writes them: done, and given up. */
export const CLOSED_MARKS: Readonly<Record<"done" | "cancelled", string>> = { done: "✅", cancelled: "❌" };
const CLOSED_RE = new RegExp(`(?:^|\\s+)(?:${CLOSED_MARKS.done}|${CLOSED_MARKS.cancelled})\\s+(\\d{4}-\\d{2}-\\d{2})$`, "u");

const LINE_RE = /^([ \t]*)([-*+])[ \t]+\[(.)\][ \t]+(.*)$/;
const DATE = "(\\d{4}-\\d{2}-\\d{2})";
const TIME = "(\\d{2}:\\d{2})";
/** Fifteen digits at most: every such number is a safe integer. */
const POSITIVE_WHOLE = "[1-9]\\d{0,14}";

export function statusOf(char: string): TaskStatus {
	for (const status of Object.keys(STATUS_CHARS) as TaskStatus[]) {
		if (STATUS_CHARS[status] === char) return status;
	}
	return "todo";
}

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function slotMarkers(markers: Markers): ReadonlyMap<string, ReminderKind> {
	const kinds = new Map<string, ReminderKind>();
	for (const [marker, kind] of [[markers.slot, "notification"], [markers.alarmSlot, "alarm"], [markers.liveSlot, "live"], [markers.silentSlot, "none"]] as const) {
		if (marker && !kinds.has(marker)) kinds.set(marker, kind);
	}
	return kinds;
}

function markerOf(kind: ReminderKind, markers: Markers): string {
	const own = { notification: markers.slot, alarm: markers.alarmSlot, live: markers.liveSlot, none: markers.silentSlot }[kind];
	return own || markers.slot;
}

/** The fields at the end of a line's body, and the text before them. */
type SlicedFields = Pick<Task, "text" | "dueDate" | "slot" | "reminder" | "repeat" | "collapsed" | "decideLater" | "closedOn">;

class FieldSlicer {
	private readonly slotRe: RegExp;
	private readonly dueRe: RegExp;
	private readonly repeatRe: RegExp | null;
	private readonly collapsedRe: RegExp | null;
	private readonly decideLaterRe: RegExp | null;
	private readonly kinds: ReadonlyMap<string, ReminderKind>;

	constructor(markers: Markers) {
		this.kinds = slotMarkers(markers);
		const alternatives = [...this.kinds.keys()].map(escapeRegExp).join("|");
		this.slotRe = new RegExp(`(?:^|\\s+)(${alternatives})\\s+${DATE}\\s+${TIME}(?:-${TIME})?$`);
		this.dueRe = new RegExp(`(?:^|\\s+)${escapeRegExp(markers.dueDate)}\\s+${DATE}$`);
		this.repeatRe = markers.repeat ? new RegExp(`(?:^|\\s+)${escapeRegExp(markers.repeat)}\\s+(.+?)$`) : null;
		this.collapsedRe = markers.collapsed ? new RegExp(`(?:^|\\s+)${escapeRegExp(markers.collapsed)}$`) : null;
		this.decideLaterRe = markers.decideLater ? new RegExp(`(?:^|\\s+)${escapeRegExp(markers.decideLater)}\\s+(${POSITIVE_WHOLE})$`) : null;
	}

	/**
	 * The fields at the end of a line's body. A rule of every few units written without `from` counts from the line's own
	 * day, its due date or its slot's, whichever stands on it; a line with neither keeps it as text. Decide later's marker
	 * written more than once is one field, the last, so a write that takes it off leaves none behind.
	 */
	slice(body: string): SlicedFields {
		const { unanchored, ...read } = this.fields(body, true);
		if (!unanchored || read.repeat === null) return read;
		const day = read.dueDate ?? read.slot?.date ?? null;
		return day === null ? this.fields(body, false) : { ...read, repeat: read.repeat.anchoredAt(day) };
	}

	/** The fields; `lenient`, a rule without its `from` is read anchored anywhere, and said to be (`unanchored`). */
	private fields(body: string, lenient: boolean): SlicedFields & { readonly unanchored: boolean } {
		let unanchored = false;
		let text = body;
		let dueDate: string | null = null;
		let slot: Slot | null = null;
		let reminder: ReminderKind = DEFAULT_REMINDER;
		let repeat: Repeat | null = null;
		let collapsed = false;
		let decideLater: number | null = null;
		let closedOn: string | null = null;
		for (;;) {
			const closedMatch: RegExpExecArray | null = closedOn === null ? CLOSED_RE.exec(text) : null;
			if (closedMatch) {
				if (!isValidLocalDate(closedMatch[1])) break;
				closedOn = closedMatch[1];
				text = text.slice(0, closedMatch.index);
				continue;
			}
			const slotMatch: RegExpExecArray | null = slot === null ? this.slotRe.exec(text) : null;
			if (slotMatch) {
				const parsed = this.slotOf(slotMatch);
				if (!parsed) break;
				slot = parsed;
				reminder = this.kinds.get(slotMatch[1]) ?? "notification";
				text = text.slice(0, slotMatch.index);
				continue;
			}
			const dueMatch: RegExpExecArray | null = dueDate === null ? this.dueRe.exec(text) : null;
			if (dueMatch) {
				if (!isValidLocalDate(dueMatch[1])) break;
				dueDate = dueMatch[1];
				text = text.slice(0, dueMatch.index);
				continue;
			}
			const collapsedMatch: RegExpExecArray | null = collapsed ? null : (this.collapsedRe?.exec(text) ?? null);
			if (collapsedMatch) {
				collapsed = true;
				text = text.slice(0, collapsedMatch.index);
				continue;
			}
			const decideLaterMatch: RegExpExecArray | null = this.decideLaterRe?.exec(text) ?? null;
			if (decideLaterMatch) {
				decideLater ??= Number(decideLaterMatch[1]);
				text = text.slice(0, decideLaterMatch.index);
				continue;
			}
			const repeatMatch: RegExpExecArray | null = repeat === null ? (this.repeatRe?.exec(text) ?? null) : null;
			if (repeatMatch) {
				const strict: Repeat | null = Repeat.parse(repeatMatch[1]);
				const parsed: Repeat | null = strict ?? (lenient ? Repeat.parse(repeatMatch[1], ANY_DAY) : null);
				if (!parsed) break;
				unanchored = strict === null;
				repeat = parsed;
				text = text.slice(0, repeatMatch.index);
				continue;
			}
			break;
		}
		return { text: text.trim(), dueDate, slot, reminder, repeat, collapsed, decideLater, closedOn, unanchored };
	}

	private slotOf(m: RegExpExecArray): Slot | null {
		const date = m[2];
		const start = parseHHMM(m[3]);
		if (!isValidLocalDate(date) || start === null || start >= MINUTES_PER_DAY) return null;
		if (m[4] === undefined) return { date, start, end: null };
		const end = parseHHMM(m[4]);
		if (end === null || start === end) return null;
		return { date, start, end: end < start ? end + MINUTES_PER_DAY : end };
	}
}

const slicers = new Map<string, FieldSlicer>();

/** The slicer for these markers, compiled once per pair of markers. */
export function fieldSlicerFor(markers: Markers): FieldSlicer {
	const key = [markers.slot, markers.alarmSlot ?? "", markers.liveSlot ?? "", markers.silentSlot ?? "", markers.dueDate, markers.repeat ?? "", markers.collapsed ?? "", markers.decideLater ?? ""].join("\u0000");
	let slicer = slicers.get(key);
	if (!slicer) {
		slicer = new FieldSlicer(markers);
		slicers.set(key, slicer);
	}
	return slicer;
}

/** Lines read under one set of markers: a document rebuilt after each change reads mostly the same lines again. */
const readLines = new WeakMap<Markers, Map<string, ParsedTaskLine | null>>();
/** Lines kept per set of markers before the store starts afresh. */
const KEPT_LINES = 20_000;

/** The task a line holds under `markers`, or null; the answer is shared, never to be changed. */
/** A line with a checkbox: a task line under any markers. */
export function isTaskLine(line: string): boolean {
	return LINE_RE.test(line);
}

export function parseTaskLine(line: string, markers: Markers): ParsedTaskLine | null {
	let kept = readLines.get(markers);
	if (!kept) readLines.set(markers, (kept = new Map()));
	const known = kept.get(line);
	if (known !== undefined) return known;
	if (kept.size >= KEPT_LINES) kept.clear();
	const parsed = readTaskLine(line, markers);
	kept.set(line, parsed);
	return parsed;
}

function readTaskLine(line: string, markers: Markers): ParsedTaskLine | null {
	const m = LINE_RE.exec(line);
	if (!m) return null;
	const statusChar = m[3];
	const tagged = labelsOfText(m[4], markers.labelTag ?? "", markers.labels ?? []);
	const named = projectsOfText(tagged.text, fieldStops(markers));
	const fields = fieldSlicerFor(markers).slice(named.text);
	return {
		indent: m[1],
		bullet: m[2],
		task: { status: statusOf(statusChar), statusChar, ...fields, labels: tagged.labels, projects: named.projects, children: [] },
	};
}

/** An emoji's variation selector: it draws nothing, and a mark with it after is no field's mark. */
const PLAIN_EMOJI = "\uFE0F";
const typedMarks = new WeakMap<Markers, RegExp>();

/**
 * The title as the line holds it: «🤔 3» in it, which would be read as the Decide later field, stays text, drawn just as
 * typed. Every line is written through here, so no title, typed or pasted, puts a task off or loses its end.
 */
function titleOnLine(text: string, markers: Markers): string {
	if (!markers.decideLater || !text.includes(markers.decideLater)) return text;
	let field = typedMarks.get(markers);
	if (!field) typedMarks.set(markers, (field = new RegExp(`(?:^|\\s)${decideLaterField(markers.decideLater, plainMarks(markers))}`, "gu")));
	return text.replace(field, `$&${PLAIN_EMOJI}`);
}

const stopsOf = new WeakMap<Markers, readonly string[]>();

/** The marks of the fields a project's name runs up to, as patterns: Decide later's only where it is a field. */
export function fieldStops(markers: Markers): readonly string[] {
	let stops = stopsOf.get(markers);
	if (!stops) stopsOf.set(markers, (stops = stopPatterns(markers)));
	return stops;
}

function stopPatterns(markers: Markers): readonly string[] {
	const marks = plainMarks(markers);
	return markers.decideLater ? [...marks, decideLaterField(markers.decideLater, marks)] : marks;
}

/** The marks that end a name wherever they stand as a word. */
function plainMarks(markers: Markers): readonly string[] {
	return [markers.dueDate, markers.slot, markers.alarmSlot, markers.liveSlot, markers.silentSlot, markers.repeat, markers.collapsed, CLOSED_MARKS.done, CLOSED_MARKS.cancelled].flatMap((mark) => (mark ? [escapeRegExp(mark)] : []));
}

/** Decide later's mark where it is a field: before a positive whole number with nothing but fields and tags after it. */
function decideLaterField(marker: string, marks: readonly string[]): string {
	const mark = escapeRegExp(marker);
	const next = `(?:(?:${[PROJECT_MARK, ...marks, mark].join("|")})(?=\\s|$)|#\\S)`;
	return `${mark}(?=\\s+${POSITIVE_WHOLE}(?:\\s*$|\\s+${next}))`;
}

/**
 * The line: the title, the Decide later marker, its projects, its labels, then the other fields. The marker stands where
 * the app of 0.4.189, which reads it as part of the title, keeps it, and the projects where that app keeps them too.
 */
export function formatTaskLine(parsed: ParsedTaskLine, markers: Markers): string {
	const { indent, bullet, task } = parsed;
	let line = `${indent}${bullet} [${task.statusChar}] ${titleOnLine(task.text, markers)}`;
	if (task.decideLater !== null && markers.decideLater) line += ` ${markers.decideLater} ${task.decideLater}`;
	line += projectFields(task.projects);
	if (task.labels.length > 0 && markers.labelTag) line += labelTags(markers.labelTag, task.labels);
	if (task.collapsed && markers.collapsed) line += ` ${markers.collapsed}`;
	if (task.dueDate) line += ` ${markers.dueDate} ${task.dueDate}`;
	if (task.slot) {
		const { date, start, end } = task.slot;
		line += ` ${markerOf(task.reminder, markers)} ${date} ${minutesToHHMM(start)}${end === null ? "" : `-${minutesToHHMM(end > MINUTES_PER_DAY ? end - MINUTES_PER_DAY : end)}`}`;
	}
	if (task.repeat && markers.repeat) line += ` ${markers.repeat} ${task.repeat.format()}`;
	if (task.closedOn && !isOpen(task.status)) line += ` ${CLOSED_MARKS[task.status === "cancelled" ? "cancelled" : "done"]} ${task.closedOn}`;
	return line;
}
