import { matchLines } from "../domain/LineMatch";
import { isOpen, type LocalDate, type Slot, type Task } from "../domain/Task";
import type { TaskEntry } from "../domain/TaskDocument";
import { plainText } from "../domain/TaskText";
import type { ConflictChange, ConflictChangeKind, ConflictCopyName, ConflictRules, ConflictSide, FileChange, FileVersion } from "./agent/conflictWire";
import type { TaskRules } from "./TaskRules";

const COPY_NAME = / \(Conflicted copy (.+?) +(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})\)\.md$/;

/** A task of a text, its subtasks and description with it, as today's reading of that text has it. */
export interface Unit {
	readonly entry: TaskEntry;
	/** Who the task is: its title text, without its marks, dates and fields. */
	readonly name: string;
	/** All of it as the screen shows it today, its place included: two units alike in this are the same state of a task. */
	readonly whole: string;
	/** Its status, place, own fields and nested lines apart: what a copy changed of it, and whether the file has that. */
	readonly aspects: Aspects;
	readonly lines: readonly string[];
	readonly today: LocalDate;
}

type Pairs = ReadonlyMap<Unit, Unit>;

const ASPECTS = ["status", "place", "text", "labels", "projects", "repeat", "decideLater", "reminder", "collapsed", "nested"] as const;

type Aspects = Readonly<Record<(typeof ASPECTS)[number], string>>;

/**
 * Conflict copies of the tasks file against the file and its history. Every text is read as the plugin reads it today, so
 * what the day's tidy alone made different is no change; a task is the same task by who it is, not by its line.
 */
export class SyncConflicts implements ConflictRules {
	private readonly read = new Map<string, readonly Unit[]>();
	/** The tasks a change was made of, by the change. */
	private readonly made = new WeakMap<ConflictChange, { readonly base: Unit | null; readonly now: Unit | null }>();

	constructor(private readonly rules: TaskRules) {}

	copyNamed(file: string, tasksFile: string): ConflictCopyName | null {
		const base = tasksFile.slice(tasksFile.lastIndexOf("/") + 1).replace(/\.md$/, "");
		if (!file.startsWith(base)) return null;
		const m = COPY_NAME.exec(file.slice(base.length));
		if (m === null || m.index !== 0) return null;
		const [, device, y, mo, d, h, mi] = m;
		return { file, device: device.trim(), at: new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)) };
	}

	apart(a: string, b: string): number {
		const one = this.units(a);
		const two = this.units(b);
		const pairs = pair(one, two);
		const unlike = [...pairs].filter(([x, y]) => x.whole !== y.whole).length;
		return one.length - pairs.size + (two.length - pairs.size) + unlike;
	}

	baseOf(copy: string, versions: readonly FileVersion[]): FileVersion | null {
		let best: FileVersion | null = null;
		let fewest = Number.POSITIVE_INFINITY;
		for (const version of versions) {
			const apart = this.apart(version.text, copy);
			if (apart <= fewest) [best, fewest] = [version, apart];
		}
		return best;
	}

	changes(base: string | null, copy: string, now: string): readonly ConflictChange[] {
		const c = this.units(copy);
		const n = this.units(now);
		return base === null ? this.unbased(c, n) : this.based(this.units(base), c, n);
	}

	/** Each task the copy changed from the base, and each it added: to apply where the file left it as the base had it. */
	private based(b: readonly Unit[], c: readonly Unit[], n: readonly Unit[]): ConflictChange[] {
		const bc = pair(b, c);
		const bn = pair(b, n);
		const cn = pair(c, n);
		const changes: ConflictChange[] = [];
		for (const was of b) {
			const copy = bc.get(was) ?? null;
			if (copy?.whole === was.whole) continue;
			const now = closer(copy ?? was, bn.get(was) ?? null, copy === null ? null : (cn.get(copy) ?? null));
			if (now === null ? copy === null : copy !== null && has(now, was, copy)) continue;
			changes.push(this.change(now?.whole === was.whole ? "apply" : "ask", was, copy, now));
		}
		const based = new Set(bc.values());
		for (const copy of c) {
			if (based.has(copy)) continue;
			const now = sameTask(copy, cn.get(copy) ?? null);
			if (now !== null && (now.whole === copy.whole || (now.name === copy.name && now.aspects.status === copy.aspects.status))) continue;
			changes.push(this.change(now === null ? "apply" : "ask", null, copy, now));
		}
		return changes;
	}

	/** Every difference of the copy from the file, all to ask: whose change it is can't be told. */
	private unbased(c: readonly Unit[], n: readonly Unit[]): ConflictChange[] {
		const cn = pair(c, n);
		const changes: ConflictChange[] = [];
		for (const copy of c) {
			const now = cn.get(copy) ?? null;
			if (now?.whole !== copy.whole) changes.push({ ...change("ask", now, copy, now, this.lineCount), base: null });
		}
		const paired = new Set(cn.values());
		for (const now of n) if (!paired.has(now)) changes.push({ ...change("ask", now, null, now, this.lineCount), base: null });
		return changes;
	}

	fileChange(change: ConflictChange, base: FileVersion, later: readonly FileVersion[]): FileChange {
		const made = this.made.get(change);
		const baseUnits = this.units(base.text);
		const asNow = (version: FileVersion): boolean => {
			const units = this.units(version.text);
			if (made?.now) return units.some((u) => u.whole === made.now!.whole);
			return made?.base ? !pair(baseUnits, units).has(made.base) : false;
		};
		const versions = [...later].filter((v) => v.at > base.at).sort((a, b) => a.at.getTime() - b.at.getTime());
		for (let i = versions.length - 1; i >= 0; i--) {
			if (!asNow(versions[i])) return { before: versions[i].at, changedAt: versions[i + 1]?.at ?? null };
		}
		return { before: base.at, changedAt: versions[0]?.at ?? null };
	}

	private change(verdict: ConflictChange["verdict"], base: Unit | null, copy: Unit | null, now: Unit | null): ConflictChange {
		const made = change(verdict, base, copy, now, this.lineCount);
		this.made.set(made, { base, now });
		return made;
	}

	private readonly lineCount = (unit: Unit): number => this.lines.get(unit) ?? 0;
	private readonly lines = new WeakMap<Unit, number>();

	private units(text: string): readonly Unit[] {
		const known = this.read.get(text);
		if (known) return known;
		const today = this.rules.today();
		const units = this.rules.read(text).doc.allTasks().map((entry) => unitOf(entry, today));
		const count = text.split("\n").length;
		for (const unit of units) this.lines.set(unit, count);
		this.read.set(text, units);
		return units;
	}
}

export function unitOf(entry: TaskEntry, today: LocalDate): Unit {
	const { task } = entry;
	const lines = [entry.raw, ...task.children];
	const aspects: Aspects = {
		status: task.statusChar,
		place: JSON.stringify([entry.section, entry.group, ...when(task, today)]),
		text: task.text,
		labels: JSON.stringify(task.labels),
		projects: JSON.stringify(task.projects),
		repeat: task.repeat?.format() ?? "",
		decideLater: String(task.decideLater ?? ""),
		reminder: task.reminder,
		collapsed: String(task.collapsed),
		nested: JSON.stringify(task.children),
	};
	return { entry, name: task.text, whole: JSON.stringify(ASPECTS.map((k) => aspects[k])), aspects, lines, today };
}

/**
 * The task's day and time as the screen shows them today: a day gone by reads as today, its time as none, so a change
 * from one past day to another is none.
 */
function when(task: Task, today: LocalDate): readonly [LocalDate | null, Slot | null] {
	const due = task.dueDate !== null && task.dueDate < today ? today : task.dueDate;
	const slot = task.slot !== null && task.slot.date < today ? null : task.slot;
	return [due, slot];
}

/**
 * Which task of `two` each task of `one` is: the same state first, then the same title, each in file order; then a task
 * edited in place, as the tasks' identity carries a line through an edit (`matchLines`).
 */
export function pair(one: readonly Unit[], two: readonly Unit[]): Pairs {
	const pairs = new Map<Unit, Unit>();
	const taken = new Set<Unit>();
	const by = (key: (u: Unit) => string) => {
		const waiting = new Map<string, Unit[]>();
		for (const u of two) if (!taken.has(u)) waiting.set(key(u), [...(waiting.get(key(u)) ?? []), u]);
		for (const u of one) {
			if (pairs.has(u)) continue;
			const all = waiting.get(key(u)) ?? [];
			const candidates = all.filter((c) => !passedCopy(u, c) && !passedCopy(c, u));
			if (candidates.length === 0) continue;
			const match = candidates.reduce((best, c) => (kinship(u, c) > kinship(u, best) ? c : best));
			all.splice(all.indexOf(match), 1);
			pairs.set(u, match);
			taken.add(match);
		}
	};
	by((u) => u.whole);
	by((u) => u.name);
	const free = (b: number, a: number) => !pairs.has(one[b]) && !taken.has(two[a]);
	for (const [b, a] of matchLines(
		one.map((u) => u.entry.raw),
		two.map((u) => u.entry.raw),
		free,
	)) {
		if (free(b, a)) {
			pairs.set(one[b], two[a]);
			taken.add(two[a]);
		}
	}
	return pairs;
}

/**
 * A closed task without a repeat beside an open repeating one of its title: a copy the repeat left in Done when it was
 * done once, never the repeating task itself.
 */
function passedCopy(repeating: Unit, other: Unit): boolean {
	const a = repeating.entry.task;
	const b = other.entry.task;
	return a.repeat !== null && isOpen(a.status) && !isOpen(b.status) && b.repeat === null;
}

/**
 * How close a task of the same title is: open or closed alike first, so an open repeat never takes one of its done copies
 * in Done while its open one is there; then in the same list. The first in file order among equals.
 */
function kinship(a: Unit, b: Unit): number {
	const open = isOpen(a.entry.task.status) === isOpen(b.entry.task.status) ? 2 : 0;
	return open + (a.entry.section === b.entry.section ? 1 : 0);
}

/**
 * The file's side of a task: the task found from the base's version or from the copy's, whichever is closer kin to the
 * copy's (open or closed alike, then the same list); the base's on a tie.
 */
function closer(to: Unit, fromBase: Unit | null, fromCopy: Unit | null): Unit | null {
	if (fromBase === null || fromCopy === null) return fromBase ?? fromCopy;
	return kinship(to, fromCopy) > kinship(to, fromBase) ? fromCopy : fromBase;
}

/**
 * The file's side of a task the copy added: the task found for it, unless only its place among the lines paired them, as
 * two new tasks at the end of one list, one on each device, stand in one place: no word of one title in the other.
 */
function sameTask(copy: Unit, now: Unit | null): Unit | null {
	if (now === null || now.name === copy.name) return now;
	const [a, b] = [copy.name.toLowerCase(), now.name.toLowerCase()];
	if (a.startsWith(b) || b.startsWith(a)) return now;
	const words = new Set(wordsOf(a));
	return wordsOf(b).some((word) => words.has(word)) ? now : null;
}

/** A title's words of three letters or more: the short ones (a preposition, a day's number) tell no task. */
function wordsOf(title: string): readonly string[] {
	return title.split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2);
}

/** The file already has what the copy changed of the task: every aspect the copy changed is the copy's in the file too. */
function has(now: Unit, was: Unit, copy: Unit): boolean {
	return ASPECTS.every((k) => was.aspects[k] === copy.aspects[k] || now.aspects[k] === copy.aspects[k]);
}

function change(verdict: ConflictChange["verdict"], base: Unit | null, copy: Unit | null, now: Unit | null, lineCount: (unit: Unit) => number): ConflictChange {
	const side = (unit: Unit | null) => sideOf(unit, lineCount);
	return { verdict, kinds: kindsOf(base, copy), base: side(base), copy: side(copy), now: side(now), lines: copy?.lines ?? null };
}

/** A side of a change; its stored line is its tag's number, the line it was read from, while that is a line of the text. */
function sideOf(unit: Unit | null, lineCount: (unit: Unit) => number): ConflictSide | null {
	if (unit === null) return null;
	const { entry } = unit;
	const tag = Number(entry.id.slice(1));
	const line = Number.isInteger(tag) && tag < lineCount(unit) ? tag : null;
	return { key: { section: entry.section, index: entry.index, path: [], raw: entry.raw }, line, title: plainText(entry.task.text), status: entry.task.status };
}

/** What changed from `from` to `to`, in the order the kinds are named. */
function kindsOf(from: Unit | null, to: Unit | null): ConflictChangeKind[] {
	if (from === null) return ["added"];
	if (to === null) return ["removed"];
	const a = from.entry.task;
	const b = to.entry.task;
	const kinds: ConflictChangeKind[] = [];
	if (isOpen(a.status) && !isOpen(b.status)) kinds.push("done");
	if (!isOpen(a.status) && isOpen(b.status)) kinds.push("reopened");
	if (moved(from, to)) kinds.push("moved");
	if (edited(a, b)) kinds.push("edited");
	if (!same(a.children, b.children)) kinds.push("subtasks");
	return kinds.length > 0 ? kinds : ["edited"];
}

/** Another day or time, another list or section, put off by Decide later or out of it; going to Done or out of it is the task's done or reopened. */
function moved(from: Unit, to: Unit): boolean {
	const a = from.entry;
	const b = to.entry;
	const [dueA, slotA] = when(a.task, from.today);
	const [dueB, slotB] = when(b.task, to.today);
	const dated = dueA !== dueB || slotA?.date !== slotB?.date || slotA?.start !== slotB?.start || slotA?.end !== slotB?.end;
	const placed = a.section !== "done" && b.section !== "done" && (a.section !== b.section || a.group !== b.group);
	return dated || placed || (isOpen(a.task.status) && isOpen(b.task.status) && a.task.decideLater !== b.task.decideLater);
}

function edited(a: Task, b: Task): boolean {
	const status = isOpen(a.status) === isOpen(b.status) && a.status !== b.status;
	return (
		status ||
		a.text !== b.text ||
		!same(a.labels, b.labels) ||
		!same(a.projects, b.projects) ||
		(a.repeat?.format() ?? null) !== (b.repeat?.format() ?? null) ||
		a.reminder !== b.reminder ||
		a.collapsed !== b.collapsed
	);
}

function same(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((x, i) => x === b[i]);
}
