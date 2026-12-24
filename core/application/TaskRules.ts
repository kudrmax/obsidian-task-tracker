import type { DayBoundary } from "../domain/DayBoundary";
import { type DescriptionEdit, descriptionMarkdown } from "../domain/description";
import type { Placement } from "../domain/Placement";
import { dayColumn } from "../domain/Days";
import { normalize } from "../domain/normalize";
import * as ops from "../domain/operations";
import { type Column, columnGroups, columnList, dayList } from "../domain/queries";
import { isOpen, isSoon, type LocalDate, type ReminderKind, type Slot, type Task, type TaskStatus } from "../domain/Task";
import { flatten, type LineIds, TaskDocument, type TaskEntry } from "../domain/TaskDocument";
import { EntryTags } from "../domain/EntryTags";
import { taskTitle } from "../domain/TaskTitle";
import type { TaskCalendarSettings } from "../settings";
import {
	StaleTaskError,
	type EndList,
	type GroupedList,
	type GroupName,
	type GroupPlace,
	type NewTaskPlace,
	type RepeatRule,
	type SectionPlace,
	type TaskChange,
	type TaskDraft,
	type TaskItem,
	type TaskKey,
	type TaskStep,
} from "./contracts";
import { boundaryOf, markersOf, parseText, readingKey, sectionNames } from "./documentText";
import { fieldStops, parseTaskLine } from "../domain/TaskLine";
import { automaticDeferral, DECIDE_LATER_GROUP, deferralTo } from "../domain/decideLater";
import { canDecideLater, wholeTaskOf } from "../domain/wholeTask";
import * as projectWrites from "../domain/ProjectWrites";
import { cleanProjectName, namesProject, uniqueNames } from "../domain/Project";
import type { TreePlace } from "../domain/ProjectTree";
import type { ProjectNote, ProjectsDrop } from "./contracts";

/** The notes that had the project tag, which the one move attaches, and whether the host has read them all. */
export interface LegacyNotes {
	list(): readonly ProjectNote[];
	ready(): boolean;
}
import type { Clock, SettingsStore } from "./ports";
import type { TaskIdentity } from "./TaskIdentity";
import { isUnder, keyOf, sameLine, samePlace } from "./taskKeys";

/** An action's change of the document read at `today`; it throws `StaleTaskError` when a task or section it names is gone. */
export type Operation = (doc: TaskDocument, today: LocalDate, settings: TaskCalendarSettings, boundary: DayBoundary) => TaskDocument;

/** The settings and the day a reading or a change is made under: taken once, so the text and the day agree. */
export interface Moment {
	readonly settings: TaskCalendarSettings;
	readonly boundary: DayBoundary;
	readonly today: LocalDate;
	/** `readingKey` with the hour the day starts at: what a document read under it depends on besides the text and the day. */
	readonly reading: string;
}

/** The text read: normalized for the day, and whether normalizing changes what the file says. */
export interface Reading {
	readonly doc: TaskDocument;
	readonly changed: boolean;
}

/** The text an operation wrote, and the document as normalized before and after it. */
export interface TextChange {
	readonly text: string;
	readonly before: TaskDocument;
	readonly after: TaskDocument;
}

/** The changes that take a task elsewhere: its subtasks go along with it. */
const MOVES: ReadonlySet<TaskChange["kind"]> = new Set(["place", "postpone", "moveBefore", "moveToList", "moveToSoon", "moveToEnd", "moveToGroup", "createGroup", "nest", "reorder"]);

/** The other tasks a change names: the task to stand before, or the parent and the subtask to stand before. */
function refsOf(change: TaskChange): readonly (TaskKey | null)[] {
	if (change.kind === "moveBefore" || change.kind === "moveToGroup" || change.kind === "reorder") return [change.before];
	if (change.kind === "nest") return [change.parent, change.before];
	return [];
}

/** The change with the tasks it names keyed as the document now has them. */
function freshChange(change: TaskChange, fresh: (key: TaskKey | null) => TaskKey | null): TaskChange {
	if (change.kind === "moveBefore" || change.kind === "moveToGroup" || change.kind === "reorder") return { ...change, before: fresh(change.before) };
	if (change.kind === "nest") return { ...change, parent: fresh(change.parent)!, before: fresh(change.before) };
	return change;
}

/** The same task as read: its place and its line. */
function sameKey(a: TaskKey, b: TaskKey): boolean {
	return samePlace(a, b) && sameLine(a, b);
}

function columnOfPlace(place: SectionPlace, today: LocalDate): Column {
	if (place.kind === "day") return { kind: "day", date: place.date };
	if (place.list === "now") return { kind: "day", date: place.date ?? today };
	if (isSoon(place.list) && place.date !== undefined && place.date > today) return { kind: "day", date: place.date };
	return { kind: place.list };
}

/** A section's name of nothing. */
function blankName(name: string): boolean {
	return name.trim() === "";
}

/** What a field changed of a task: `TaskDraft`, its placement left out when the field has none (a folded card's small line). */
export type TypedDraft = Omit<TaskDraft, "placement"> & Partial<Pick<TaskDraft, "placement">>;

/** A task as its field opened on it: what the draft is compared with. */
interface EditBase {
	readonly task: Task;
	/** The projects shown on it: a subtask's are its task's. */
	readonly projects: readonly string[];
	readonly description: string | null;
	readonly placement: Placement;
}

/** The task moved or closed elsewhere: the only one with the title and projects it had; none when several have them. */
function movedTask(doc: TaskDocument, base: EditBase, subtask: boolean): TaskEntry | undefined {
	const alike = flatten(doc.allTasks()).filter((e) => e.path.length > 0 === subtask && e.task.text === base.task.text && sameSet(e.projects, base.projects));
	return alike.length === 1 ? alike[0] : undefined;
}

/** The draft of what the field changed alone, everything else as `entry` now has it; a task closed meanwhile stays where it is. */
function mergedEdit(entry: TaskEntry, base: EditBase, draft: TypedDraft, today: LocalDate, boundary: DayBoundary): TaskDraft {
	const { task } = entry;
	const now = ops.placementOfEntry(entry, today, boundary);
	const placed = draft.placement && isOpen(task.status) === isOpen(base.task.status) && !ops.samePlacement(draft.placement, base.placement);
	return {
		text: draft.text === base.task.text ? task.text : draft.text,
		placement: placed ? draft.placement! : now,
		...(draft.repeat !== undefined && isOpen(task.status) && { repeat: draft.repeat }),
		...(draft.labels && { labels: mergedNames(base.task.labels, draft.labels, task.labels) }),
		...(draft.projects && { projects: mergedNames(base.projects, draft.projects, task.projects) }),
		...(draft.description !== undefined && { description: mergedText(base.description ?? "", draft.description, descriptionMarkdown(entry) ?? "") }),
	};
}

/** The names `now`, without those the field took off and with those it put on. */
function mergedNames(was: readonly string[], typed: readonly string[], now: readonly string[]): readonly string[] {
	return [...now.filter((name) => namesProject(typed, name) || !namesProject(was, name)), ...typed.filter((name) => !namesProject(was, name) && !namesProject(now, name))];
}

/** Notes typed over ones changed elsewhere: the typed ones where the others are as they were, else theirs with the lines typed under them. */
function mergedText(was: string, typed: string, now: string): string {
	if (now === was || now.trim() === "") return typed;
	const known = new Set([...was.split("\n"), ...now.split("\n")]);
	return [now, ...typed.split("\n").filter((line) => !known.has(line))].join("\n");
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((name) => namesProject(b, name));
}

/**
 * The tasks file's rules over its text, synchronous: how it reads under the settings at the clock's moment, and what each
 * action writes. The plugin's TaskServiceImpl runs them over the vault's file; the phone's door over the text the iOS app
 * hands it. An action is an operation, or null when there is nothing to do (a blank title).
 */
export class TaskRules {
	/**
	 * `keysById`: the ids in the keys the UI hands back are those of this identity, kept since they were given (the
	 * service's; the door's when the host hands its ids back), so a key's task is found by its id. Otherwise an id means
	 * nothing here and a key names its task by place and line alone.
	 */
	constructor(
		private readonly settings: SettingsStore,
		private readonly clock: Clock,
		private readonly identity: TaskIdentity | null = null,
		private readonly keysById = identity !== null,
		private readonly legacy: LegacyNotes = { list: () => [], ready: () => true },
	) {}

	moment(): Moment {
		const settings = this.settings.get();
		const boundary = boundaryOf(settings);
		return { settings, boundary, today: boundary.dayOf(this.clock.now()), reading: JSON.stringify([readingKey(settings), settings.dayStartHour, this.legacy.ready()]) };
	}

	today(): LocalDate {
		return this.moment().today;
	}

	/** No title is left of `text` once it is cleaned as a task line takes it: nothing typed, or a lone quote marker. */
	isBlank(text: string): boolean {
		return taskTitle(text) === "";
	}

	read(text: string, at: Moment = this.moment()): Reading {
		const { settings } = at;
		const parsed = parseText(text, settings);
		const whole = parsed.ensureSections(sectionNames(settings));
		const doc = this.tidied(whole, at);
		const changed = whole === parsed ? doc !== whole : this.tidied(parsed, at) !== parsed;
		return { doc: this.identified(text, doc, () => doc), changed };
	}

	/** The text after `operation` on the document read and normalized; the result is normalized again. */
	change(text: string, operation: Operation, at: Moment = this.moment()): TextChange {
		const doc = this.tidied(parseText(text, at.settings).ensureSections(sectionNames(at.settings)), at);
		return this.written(this.identified(text, doc, () => doc), operation, at);
	}

	/**
	 * The text after `operation` on the file as it is, before today's normalizing: for a task that normalizing would change,
	 * such as yesterday's slot, which the next day erases. The result is normalized as usual.
	 */
	changeAsRead(text: string, operation: Operation, at: Moment = this.moment()): TextChange {
		return this.written(this.asRead(text, at), operation, at);
	}

	/** The document as the file has it, with every section, not normalized. */
	asRead(text: string, at: Moment = this.moment()): TaskDocument {
		const whole = parseText(text, at.settings).ensureSections(sectionNames(at.settings));
		return this.identified(text, whole, () => this.tidied(whole, at));
	}

	/** The text as the file has it, unnormalized and without the sections it lacks: where a line stands in it. */
	parse(text: string): TaskDocument {
		const at = this.moment();
		const parsed = parseText(text, at.settings);
		return this.identified(text, parsed, () => this.tidied(parsed.ensureSections(sectionNames(at.settings)), at));
	}

	/** The text with a heading renamed as the settings are about to name it, nothing tidied: only the new settings read it right. */
	renamed(text: string, rename: (doc: TaskDocument) => TaskDocument): string {
		const doc = parseText(text, this.settings.get());
		const after = rename(doc);
		return after === doc ? text : after.serialize();
	}

	/** Who the tasks and headings of `text` are, by its lines: every id of its tidied reading the rules keep. */
	idsOf(text: string): ReadonlyMap<number, string> {
		return this.idsFor(text)?.known ?? new Map();
	}

	/** `doc`, read from `text` with each line tagged by its line, tagged by who its lines are; `reading`, the text tidied for today. */
	private identified(text: string, doc: TaskDocument, reading: () => TaskDocument): TaskDocument {
		const ids = this.identity?.of(text, reading);
		return ids ? doc.retagged(ids) : doc;
	}

	private idsFor(text: string): LineIds | undefined {
		return this.identity?.of(text, () => this.tidied(parseText(text, this.settings.get()).ensureSections(sectionNames(this.settings.get())), this.moment()));
	}

	/**
	 * A document as today's tidying leaves it: the one move to projects first while the file awaits it and the host's notes
	 * are complete, so it is written as soon as the file is read once they are (a tidy, no step of undo) and every action
	 * runs on a moved file.
	 */
	private tidied(doc: TaskDocument, at: Moment): TaskDocument {
		const notes = this.legacy.list();
		const mark = at.settings.resultMark;
		const moved = this.legacy.ready() && projectWrites.awaitsMove(doc, notes, mark) ? projectWrites.withTasksInTree(projectWrites.movedToProjects(doc, notes, mark)) : doc;
		return normalize(moved, at.today, at.boundary, ops.usablePresets(at.settings.groups.presets));
	}

	/** The document after `operation` on `doc`, already read and normalized at `at`, normalized again. */
	changeOf(doc: TaskDocument, operation: Operation, at: Moment = this.moment()): TextChange {
		return this.written(doc, operation, at);
	}

	/** What `changeOf` writes, without it being written: a trial, which the tasks' identity does not take as a write. */
	trial(doc: TaskDocument, operation: Operation, at: Moment = this.moment()): TextChange {
		return this.written(doc, operation, at, false);
	}

	emptyFile(): string {
		return TaskDocument.empty(sectionNames(this.settings.get()));
	}

	/**
	 * The task a key names in `doc`: by its id wherever writes since moved it, when the key has one the rules keep; else at
	 * its place with its line. Throws StaleTaskError when it is gone, or no longer the task it was.
	 */
	entryOf(doc: TaskDocument, key: TaskKey): TaskEntry {
		const entry = this.found(doc, key);
		if (!entry) throw new StaleTaskError();
		return entry;
	}

	/** The task a key names in `doc`, as `entryOf` finds it; null when it is gone, or no longer the task it was. */
	found(doc: TaskDocument, key: TaskKey): TaskEntry | null {
		const byId = this.named(doc, key);
		return (byId === undefined ? this.atPlace(doc, key) : byId) ?? null;
	}

	/**
	 * The task a key names by its id, when the rules find keys by id: the task with that id wherever writes took it, when its
	 * line is the key's or one this identity's own writes rewrote the key's into. Else the key is stale (its line changed
	 * elsewhere: a fresh key comes with the redraw) or another reading's, whose ids mean nothing here, and is found at its
	 * place with its line. Null when it is not found that way either; undefined when keys are found by place.
	 */
	named(doc: TaskDocument, key: TaskKey): TaskEntry | null | undefined {
		if (!this.keysById || key.id === undefined) return undefined;
		const entry = doc.byId(key.id);
		if (entry && (entry.raw === key.raw || this.identity?.held(key.id, key.raw))) return entry;
		return this.atPlace(doc, key) ?? null;
	}

	/** The key of the task a key names, as `doc` has it now: what keys handed in earlier are compared by. */
	freshKey(doc: TaskDocument, key: TaskKey): TaskKey {
		return keyOf(this.entryOf(doc, key));
	}

	private atPlace(doc: TaskDocument, key: TaskKey): TaskEntry | undefined {
		const entry = doc.find(key.section, key.index, key.path);
		return entry?.raw === key.raw ? entry : undefined;
	}

	/**
	 * The list whose section the UI names: `list`; for Soon's near part, the far one when only that has it, for a later
	 * day's column shows the far part's tasks in their own sections. It must still be in the file, as a task must.
	 */
	listOfGroup(doc: TaskDocument, list: GroupedList, group: GroupName): GroupedList {
		const found = (list === "soonNear" && doc.soonSplit() ? ([list, "soonFar"] as const) : [list]).find((part) => ops.groupIndex(doc, part, group) >= 0);
		if (found === undefined) throw new StaleTaskError();
		return found;
	}

	/**
	 * Where a place in a section of `list` really is, the section still in the file: Decide later takes nothing, so what is
	 * put in it, or before a task put off, goes to the end; in Decide later, to the end of the last section the day shows above
	 * it (`shows`: the tasks its filter does).
	 */
	realPlace(doc: TaskDocument, at: { readonly list: GroupedList; readonly group: GroupName; readonly before: TaskKey | null; readonly date?: LocalDate | null }, today: LocalDate, boundary: DayBoundary, shows: (entry: TaskEntry) => boolean = () => true): { readonly group: GroupName; readonly before: TaskEntry | null } {
		if (at.group !== DECIDE_LATER_GROUP) {
			this.listOfGroup(doc, at.list, at.group);
			const before = at.before ? this.entryOf(doc, at.before) : null;
			return { group: at.group, before: before?.task.decideLater === null ? before : null };
		}
		const column = columnOfPlace({ kind: "list", list: at.list, group: null, before: null, ...(at.date && { date: at.date }) }, today);
		const groups = columnGroups(doc, column, today, boundary).filter((g) => g.index >= 0 && (g.entries.length === 0 || g.entries.some(shows)));
		return { group: groups[groups.length - 1]?.name ?? null, before: null };
	}

	/** Section `name` of the task's list, null outside any; a task of Soon keeps its due date. A task of Done goes nowhere, nor one already there: a task in Decide later is in no section yet, No section too. Nothing is put in Decide later by its name. */
	sectionChange(entry: TaskEntry, typed: GroupName): Extract<TaskChange, { readonly kind: "moveToGroup" | "createGroup" }> | null {
		const list = entry.section;
		const name = typed === null ? null : typed.trim();
		if (list === "done" || name === "" || typed === DECIDE_LATER_GROUP || (entry.group === name && entry.task.decideLater === null)) return null;
		const date = (isSoon(list) ? entry.task.dueDate : null) ?? undefined;
		return name === null ? { kind: "moveToGroup", list, group: null, before: null, date } : { kind: "createGroup", list, name, date };
	}

	createInList(date: LocalDate, text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc, today) => ops.createInList(doc, date, today, text);
	}

	createInSoon(text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc) => ops.createInSoon(doc, text);
	}

	createAtTime(date: LocalDate, start: number, text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc, today, _settings, boundary) => ops.createAtTime(doc, date, today, start, text, boundary);
	}

	/** `project`, the task's own whatever the place's (one name, or several), which then only places it; a subtask takes none. */
	createInPlace(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels: readonly string[] = [], project?: string | readonly string[] | null): Operation | null {
		if (this.isBlank(text)) return null;
		return this.placeNew(text, place, repeat, labels, project);
	}

	/** A new task where `place` says, whatever its title: `createInPlace` without its check for a blank one. */
	placeNew(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels: readonly string[] = [], project?: string | readonly string[] | null): Operation {
		return (doc, today, _settings, boundary) => {
			const named = project === undefined ? undefined : project === null ? [] : typeof project === "string" ? [project] : project;
			const own = named?.filter((name) => !projectWrites.isFolder(doc, name));
			return ops.createInPlace(doc, text, this.resolve(doc, place, today, boundary), today, boundary, repeat, labels, own);
		};
	}

	/** `operation`, then the task it made gets `description` (none: nothing more): one write. */
	withDescription(operation: Operation | null, description: string | null | undefined): Operation | null {
		if (!operation || !description || description.trim() === "") return operation;
		return (doc, today, settings, boundary) => {
			const after = operation(doc, today, settings, boundary);
			const made = after.insertedSince(doc);
			return made ? ops.setDescription(after, made, description) : after;
		};
	}

	create(draft: TaskDraft, slot?: Slot): Operation | null {
		if (this.isBlank(draft.text)) return null;
		return (doc, today, _settings, boundary) => ops.placeTask(doc, null, draft, today, slot, boundary);
	}

	createSubtask(parent: TaskKey, draft: TaskDraft): Operation | null {
		if (this.isBlank(draft.text)) return null;
		return (doc, today, _settings, boundary) => ops.createSubtask(doc, this.entryOf(doc, parent), draft, today, boundary);
	}

	/** First step: `text` the task's first subtask, the task folded; null for a blank text. */
	firstStep(key: TaskKey, text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc) => ops.firstStep(doc, this.entryOf(doc, key), text);
	}

	/** New last subtasks of the task, in order, the task folded again when it was; null when every text is blank. */
	addSubtasks(key: TaskKey, texts: readonly string[]): Operation | null {
		const typed = texts.filter((text) => !this.isBlank(text));
		if (typed.length === 0) return null;
		return (doc, today) => ops.addSubtasks(doc, this.entryOf(doc, key), typed, today);
	}

	/** Subtask on a folded card: `text` the last subtask of the step it shows, the card still folded; null for a blank text. */
	stepSubtask(key: TaskKey, text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc) => ops.stepSubtask(doc, this.entryOf(doc, key), text);
	}

	/** The task sheet's edit, and where the task stands after it (null before it ran); null for a blank title. */
	edit(key: TaskKey, draft: TaskDraft): { readonly operation: Operation; place(): TaskKey | null } | null {
		if (this.isBlank(draft.text)) return null;
		let place: TaskKey | null = null;
		const operation: Operation = (doc, today, _settings, boundary) => {
			const edited = this.edited(doc, this.entryOf(doc, key), draft, today, boundary);
			place = edited.place;
			return edited.doc;
		};
		return { operation, place: () => place };
	}

	/** `entry` as the draft says, and where it then stands. */
	private edited(doc: TaskDocument, asRead: TaskEntry, draft: TaskDraft, today: LocalDate, boundary: DayBoundary): { readonly doc: TaskDocument; readonly place: TaskKey | null } {
		const { doc: tagged, tags } = EntryTags.tag(doc, [asRead]);
		const entry = tags.find(tagged, 0)!;
		const placed = ops.placeTask(tagged, entry, { ...draft, text: EntryTags.marked(taskTitle(draft.text), 0) }, today, undefined, boundary);
		const written = tags.find(placed, 0);
		const edited = written && draft.description !== undefined ? ops.setDescription(placed, written, draft.description) : placed;
		const moved = tags.find(edited, 0);
		return { doc: tags.untag(edited), place: moved && { section: moved.section, index: moved.index, path: moved.path, raw: "" } };
	}

	/**
	 * `edit` of a task changed elsewhere since `key` was read, so that neither what was typed nor the other edit is lost:
	 * only what the field changed is written, over the task as it now is (`mergedEdit`). A title changed on both sides, or a
	 * title or notes typed for a task that is gone, become a new task at the end of where the task was (a subtask's beside
	 * it), the other one left as it is. `was`: the task as the field opened on it (none: its line alone, as the small line
	 * of a folded card has it). With nothing typed and the task gone it writes nothing.
	 */
	keepTyped(key: TaskKey, draft: TypedDraft, was: TaskItem | null): Operation | null {
		if (this.isBlank(draft.text)) return null;
		return (doc, today, settings, boundary) => {
			const before = parseTaskLine(key.raw, markersOf(settings))?.task;
			if (!before) throw new StaleTaskError();
			const base: EditBase = { task: before, projects: was ? was.projects.map((p) => p.name) : before.projects, description: was?.description ?? null, placement: ops.placementOfTask(key.section, before, today, boundary) };
			const text = taskTitle(draft.text);
			const retitled = text !== before.text;
			const own = this.found(doc, key);
			const entry = own ?? (this.keysById && key.id !== undefined ? doc.byId(key.id) : undefined) ?? movedTask(doc, base, key.path.length > 0);
			if (entry && (own || !retitled || entry.task.text === before.text || entry.task.text === text)) return this.edited(doc, entry, mergedEdit(entry, base, { ...draft, text }, today, boundary), today, boundary).doc;
			const described = draft.description !== undefined && draft.description.trim() !== "";
			if (!retitled && !described) {
				if (draft.labels === undefined && draft.projects === undefined && draft.repeat === undefined && (!draft.placement || ops.samePlacement(draft.placement, base.placement))) return doc;
				throw new StaleTaskError();
			}
			const parent = entry && entry.path.length > 0 ? doc.find(entry.section, entry.index, entry.path.slice(0, -1)) : undefined;
			const anew = { ...draft, text, labels: draft.labels ?? before.labels };
			const made = parent
				? ops.createSubtask(doc, parent, { ...anew, placement: ops.placementOfEntry(parent, today, boundary) }, today, boundary)
				: ops.placeTask(doc, null, { ...anew, placement: draft.placement ?? base.placement, projects: draft.projects ?? base.projects }, today, undefined, boundary);
			const task = described ? made.insertedSince(doc) : undefined;
			return task ? ops.setDescription(made, task, draft.description!) : made;
		};
	}

	/** Whether `edit` writes anything on the snapshot `s`: not for a blank title, nor for the task as it stands and where. */
	editChanges(s: { readonly doc: TaskDocument; readonly today: LocalDate; readonly boundary: DayBoundary }, key: TaskKey, draft: TaskDraft): boolean {
		const edit = this.edit(key, draft);
		return edit !== null && edit.operation(s.doc, s.today, this.settings.get(), s.boundary).serialize() !== s.doc.serialize();
	}

	setStatus(key: TaskKey, status: TaskStatus): Operation {
		return (doc, today) => ops.setStatus(doc, this.entryOf(doc, key), status, today);
	}

	/** A menu's status tile on one task (`ops.pickStatus`): the status it is closed with opens it again. */
	pickStatus(key: TaskKey, status: TaskStatus): Operation {
		return (doc, today) => ops.pickStatus(doc, this.entryOf(doc, key), status, today);
	}

	setDueDate(key: TaskKey, date: LocalDate | null): Operation {
		return (doc) => ops.setDueDate(doc, this.entryOf(doc, key), date);
	}

	/** Each step's labels on its task; `places` gives, after the operation ran, where each task then is (null for one gone). */
	setLabelsAll(steps: readonly { readonly key: TaskKey; readonly labels: readonly string[] }[]): { readonly operation: Operation; places(): readonly (TaskKey | null)[] } {
		let places: readonly (TaskKey | null)[] = [];
		const operation: Operation = (doc) => {
			const { doc: tagged, tags } = EntryTags.tag(doc, steps.map((step) => this.entryOf(doc, step.key)));
			let current = tagged;
			steps.forEach((step, n) => {
				const entry = tags.find(current, n);
				if (entry) current = ops.setLabels(current, entry, step.labels);
			});
			places = steps.map((_, n) => {
				const entry = tags.find(current, n);
				return entry ? { section: entry.section, index: entry.index, path: entry.path, raw: "" } : null;
			});
			return tags.untag(current);
		};
		return { operation, places: () => places };
	}

	/** Each task's projects become `project` alone (null: none); a subtask's line is left alone; a folder: nothing. */
	setProject(keys: readonly TaskKey[], project: string | null): Operation | null {
		if (keys.length === 0) return null;
		return (doc) => (projectWrites.isFolder(doc, project) ? doc : this.rewrite(doc, this.holders(doc, keys), () => (project === null ? [] : [project])));
	}

	/** `name` put last on every task that lacks it (a folder: nothing), or taken off them all when all have it; a subtask's key names its top task. */
	toggleProject(keys: readonly TaskKey[], name: string): Operation | null {
		if (keys.length === 0) return null;
		return (doc) => {
			const holders = this.holders(doc, keys);
			const on = !holders.every((entry) => namesProject(entry.task.projects, name));
			if (on && projectWrites.isFolder(doc, name)) return doc;
			return this.rewrite(doc, holders, (projects) => ops.withProject(projects, name, on));
		};
	}

	/** «New project…»: the project made at the tree's top when it lacks it, and put on every task (`keys` may be none) unless it is a folder. */
	newProject(name: string, keys: readonly TaskKey[]): Operation | null {
		const clean = this.cleanName(name);
		if (clean === null) return null;
		return (doc) => {
			const holders = this.holders(doc, keys);
			const named = projectWrites.addProject(doc, clean, { parent: null, before: null });
			const found = named.projectTree().find(clean)!.node.name;
			if (projectWrites.isFolder(named, found)) return named;
			const moved = holders.map((entry) => named.byId(entry.id)!);
			return this.rewrite(named, moved, (projects) => ops.withProject(projects, found, true));
		};
	}

	/** Cards let go on the tree: each one's `from` gives way to `to` (null: taken off), the others kept; a task's cards in turn; a folder: nothing. */
	dropOnProject(cards: readonly ProjectsDrop[], to: string | null): Operation | null {
		if (cards.length === 0) return null;
		return (doc) => {
			if (projectWrites.isFolder(doc, to)) return doc;
			const changed = new Map<string, { entry: TaskEntry; projects: readonly string[] }>();
			for (const card of cards) {
				const entry = wholeTaskOf(doc, this.entryOf(doc, card.key));
				const projects = changed.get(entry.id)?.projects ?? entry.task.projects;
				changed.set(entry.id, { entry, projects: projectWrites.swappedProjects(projects, card.from, to) });
			}
			return doc.replaceAll([...changed.values()].map(({ entry, projects }) => [entry, { ...entry.task, projects: uniqueNames(projects) }] as const));
		};
	}

	/** A project made at `place` of the tree; null for a name of nothing. */
	createProject(name: string, place: TreePlace): Operation | null {
		const clean = this.cleanName(name);
		if (clean === null) return null;
		return (doc) => projectWrites.addProject(doc, clean, place);
	}

	moveProject(name: string, place: TreePlace): Operation {
		return (doc) => projectWrites.moveProject(doc, name, place);
	}

	/** A project's name as typed, cleaned by the settings' field marks (`cleanProjectName`); null for a name of nothing. */
	cleanName(typed: string): string | null {
		return cleanProjectName(typed, fieldStops(markersOf(this.settings.get())));
	}

	/** Null for a name of nothing. */
	renameProject(from: string, to: string): Operation | null {
		const clean = this.cleanName(to);
		if (clean === null || clean === from) return null;
		return (doc) => projectWrites.renameProject(doc, from, clean);
	}

	deleteProject(name: string): Operation {
		return (doc) => projectWrites.deleteProject(doc, name);
	}

	/** The project made a folder, or a project again (`setProjectFolder`). */
	setProjectFolder(name: string, folder: boolean): Operation {
		return (doc) => projectWrites.setProjectFolder(doc, name, folder);
	}

	setProjectNote(name: string, link: string | null): Operation {
		const note = link === null ? null : link.replace(/^\[\[|\]\]$/g, "").trim() || null;
		return (doc) => projectWrites.setProjectNote(doc, name, note);
	}

	private rewrite(doc: TaskDocument, holders: readonly TaskEntry[], change: (projects: readonly string[]) => readonly string[]): TaskDocument {
		return doc.replaceAll(holders.map((entry) => [entry, { ...entry.task, projects: uniqueNames(change(entry.task.projects)) }] as const));
	}

	/**
	 * Decide later on the whole tasks the keys name that may be put off, each once, in the file's order: until `date`, or
	 * (null) Automatically, each by its own of `draws`, one a key. A day before tomorrow puts nothing off.
	 */
	decideLater(keys: readonly TaskKey[], date: LocalDate | null, draws: readonly number[]): Operation | null {
		if (keys.length === 0) return null;
		return (doc, today) => {
			const wholes = this.holders(doc, keys).filter(canDecideLater).sort((a, b) => doc.lineOf(a) - doc.lineOf(b));
			return wholes.reduce((current, whole, i) => {
				const deferral = date === null ? automaticDeferral(whole.task.decideLater, today, draws[i]) : deferralTo(date, today);
				return deferral ? ops.decideLater(current, current.byId(whole.id)!, deferral) : current;
			}, doc);
		};
	}

	/** The keys of the whole tasks the keys name, each once. */
	wholeKeys(doc: TaskDocument, keys: readonly TaskKey[]): readonly TaskKey[] {
		return this.holders(doc, keys).map(keyOf);
	}

	/** The top tasks the keys name, each once. */
	private holders(doc: TaskDocument, keys: readonly TaskKey[]): TaskEntry[] {
		const seen = new Set<string>();
		return keys.map((key) => wholeTaskOf(doc, this.entryOf(doc, key))).filter((entry) => !seen.has(entry.id) && (seen.add(entry.id), true));
	}

	setReminder(key: TaskKey, reminder: ReminderKind): Operation {
		return (doc) => ops.setReminder(doc, this.entryOf(doc, key), reminder);
	}

	/** The task's slot moved to `minutes` from now, keeping its length. */
	snooze(key: TaskKey, minutes: number): Operation {
		const now = this.clock.now();
		return (doc, today, _settings, boundary) => {
			const entry = this.entryOf(doc, key);
			return ops.setSlot(doc, entry, ops.snoozedSlot(entry.task.slot!, now, minutes), today, boundary);
		};
	}

	setCollapsed(key: TaskKey, collapsed: boolean): Operation {
		return (doc) => ops.setCollapsed(doc, this.entryOf(doc, key), collapsed);
	}

	toggleCollapsed(key: TaskKey): Operation {
		return (doc) => {
			const entry = this.entryOf(doc, key);
			return ops.setCollapsed(doc, entry, !entry.task.collapsed);
		};
	}

	unfoldAbove(key: TaskKey): Operation {
		return (doc) => ops.unfoldAbove(doc, this.entryOf(doc, key));
	}

	setRepeat(key: TaskKey, rule: RepeatRule | null): Operation {
		return (doc, today, _settings, boundary) => ops.setRepeat(doc, this.entryOf(doc, key), rule, today, boundary);
	}

	stop(key: TaskKey): Operation {
		return (doc, today) => ops.stop(doc, this.entryOf(doc, key), today);
	}

	/** The title as typed (`ops.rename`); null for a blank one. */
	rename(key: TaskKey, text: string): Operation | null {
		if (this.isBlank(text)) return null;
		return (doc) => ops.rename(doc, this.entryOf(doc, key), text);
	}

	/** Whether `rename` writes anything on `doc`: not for a blank text, nor for the task's own title and marks. */
	renameChanges(doc: TaskDocument, key: TaskKey, text: string): boolean {
		return !this.isBlank(text) && ops.rename(doc, this.entryOf(doc, key), text) !== doc;
	}

	/** The circle of a task: done when it is open in the file, else open again. */
	toggleDone(key: TaskKey): Operation {
		return (doc, today) => ops.toggleDone(doc, this.entryOf(doc, key), today);
	}

	setDescription(key: TaskKey, markdown: string): Operation {
		return (doc) => ops.setDescription(doc, this.entryOf(doc, key), markdown);
	}

	/** A context line added at the end of an open task's description: `editDescription`'s context case. */
	addContext(key: TaskKey, text: string): Operation {
		return this.editDescription(key, { kind: "context", text });
	}

	/** The description edited by kind (`ops.editDescription`); a point, a context line or the trace only on an open task, a closed one refuses them. */
	editDescription(key: TaskKey, edit: DescriptionEdit): Operation {
		return (doc) => {
			const entry = this.entryOf(doc, key);
			if (edit.kind !== "own" && !isOpen(entry.task.status)) throw new Error("the task is closed");
			return ops.editDescription(doc, entry, edit);
		};
	}

	remove(key: TaskKey): Operation {
		return (doc) => ops.remove(doc, this.entryOf(doc, key));
	}

	moveBefore(key: TaskKey, before: TaskKey | null, date: LocalDate): Operation {
		return (doc, today) => ops.moveBefore(doc, this.entryOf(doc, key), before ? this.entryOf(doc, before) : null, date, today);
	}

	nest(key: TaskKey, parent: TaskKey, before: TaskKey | null): Operation {
		return (doc) => ops.nest(doc, this.entryOf(doc, key), this.entryOf(doc, parent), before ? this.entryOf(doc, before) : null);
	}

	setSlot(key: TaskKey, slot: Slot): Operation {
		return (doc, today, _settings, boundary) => ops.setSlot(doc, this.entryOf(doc, key), slot, today, boundary);
	}

	clearSlot(key: TaskKey, place?: { readonly before: TaskKey | null; readonly date: LocalDate }): Operation {
		return (doc, today) => {
			const entry = this.entryOf(doc, key);
			const before = place?.before ? this.entryOf(doc, place.before) : null;
			const cleared = ops.clearSlot(doc, entry);
			return place ? ops.moveBefore(cleared, cleared.tasks(entry.section)[entry.index], before && cleared.tasks(before.section)[before.index], place.date, today) : cleared;
		};
	}

	moveToList(key: TaskKey, date: LocalDate): Operation {
		return (doc, today) => ops.moveToList(doc, this.entryOf(doc, key), date, today);
	}

	moveToSoon(key: TaskKey, date: LocalDate): Operation {
		return (doc, today) => ops.moveToSoon(doc, this.entryOf(doc, key), date, today);
	}

	postpone(key: TaskKey, date: LocalDate): Operation {
		return (doc, today) => ops.postpone(doc, this.entryOf(doc, key), date, today);
	}

	moveToEnd(key: TaskKey, section: EndList): Operation {
		return (doc) => ops.moveToEnd(doc, this.entryOf(doc, key), section);
	}

	moveToGroup(key: TaskKey, list: GroupedList, group: GroupName, before: TaskKey | null, date?: LocalDate): Operation {
		return (doc, today, _settings, boundary) => {
			const at = this.realPlace(doc, { list, group, before, date }, today, boundary);
			return ops.moveToGroup(doc, this.entryOf(doc, key), list, at.group, at.before, today, date ?? null);
		};
	}

	createGroup(key: TaskKey, list: GroupedList, name: string, date?: LocalDate): Operation | null {
		if (blankName(name) || name === DECIDE_LATER_GROUP) return null;
		return (doc, today, settings) => ops.createGroup(doc, this.entryOf(doc, key), list, name, settings.groups, today, date ?? null);
	}

	/** Null for Decide later, which stands last whatever moves; a section put before it goes last. */
	moveGroup(list: GroupedList, group: GroupName, asked: GroupPlace): Operation | null {
		if (group === DECIDE_LATER_GROUP) return null;
		const place = asked !== "end" && asked.before === DECIDE_LATER_GROUP ? "end" : asked;
		return (doc) => {
			const own = this.listOfGroup(doc, list, group);
			if (place !== "end" && ops.groupIndex(doc, own, place.before) < 0) throw new StaleTaskError();
			return ops.moveGroupTo(doc, own, group, place);
		};
	}

	/** Null for a blank name, the section's own, or Decide later's section: nothing to write. */
	renameGroup(list: GroupedList, group: string, name: string, day?: LocalDate): Operation | null {
		if (blankName(name) || name.trim() === group || group === DECIDE_LATER_GROUP) return null;
		return (doc, today, settings, boundary) =>
			this.listsOfGroup(doc, list, group, day, today, boundary).reduce((d, part) => ops.renameGroup(d, part, group, name, settings.groups.ungrouped), doc);
	}

	/** Null for Decide later, which is no section of the file. */
	removeGroup(list: GroupedList, group: string, day?: LocalDate): Operation | null {
		if (group === DECIDE_LATER_GROUP) return null;
		return (doc, today, _settings, boundary) => this.listsOfGroup(doc, list, group, day, today, boundary).reduce((d, part) => ops.removeGroup(d, part, group), doc);
	}

	/**
	 * The lists whose section `group` a column shows as one: the one `listOfGroup` finds; in the column of a later `day` with
	 * Soon split, the far part's too when the day shows a task of it (#194).
	 */
	private listsOfGroup(doc: TaskDocument, list: GroupedList, group: string, day: LocalDate | undefined, today: LocalDate, boundary: DayBoundary): readonly GroupedList[] {
		const own = this.listOfGroup(doc, list, group);
		if (own !== "soonNear" || day === undefined || day <= today) return [own];
		const far = dayList(doc, day, today, boundary).some((entry) => entry.section === "soonFar" && entry.group === group);
		return far ? [own, "soonFar"] : [own];
	}

	/**
	 * A new section `name` at `place`, and the list it goes in; null when the name can't make one there.
	 */
	createSection(name: string, place: SectionPlace): { readonly operation: Operation; readonly list: GroupedList; readonly group: string } | null {
		const group = name.trim();
		const today = this.today();
		const column = columnOfPlace(place, today);
		const list = columnList(column, today, this.settings.get().soonSplit ? "soonNear" : "soon");
		if (list === null || group === "" || group === this.settings.get().groups.ungrouped || group === place.group) return null;
		const operation: Operation = (doc, today, settings, boundary) => {
			const at = this.realPlace(doc, { list, group: place.group, before: place.before, date: column.kind === "day" ? column.date : null }, today, boundary);
			const { before } = at;
			const shown = columnGroups(doc, column, today, boundary).find((g) => g.name === at.group)?.entries ?? [];
			if (before && !shown.some((e) => e.section === before.section && e.index === before.index && e.path.length === 0)) throw new StaleTaskError();
			return ops.createSection(doc, column, at.group, before, group, settings.groups, today, boundary);
		};
		return { operation, list, group };
	}

	/** The steps in the file's order, each on its task wherever the earlier ones took it; a move under a task moved too goes along with it. */
	applyAll(steps: readonly TaskStep[]): Operation | null {
		if (steps.length === 0) return null;
		return (doc, today, settings, boundary) => {
			const fresh = (key: TaskKey | null) => (key === null ? null : this.freshKey(doc, key));
			const now = steps.map((step) => ({ key: fresh(step.key)!, change: freshChange(step.change, fresh) }));
			const named: TaskKey[] = [];
			const tagOf = (key: TaskKey): number => {
				const at = named.findIndex((k) => sameKey(k, key));
				return at >= 0 ? at : named.push(key) - 1;
			};
			const lineOf = (key: TaskKey) => doc.lineOf(this.entryOf(doc, key));
			const plan = now
				.filter((step) => !(MOVES.has(step.change.kind) && now.some((other) => MOVES.has(other.change.kind) && isUnder(step.key, other.key))))
				.sort((a, b) => lineOf(a.key) - lineOf(b.key))
				.map((step) => ({ change: step.change, own: tagOf(step.key), refs: refsOf(step.change).map((ref) => (ref === null ? null : tagOf(ref))) }));
			const { doc: tagged, tags } = EntryTags.tag(doc, named.map((key) => this.entryOf(doc, key)));
			let current = tagged;
			for (const { change, own, refs } of plan) {
				const entry = tags.find(current, own);
				if (!entry) continue;
				const [first, second] = refs.map((ref) => (ref === null ? null : tags.find(current, ref)));
				current = this.step(current, entry, change, first ?? null, second ?? null, today, settings, boundary);
			}
			return tags.untag(current);
		};
	}

	/** One step of `applyAll`; `first` and `second` are the tasks its change names, in the order `refsOf` gives them. */
	private step(doc: TaskDocument, entry: TaskEntry, change: TaskChange, first: TaskEntry | null, second: TaskEntry | null, today: LocalDate, settings: TaskCalendarSettings, boundary: DayBoundary): TaskDocument {
		switch (change.kind) {
			case "status":
				return ops.setStatus(doc, entry, change.status, today);
			case "labels":
				return ops.setLabels(doc, entry, change.labels);
			case "project":
				return projectWrites.isFolder(doc, change.project) ? doc : ops.setProjects(doc, entry, change.project === null ? [] : [change.project]);
			case "reorder":
				return ops.reorder(doc, entry, change.group, first);
			case "swapProject": {
				if (projectWrites.isFolder(doc, change.to)) return doc;
				const holder = wholeTaskOf(doc, entry);
				return doc.replace(holder, { ...holder.task, projects: projectWrites.swappedProjects(holder.task.projects, change.from, change.to) });
			}
			case "dueDate":
				return ops.setDueDate(doc, entry, change.date);
			case "postpone":
				return ops.postpone(doc, entry, change.date, today);
			case "remove":
				return ops.remove(doc, entry);
			case "stop":
				return ops.stop(doc, entry, today);
			case "moveBefore":
				return ops.moveBefore(doc, entry, first, change.date, today);
			case "moveToList":
				return ops.moveToList(doc, entry, change.date, today);
			case "moveToSoon":
				return ops.moveToSoon(doc, entry, change.date, today);
			case "moveToEnd":
				return ops.moveToEnd(doc, entry, change.section);
			case "moveToGroup": {
				const at = this.realPlace(doc, { list: change.list, group: change.group, before: null, date: change.date }, today, boundary);
				return ops.moveToGroup(doc, entry, change.list, at.group, change.group === at.group && first?.task.decideLater === null ? first : null, today, change.date ?? null);
			}
			case "createGroup":
				return blankName(change.name) || change.name === DECIDE_LATER_GROUP ? doc : ops.createGroup(doc, entry, change.list, change.name, settings.groups, today, change.date ?? null);
			case "nest":
				return first ? ops.nest(doc, entry, first, second) : doc;
			case "place":
				return ops.sendTo(doc, entry, change.placement, today, boundary);
			case "repeat":
				return ops.setRepeat(doc, entry, change.rule, today, boundary);
		}
	}

	private resolve(doc: TaskDocument, place: NewTaskPlace, today: LocalDate, boundary: DayBoundary): ops.CreatePlace {
		const before = (key: TaskKey | null) => (key ? this.entryOf(doc, key) : null);
		switch (place.kind) {
			case "list":
				return { kind: "list", list: place.list, ...this.realPlace(doc, place, today, boundary), date: place.date ?? null };
			case "day": {
				const { list, date } = dayColumn(place.date, today, doc.daySoon());
				return { kind: "list", list, ...this.realPlace(doc, { list, group: place.group, before: place.before, date: place.date }, today, boundary), date };
			}
			case "subtask":
				return { kind: "subtask", parent: this.entryOf(doc, place.parent), before: before(place.before) };
			case "slot":
				return place;
			case "projects":
				throw new StaleTaskError();
		}
	}

	/**
	 * A written document with its projects in its tree: when the file as read still awaited the move to projects (old
	 * fields, the result mark, or no `## Projects`), the move first, whatever the write did; then every project a task names.
	 * While the host's notes are not complete, a file that awaits the move is written without either: the move comes
	 * once they are.
	 */
	private projected(before: TaskDocument, after: TaskDocument, settings: TaskCalendarSettings): TaskDocument {
		const notes = this.legacy.list();
		const mark = settings.resultMark;
		if (!this.legacy.ready()) return projectWrites.awaitsMove(after, notes, mark) ? after : projectWrites.withTasksInTree(after);
		const moved = projectWrites.awaitsMove(before, notes, mark) ? projectWrites.movedToProjects(after, notes, mark) : after;
		return projectWrites.withTasksInTree(moved);
	}

	private written(doc: TaskDocument, operation: Operation, at: Moment, writes = true): TextChange {
		const { settings, today, boundary } = at;
		const changed = operation(doc, today, settings, boundary);
		const projected = changed === doc ? changed : this.projected(doc, changed, settings);
		const after = normalize(projected, today, boundary, ops.usablePresets(settings.groups.presets));
		const text = after.serialize();
		if (writes) this.identity?.wrote(text, after);
		return { text, before: doc, after };
	}
}
