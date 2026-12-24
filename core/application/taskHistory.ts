import { isOpen, isSoon, type LocalDate, type SectionKey, type Slot } from "../domain/Task";
import { matchLines } from "../domain/LineMatch";
import { flatten, type TaskDocument, type TaskEntry } from "../domain/TaskDocument";
import { keepsDecideLater, wholeTaskOf } from "../domain/wholeTask";
import type { FileVersion } from "./agent/conflictWire";
import type { Between, HistoryRules, PlaceStay, TaskHistory } from "./agent/historyWire";
import { parseText } from "./documentText";
import { pair, type Unit, unitOf } from "./syncConflicts";
import { placeOfTask, type TaskPlace } from "./taskPlaces";
import type { TaskRules } from "./TaskRules";

/** A task as one version has it: open or closed, its plan, on which day of the version. */
interface State {
	readonly at: Date;
	readonly saved: boolean;
	readonly day: LocalDate;
	readonly open: boolean;
	readonly due: LocalDate | null;
	readonly slot: Slot | null;
	readonly today: boolean;
	/** Put off by Decide later, itself or its whole task. */
	readonly putOff: boolean;
	/** The list it lies in. */
	readonly section: SectionKey;
	/** Where Max sees it on the version's day, a subtask's its task's (`placeOfTask`). */
	readonly place: TaskPlace;
	/** What moving it changes besides its list: its status, its day (a past one as the day's tidy carries it), title, steps and Decide later; not its labels, projects or reminder, which a tidy-up of the list changes in bulk. */
	readonly look: string;
}

/** One task's life through the versions, as it is gathered. */
interface Life {
	since: Between;
	closed: Between | null;
	slotPassed: number;
	firstPlanned: LocalDate | null;
	/** The days it stood open on the day's list, not in Decide later. */
	readonly onToday: Set<LocalDate>;
	/** The last day it was open. */
	lastOpen: LocalDate | null;
	/** The days it was put off while open: its planned day moved later, or it left the day's list for a later one; Decide later is no postponement. */
	readonly postponedDays: LocalDate[];
	/** Since when it is as it stands: the versions bounding its last change. */
	changed: Between;
	first: State | null;
	last: State | null;
	/** The places it lay in, oldest first. */
	readonly path: PlaceStay[];
}

/**
 * The tasks' histories over the tasks file's saved versions (the vault's hourly backups): each version read raw, as it was
 * saved (never tidied for another day), its tasks and subtasks paired with the version before by the very rule that pairs
 * a conflict copy with its base (`pair`): the same state, then the same title, then a line edited in place. A task the
 * pairing loses (a title rewritten by hand while it moved) starts a new life there: an honest limit, never a guess.
 */
export class TaskHistories implements HistoryRules {
	constructor(private readonly rules: TaskRules) {}

	histories(versions: readonly FileVersion[], now: FileVersion): ReadonlyMap<number, TaskHistory> {
		const { settings, boundary } = this.rules.moment();
		const all = [...versions.map((v) => ({ ...v, saved: true })), { ...now, saved: false }];
		let units: readonly Unit[] = [];
		let doc = parseText("", settings);
		let lives: Life[] = [];
		let text: string | null = null;
		let at: Date | null = null;
		for (const version of all) {
			const day = boundary.dayOf(version.at);
			const same = version.text === text;
			if (!same) doc = parseText(version.text, settings);
			const next = same ? units : flatten(doc.allTasks()).map((entry) => unitOf(entry, day));
			const paired = same || text === null ? null : outlinePaired(units, text, next, version.text, pair(units, next));
			const byUnit = new Map<Unit, Life>(units.map((u, i) => [u, lives[i]]));
			const from = new Map<Unit, Unit>([...(paired ?? [])].map(([one, two]) => [two, one]));
			const nextLives = next.map((unit, i): Life => {
				if (same) return lives[i];
				const before = from.get(unit);
				const since = { after: at, by: version.saved ? version.at : null };
				return (before && byUnit.get(before)) ?? { since, closed: null, slotPassed: 0, firstPlanned: null, onToday: new Set(), lastOpen: null, postponedDays: [], changed: since, first: null, last: null, path: [] };
			});
			next.forEach((unit, i) => {
				const whole = wholeTaskOf(doc, unit.entry);
				const place = seenOn(placeOfTask(whole.section, whole.task, isOpen(whole.task.status), day, boundary), day);
				live(nextLives[i], stateOf(unit, isPutOff(doc, unit.entry), place, version, day, boundary.dayOfSlot.bind(boundary)), at);
			});
			units = next;
			lives = nextLives;
			text = version.text;
			at = version.saved ? version.at : at;
		}
		const today = boundary.dayOf(now.at);
		const histories = new Map<number, TaskHistory>();
		units.forEach((unit, i) => {
			const line = Number(unit.entry.id.slice(1));
			const life = lives[i];
			const rolledDays = [...life.onToday].filter((d) => d < today && life.lastOpen !== null && d < life.lastOpen).sort();
			histories.set(line, {
				since: life.since,
				rolledDays,
				slotPassed: life.slotPassed,
				closed: life.last?.open === false ? life.closed : null,
				firstPlanned: life.firstPlanned,
				firstPlace: life.since.after === null || life.first === null ? null : life.first.today ? "today" : life.first.section,
				postponedDays: life.postponedDays,
				changed: life.changed,
				path: life.path,
			});
		});
		return histories;
	}
}

/**
 * The pairs `pair` found, and then, among the tasks it left, the ones the ordered diff of the two outlines (the headings
 * and the task lines) keeps in place or edits in place, as the tasks' identity carries a line changed elsewhere
 * (`TaskIdentity`): a title rewritten while another task was added elsewhere in the file.
 */
function outlinePaired(one: readonly Unit[], oneText: string, two: readonly Unit[], twoText: string, pairs: ReadonlyMap<Unit, Unit>): ReadonlyMap<Unit, Unit> {
	const taken = new Set(pairs.values());
	const a = outline(one, oneText);
	const b = outline(two, twoText);
	const free = (x: number, y: number) => {
		const u = a[x].unit;
		const v = b[y].unit;
		return u === null ? v === null : v !== null && !pairs.has(u) && !taken.has(v);
	};
	const all = new Map(pairs);
	for (const [x, y] of matchLines(
		a.map((l) => l.raw),
		b.map((l) => l.raw),
		free,
	)) {
		const u = a[x].unit;
		const v = b[y].unit;
		if (u !== null && v !== null && free(x, y)) {
			all.set(u, v);
			taken.add(v);
		}
	}
	return all;
}

/** A text's headings and task lines in order, each task line with its unit. */
function outline(units: readonly Unit[], text: string): { readonly raw: string; readonly unit: Unit | null }[] {
	const byLine = new Map(units.map((u) => [Number(u.entry.id.slice(1)), u]));
	return text.split(/\r?\n/).flatMap((raw, line): { readonly raw: string; readonly unit: Unit | null }[] => {
		const unit = byLine.get(line);
		if (unit !== undefined) return [{ raw, unit }];
		return raw.startsWith("#") ? [{ raw, unit: null }] : [];
	});
}

/** The task waits for its day by Decide later, or is a step of one that does. */
function isPutOff(doc: TaskDocument, entry: TaskEntry): boolean {
	const whole = wholeTaskOf(doc, entry);
	return whole.task.decideLater !== null && keepsDecideLater(whole);
}

function stateOf(unit: Unit, putOff: boolean, place: TaskPlace, version: FileVersion & { readonly saved: boolean }, day: LocalDate, dayOfSlot: (slot: Slot) => LocalDate): State {
	const { task, section } = unit.entry;
	const open = isOpen(task.status);
	const slotDay = task.slot === null ? null : dayOfSlot(task.slot);
	const today = open && (section === "now" || (task.dueDate !== null && task.dueDate <= day) || (slotDay !== null && slotDay <= day));
	return { at: version.at, saved: version.saved, day, open, due: task.dueDate, slot: task.slot, today, putOff, section, place, look: JSON.stringify([unit.aspects.status, task.dueDate !== null && task.dueDate < day ? day : task.dueDate, slotDay !== null && slotDay < day ? null : task.slot, unit.aspects.text, unit.aspects.nested, unit.aspects.decideLater]) };
}

/**
 * The version's state of the task taken into its life: a close, a reopen, a time that passed, a day on the day's list, a
 * day it was put off, a change; `before`, the saved version before this one.
 */
function live(life: Life, state: State, before: Date | null): void {
	const last = life.last;
	life.first ??= state;
	if (last !== null && moved(last, state)) life.changed = { after: before, by: state.saved ? state.at : null };
	if (last !== null && last.open && state.open && postponed(last, state)) life.postponedDays.push(state.day);
	const by = state.saved ? state.at : null;
	if (last !== null && last.open && !state.open) life.closed = { after: last.at, by };
	if (last === null && !state.open) life.closed = { after: life.since.after, by };
	if (state.open) life.closed = null;
	if (last !== null && last.open && state.open && last.slot !== null && state.slot === null && slotDayBefore(last, state.day)) life.slotPassed++;
	if (!state.putOff) life.firstPlanned ??= state.due ?? state.slot?.date ?? null;
	if (last !== null && !last.putOff && state.putOff) life.onToday.delete(state.day);
	if (state.today && !state.putOff) life.onToday.add(state.day);
	if (state.open) life.lastOpen = state.day;
	life.last = state;
	const stay = life.path[life.path.length - 1];
	if (stay === undefined) life.path.push({ place: state.place, decideLater: state.putOff, from: life.since, how: "first", direction: null });
	else if (!samePlace(stay, state)) {
		const came = stay.place.kind === "day" && state.place.kind === "today" && stay.place.date <= state.day && stay.decideLater === state.putOff;
		life.path.push({ place: state.place, decideLater: state.putOff, from: { after: before, by }, how: came ? "dayCame" : "moved", direction: came || stay.decideLater || state.putOff ? null : directionOf(stay.place, state.place) });
	}
}

/** A version is read as saved, before its day's tidy: a task still dated on a past day is seen on the version's day, as the tidy carries it. */
function seenOn(place: TaskPlace, day: LocalDate): TaskPlace {
	return place.kind === "day" && place.date < day ? { kind: "today", date: day } : place;
}

/**
 * The state stands where the stay is: the same list or the same later day, in Decide later or not. Today stays Today
 * from day to day (carried over, no move), and plain Soon against one of its parts is the setting, not a move.
 */
function samePlace(stay: PlaceStay, state: State): boolean {
	if (stay.decideLater !== state.putOff) return false;
	const [was, is] = [stay.place, state.place];
	if (was.kind === "day" && is.kind === "day") return was.date === is.date;
	if (was.kind === is.kind) return true;
	return isSoon(was.kind as SectionKey) && isSoon(is.kind as SectionKey) && (was.kind === "soon" || is.kind === "soon");
}

/** How far off a place puts a task: today, a later day, This week, Soon or This month, Backlog. Inbox is not yet decided and Done is the end, so neither is here. */
const FAR: Partial<Record<TaskPlace["kind"], number>> = { today: 0, day: 1, soonNear: 2, soon: 3, soonFar: 3, backlog: 4 };

/** A move from one place to another put the task later or sooner; null where neither can be said. */
function directionOf(was: TaskPlace, is: TaskPlace): "later" | "sooner" | null {
	if (was.kind === "day" && is.kind === "day") return is.date > was.date ? "later" : "sooner";
	const [from, to] = [FAR[was.kind], FAR[is.kind]];
	if (from === undefined || to === undefined || from === to) return null;
	return to > from ? "later" : "sooner";
}

/** The time the task had was on a day before `day`: the day's tidy took it away (`erasePastSlots`). */
function slotDayBefore(last: State, day: LocalDate): boolean {
	return last.slot !== null && last.slot.date < day;
}

/**
 * Put off between two open states: its planned day moved later, past the version's own day (a past day moved onto the
 * version's day is the day's tidy carrying it, counted in `rolledDays`), it went to a later list (This week to This
 * month, to Backlog), or it left the day's list. Put off by Decide later it is not: the decision waits on purpose.
 */
function postponed(last: State, state: State): boolean {
	if (state.putOff) return false;
	const was = last.due ?? last.slot?.date ?? null;
	const is = state.due ?? state.slot?.date ?? null;
	if (was !== null && is !== null && is > was && is > state.day) return true;
	const from = LATER[last.section];
	const to = LATER[state.section];
	if (from !== undefined && to !== undefined && to > from) return true;
	return last.today && !state.today && state.section !== "done";
}

/** How far off a list puts a task: Now, This week, Soon or This month, Backlog. Inbox is not yet decided, so not here. */
const LATER: Partial<Record<SectionKey, number>> = { now: 0, soonNear: 1, soon: 2, soonFar: 2, backlog: 3 };

/**
 * The task moved between two states: its status, day, title or steps changed, or its list. A heading inside the list
 * is filing, not a move; and Soon split in two (or joined back) is the setting: plain Soon against one of its parts is
 * the same place.
 */
function moved(last: State, state: State): boolean {
	if (last.look !== state.look) return true;
	if (last.section === state.section) return false;
	return !(isSoon(last.section) && isSoon(state.section) && (last.section === "soon" || state.section === "soon"));
}
