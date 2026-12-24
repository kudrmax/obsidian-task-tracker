import { DayBoundary, MIN_SLOT_MINUTES } from "./DayBoundary";
import { type DescriptionEdit, descriptionMarkdown, editedDescription, withContext } from "./description";
import { placementOfDay } from "./Days";
import { localDateOf } from "./LocalDate";
import type { GroupSettings } from "./Groups";
import type { EndList, GroupedList, GroupPlace } from "./Lists";
import type { Placement, TaskDraft } from "./Placement";
import { type Column, columnGroups, columnList } from "./queries";
import { nextStep } from "./NextStep";
import { namesProject, projectKey, uniqueNames } from "./Project";
import { isFolder } from "./ProjectWrites";
import { Repeat, type RepeatRule } from "./Repeat";
import { closedOnFor, DEFAULT_REMINDER, isOpen, isSoon, STATUS_CHARS, type GroupName, type LocalDate, type ReminderKind, type SectionKey, type Slot, type Task, type TaskStatus } from "./Task";
import { taskTitle } from "./TaskTitle";
import type { Deferral } from "./decideLater";
import { wholeTaskOf } from "./wholeTask";
import { type InsertPosition, type TaskDocument, type TaskEntry, type TaskGroup, ungroupedIndex } from "./TaskDocument";

const HOUR_MINUTES = 60;
const MINUTE_MS = 60_000;

export function newTask(text: string, patch: Partial<Task> = {}): Task {
	return { status: "todo", statusChar: STATUS_CHARS.todo, text: taskTitle(text), dueDate: null, slot: null, reminder: DEFAULT_REMINDER, repeat: null, labels: [], projects: [], collapsed: false, decideLater: null, closedOn: null, children: [], ...patch };
}

/** The day a task is set for: its due date, else its slot's day. */
export function dayOf(task: Task, boundary: DayBoundary): LocalDate | null {
	return task.dueDate ?? (task.slot ? boundary.dayOfSlot(task.slot) : null);
}

/** The lists whose tasks have neither a due date nor a slot: Inbox, not sorted yet, and Backlog, put off to some day. */
export function isUndated(section: SectionKey): section is "inbox" | "backlog" {
	return section === "inbox" || section === "backlog";
}

/** The list a task of `date` is written in: Now for today, else Soon (split, the near part). */
function listSection(doc: TaskDocument, date: LocalDate, today: LocalDate): SectionKey {
	return date === today ? "now" : doc.datedSoon();
}

function patch(doc: TaskDocument, entry: TaskEntry, changes: Partial<Task>): TaskDocument {
	return doc.replace(entry, { ...entry.task, ...changes });
}

function sameEntryIn(doc: TaskDocument, entry: TaskEntry): TaskEntry {
	return doc.find(entry.section, entry.index, entry.path)!;
}

function samePlace(a: TaskEntry, b: TaskEntry): boolean {
	return a.section === b.section && a.index === b.index && a.path.length === b.path.length && a.path.every((i, k) => b.path[k] === i);
}

type EntryOperation<A extends unknown[]> = (doc: TaskDocument, entry: TaskEntry, ...rest: A) => TaskDocument;

/**
 * A subtask that goes to another column or the timeline leaves its task first: it becomes the last task of that task's
 * section. A closed one goes nowhere: it stays under its task (#205).
 */
function leavingItsTask<A extends unknown[]>(operation: EntryOperation<A>): EntryOperation<A> {
	return (doc, entry, ...rest) => {
		if (entry.path.length === 0) return operation(doc, entry, ...rest);
		if (!isOpen(entry.task.status)) return doc;
		const moved = doc.moveEntry(entry, entry.section, "end");
		const ungrouped = moved.groups(entry.section)[ungroupedIndex(moved.groups(entry.section))].entries;
		return operation(moved, ungrouped[ungrouped.length - 1], ...rest);
	};
}

/**
 * Placing a task takes it out of Decide later: its marker goes first, then `operation` runs, so one that finds the task
 * already there still leaves it a plain task. The one spot that ends the state; every operation that places a task (its
 * list, section, day, time or parent) or gives it a rule is exported through it.
 */
function placing<A extends unknown[]>(operation: EntryOperation<A>): EntryOperation<A> {
	return (doc, entry, ...rest) => {
		if (entry.task.decideLater === null) return operation(doc, entry, ...rest);
		const plain = patch(doc, entry, { decideLater: null });
		return operation(plain, sameEntryIn(plain, entry), ...rest);
	};
}

/** Now is today: a task put into it takes today's due date. */
function moveInto(doc: TaskDocument, entry: TaskEntry, section: SectionKey, index: number | "end", today: LocalDate): TaskDocument {
	if (section !== "now" || entry.task.dueDate === today) return doc.moveEntry(entry, section, index);
	const dated = patch(doc, entry, { dueDate: today });
	return dated.moveEntry(sameEntryIn(dated, entry), section, index);
}

export function createInList(doc: TaskDocument, date: LocalDate, today: LocalDate, text: string): TaskDocument {
	return doc.insert(listSection(doc, date, today), "end", newTask(text, { dueDate: date }));
}

/** The end of Soon; split, of its near part. */
export function createInSoon(doc: TaskDocument, text: string): TaskDocument {
	return doc.insert(doc.datedSoon(), "end", newTask(text));
}

function createInSlot(doc: TaskDocument, slot: Slot, text: string, marks: { readonly labels: readonly string[]; readonly projects?: readonly string[] }, today: LocalDate, boundary: DayBoundary): TaskDocument {
	const clamped = boundary.clamp(slot, MIN_SLOT_MINUTES);
	return doc.insert(listSection(doc, boundary.dayOfSlot(clamped), today), "end", newTask(text, { slot: clamped, ...marks }));
}

export function createAtTime(
	doc: TaskDocument,
	date: LocalDate,
	today: LocalDate,
	start: number,
	text: string,
	boundary = DayBoundary.MIDNIGHT,
): TaskDocument {
	return createInSlot(doc, { date, start, end: null }, text, { labels: [] }, today, boundary);
}

/**
 * The status, and the day it closed on: today when it closes, none when it opens again. A task opened out of Done, by
 * whatever status, goes to the end of Inbox, and from there by its date as every task does (Soon, or today's Now): no
 * list shows an open task of Done. A subtask opens where it stands, under its task.
 */
export function setStatus(doc: TaskDocument, entry: TaskEntry, status: TaskStatus, today: LocalDate): TaskDocument {
	const written = withStatus(doc, entry, status, today);
	const leaves = entry.section === "done" && entry.path.length === 0 && isOpen(status);
	return leaves ? written.moveEntry(sameEntryIn(written, entry), "inbox", "end") : written;
}

function withStatus(doc: TaskDocument, entry: TaskEntry, status: TaskStatus, today: LocalDate): TaskDocument {
	return patch(doc, entry, { status, statusChar: STATUS_CHARS[status], closedOn: closedOnFor(entry.task, status, today) });
}

/**
 * The status a menu's tile picks: the status the task is closed with already opens it again (Done on a done task, Won't do
 * on one given up).
 */
export function pickStatus(doc: TaskDocument, entry: TaskEntry, status: TaskStatus, today: LocalDate): TaskDocument {
	return setStatus(doc, entry, !isOpen(status) && entry.task.status === status ? "todo" : status, today);
}

/** A schedule of every few units counts from `date`; any other rule as it is. */
function anchoredRepeat(rule: RepeatRule, date: LocalDate): Repeat {
	return Repeat.of(Repeat.anchored(rule, date));
}

/**
 * Spec §3.5: sets or replaces the rule; a schedule on an undated task gives it `first(today)` and anchors there; on a dated
 * task anchors at its due date, else its slot's day. After done leaves an undated task without a date. Null takes the rule away.
 * A subtask's is set on its whole task.
 */
export function setRepeat(doc: TaskDocument, entry: TaskEntry, rule: RepeatRule | null, today: LocalDate, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	const whole = wholeTaskOf(doc, entry);
	return rule === null ? patch(doc, whole, { repeat: null }) : repeatBy(doc, whole, rule, today, boundary);
}

const repeatBy = placing((doc: TaskDocument, entry: TaskEntry, rule: RepeatRule, today: LocalDate, boundary: DayBoundary) => doc.replace(entry, repeated(entry.task, rule, today, boundary)));

/** The task with the rule set as `setRepeat` sets it. */
function repeated(task: Task, rule: RepeatRule | null, today: LocalDate, boundary: DayBoundary): Task {
	if (rule === null) return { ...task, repeat: null };
	const day = dayOf(task, boundary);
	if (day !== null) return { ...task, repeat: anchoredRepeat(rule, day) };
	const first = rule.kind === "schedule" ? Repeat.of({ ...rule, every: 1, from: null }).first(today) : null;
	if (first === null) return { ...task, repeat: Repeat.of(rule) };
	return { ...task, repeat: anchoredRepeat(rule, first), dueDate: first };
}

/** The task with `rule` set when there is one. */
function withRepeat(task: Task, rule: RepeatRule | null | undefined, today: LocalDate, boundary: DayBoundary): Task {
	return rule ? repeated(task, rule, today, boundary) : task;
}

/** The draft's rule on the task: none in the draft leaves the task's own. */
function withDraftRepeat(task: Task, draft: TaskDraft, today: LocalDate, boundary: DayBoundary): Task {
	return draft.repeat === undefined ? task : repeated(task, draft.repeat, today, boundary);
}

/** Spec §3.4 Stop: the field goes, the task is done; no copy. */
export function stop(doc: TaskDocument, entry: TaskEntry, today: LocalDate): TaskDocument {
	return patch(doc, entry, { repeat: null, status: "done", statusChar: STATUS_CHARS.done, closedOn: closedOnFor(entry.task, "done", today) });
}

/**
 * Decide later: the task waits for the deferral's day and nothing else, its time and reminder gone, last among the tasks
 * outside any section where dated tasks wait. It always moves there, whatever list or section it stood in.
 */
export function decideLater(doc: TaskDocument, entry: TaskEntry, { date, interval }: Deferral): TaskDocument {
	const deferred = patch(doc, entry, { dueDate: date, slot: null, reminder: DEFAULT_REMINDER, decideLater: interval });
	return deferred.moveEntry(sameEntryIn(deferred, entry), deferred.datedSoon(), "end");
}

function dueOn(doc: TaskDocument, entry: TaskEntry, date: LocalDate | null): TaskDocument {
	return patch(doc, entry, { dueDate: date });
}

/** The task's labels become `labels`. */
export function setLabels(doc: TaskDocument, entry: TaskEntry, labels: readonly string[]): TaskDocument {
	return patch(doc, entry, { labels });
}

/** The task's projects, by name, in order. A subtask's are its parent's: its line is left alone. */
export function setProjects(doc: TaskDocument, entry: TaskEntry, projects: readonly string[]): TaskDocument {
	if (entry.path.length > 0) return doc;
	return patch(doc, entry, { projects: uniqueNames(projects) });
}

/** The task's projects with `name` added last, or taken off when `on` is false. */
export function withProject(projects: readonly string[], name: string, on: boolean): readonly string[] {
	const others = projects.filter((p) => projectKey(p) !== projectKey(name));
	return on ? [...others, ...(namesProject(projects, name) ? [projects.find((p) => projectKey(p) === projectKey(name))!] : [name])] : others;
}

export function setReminder(doc: TaskDocument, entry: TaskEntry, reminder: ReminderKind): TaskDocument {
	return patch(doc, entry, { reminder });
}

/**
 * The title as typed: on one line, trimmed, the task's labels kept. The same title gives this very document: nothing to write.
 */
export function rename(doc: TaskDocument, entry: TaskEntry, text: string): TaskDocument {
	return patch(doc, entry, typed(text, entry.task.labels));
}

/** The circle of a task: an open one is ticked done, a done or given-up one is open again. */
export function toggleDone(doc: TaskDocument, entry: TaskEntry, today: LocalDate): TaskDocument {
	return setStatus(doc, entry, isOpen(entry.task.status) ? "done" : "todo", today);
}

/** The description from Markdown: see `TaskDocument.setDescription`. */
export function setDescription(doc: TaskDocument, entry: TaskEntry, markdown: string): TaskDocument {
	return doc.setDescription(entry, markdown);
}

/**
 * The task's description edited by kind (`editedDescription`), written back as the screen writes it (`setDescription`):
 * an edit that changes nothing writes nothing.
 */
export function editDescription(doc: TaskDocument, entry: TaskEntry, edit: DescriptionEdit): TaskDocument {
	const markdown = descriptionMarkdown(entry);
	const edited = editedDescription(markdown, edit);
	return edited === markdown ? doc : doc.setDescription(entry, edited ?? "");
}

/** The task's description with a context line about it added at the end: see `withContext`; a blank text writes nothing. */
export function addContext(doc: TaskDocument, entry: TaskEntry, text: string): TaskDocument {
	const markdown = withContext(descriptionMarkdown(entry), text);
	return markdown === null ? doc : doc.setDescription(entry, markdown);
}

export function remove(doc: TaskDocument, entry: TaskEntry): TaskDocument {
	return doc.removeEntry(entry);
}

function putBefore(
	doc: TaskDocument,
	entry: TaskEntry,
	before: TaskEntry | null,
	date: LocalDate,
	today: LocalDate,
): TaskDocument {
	if (before === null) return moveInto(doc, entry, listSection(doc, date, today), "end", today);
	if (samePlace(before, entry)) return doc;
	return moveInto(doc, entry, before.section, before.index, today);
}

/** A task with an open subtask may fold its subtasks away; one without has nothing to fold. */
export function hasOpenSubtask(entry: TaskEntry): boolean {
	return entry.subtasks.some((sub) => isOpen(sub.task.status));
}

/** Folds the task's subtasks away, or shows them again; a task without an open subtask stays as it is. */
export function setCollapsed(doc: TaskDocument, entry: TaskEntry, collapsed: boolean): TaskDocument {
	if (collapsed && !hasOpenSubtask(entry)) return doc;
	return patch(doc, entry, { collapsed });
}

/** The tasks the entry sits under show their subtasks, so its card stands on the screen. */
export function unfoldAbove(doc: TaskDocument, entry: TaskEntry): TaskDocument {
	const folded = entry.path.map((_, depth) => doc.find(entry.section, entry.index, entry.path.slice(0, depth))!).filter((above) => above.task.collapsed);
	return doc.replaceAll(folded.map((above) => [above, { ...above.task, collapsed: false }] as const));
}

/**
 * `operation` on the document with `parent` showing its subtasks: a task given a new subtask unfolds, so the subtask is
 * seen. Opening the parent rewrites its line alone, so the entries keep their places.
 */
function intoUnfolded(doc: TaskDocument, parent: TaskEntry, operation: (doc: TaskDocument, same: (entry: TaskEntry) => TaskEntry) => TaskDocument): TaskDocument {
	if (!parent.task.collapsed) return operation(doc, (entry) => entry);
	const opened = patch(doc, parent, { collapsed: false });
	return operation(opened, (entry) => sameEntryIn(opened, entry));
}

/** Under `parent`, right before its subtask `before` or last, with all the entry's own subtasks. A subtask repeats by no rule of its own: the task's goes. */
function putUnder(doc: TaskDocument, entry: TaskEntry, parent: TaskEntry, before: TaskEntry | null): TaskDocument {
	if (before && samePlace(before, entry)) return doc;
	const once = patch(doc, entry, { repeat: null });
	const now = (e: TaskEntry) => sameEntryIn(once, e);
	return intoUnfolded(once, now(parent), (d, same) => d.nestEntry(same(now(entry)), same(now(parent)), before && same(now(before))));
}

/** The due date a subtask takes from the sheet: none for the place it would have anyway, today's for Now, the day for Date. */
function subtaskDueDate(placement: Placement, inherited: Placement, today: LocalDate): LocalDate | null {
	if (samePlacement(placement, inherited)) return null;
	if (placement.kind === "now") return today;
	return placement.kind === "date" ? placement.date : null;
}

export function createSubtask(doc: TaskDocument, parent: TaskEntry, draft: TaskDraft, today: LocalDate, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	const dueDate = subtaskDueDate(draft.placement, placementOfEntry(parent, today, boundary), today);
	const { text, ...marks } = typed(draft.text, draft.labels ?? []);
	const task = newTask(text, { dueDate, ...marks });
	return intoUnfolded(doc, parent, (d, same) => d.insertUnder(same(parent), task));
}

/**
 * The task's first step: `text`, typed as a new task is, becomes its first subtask, before every one it has, done ones
 * too, and the task folds so its card shows that step. A subtask's projects are its parent's: the step takes none.
 */
export function firstStep(doc: TaskDocument, entry: TaskEntry, typedText: string): TaskDocument {
	const { text, ...marks } = typed(typedText, []);
	const inserted = doc.insertUnder(entry, newTask(text, marks), entry.subtasks[0] ?? null);
	const task = sameEntryIn(inserted, entry);
	return patch(inserted, task, { collapsed: true });
}

/**
 * New last subtasks of `entry`, in order, as the task sheet's Add subtask writes each (no due date of their own); a task
 * that was folded is folded again after the last, so its card still shows its next step. Blank texts are left out.
 */
export function addSubtasks(doc: TaskDocument, entry: TaskEntry, texts: readonly string[], today: LocalDate): TaskDocument {
	let d = doc;
	for (const text of texts) d = createSubtask(d, sameEntryIn(d, entry), { text, placement: { kind: "inbox" } }, today);
	return entry.task.collapsed && d !== doc ? setCollapsed(d, sameEntryIn(d, entry), true) : d;
}

/**
 * A step under the step a folded task's card shows (Max, issue #71): `text`, typed as a new task is, becomes the last
 * subtask of `entry`'s next step, so the card stays folded and shows it. Nothing is folded or unfolded. `doc` itself
 * when `entry` shows no step (not folded, or nothing open under it).
 */
export function stepSubtask(doc: TaskDocument, entry: TaskEntry, typedText: string): TaskDocument {
	const step = entry.task.collapsed ? nextStep(entry) : null;
	if (!step) return doc;
	const { text, ...marks } = typed(typedText, []);
	return doc.insertUnder(step, newTask(text, marks));
}

function placeOnTimeline(doc: TaskDocument, entry: TaskEntry, slot: Slot, today: LocalDate, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	const clamped = boundary.clamp(slot, MIN_SLOT_MINUTES);
	if (boundary.dayOfSlot(clamped) === today || entry.section !== "now") return patch(doc, entry, { slot: clamped });
	const slotted = patch(doc, entry, { slot: clamped, dueDate: entry.task.dueDate === today ? null : entry.task.dueDate });
	return slotted.moveEntry(sameEntryIn(slotted, entry), doc.datedSoon(), "end");
}

export function clearSlot(doc: TaskDocument, entry: TaskEntry): TaskDocument {
	return patch(doc, entry, { slot: null });
}

/** `slot` moved to start `minutes` from `now`, as long as it was: a reminder put off on the phone. */
export function snoozedSlot(slot: Slot, now: Date, minutes: number): Slot {
	const at = new Date(now.getTime() + minutes * MINUTE_MS);
	const start = at.getHours() * HOUR_MINUTES + at.getMinutes();
	return { date: localDateOf(at), start, end: slot.end === null ? null : start + (slot.end - slot.start) };
}

function toList(doc: TaskDocument, entry: TaskEntry, date: LocalDate, today: LocalDate): TaskDocument {
	return date === today ? moveInto(doc, entry, "now", "end", today) : dueOn(doc, entry, date);
}

/**
 * Where a task of `section` is placed: on its time's day when it stands on the calendar, else on its due date, else in
 * its list. Today is the Now tile: Now is today.
 */
export function placementOfTask(section: SectionKey, task: Pick<Task, "slot" | "dueDate">, today: LocalDate, boundary: DayBoundary): Placement {
	const day = task.slot ? boundary.dayOfSlot(task.slot) : task.dueDate;
	if (day !== null) return placementOfDay(day, today);
	return section === "inbox" || section === "backlog" || isSoon(section) ? { kind: section } : { kind: "now" };
}

export function placementOfEntry(entry: TaskEntry, today: LocalDate, boundary = DayBoundary.MIDNIGHT): Placement {
	return placementOfTask(entry.section, entry.task, today, boundary);
}

/** The same place: the same kind, and for a date the same day. */
export function samePlacement(a: Placement, b: Placement): boolean {
	return a.kind === b.kind && (a.kind !== "date" || b.kind !== "date" || a.date === b.date);
}

/**
 * The list and due date a placement writes. Soon split: Soon is its near part; a part named with Soon whole is Soon; a
 * later date goes to the near part, unless the task (`from`) is in the far one.
 */
function placementTarget(doc: TaskDocument, placement: Placement, today: LocalDate, from: SectionKey | null): { section: SectionKey; dueDate: LocalDate | null } {
	switch (placement.kind) {
		case "inbox":
		case "backlog":
			return { section: placement.kind, dueDate: null };
		case "soon":
			return { section: doc.datedSoon(), dueDate: null };
		case "soonFar":
		case "soonNear":
			return { section: doc.soonSplit() ? placement.kind : "soon", dueDate: null };
		case "now":
			return { section: "now", dueDate: today };
		case "date":
			return { section: placement.date <= today ? "now" : doc.datedSoon(from), dueDate: placement.date };
	}
}

/** A new task as the draft says, or the task's edit: one placed elsewhere loses its time (`draftedTask`). Inbox and Backlog hold no time. */
export function placeTask(doc: TaskDocument, entry: TaskEntry | null, draft: TaskDraft, today: LocalDate, slot?: Slot, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	const { section, dueDate } = placementTarget(doc, draft.placement, today, entry?.section ?? null);
	const unsorted = isUndated(section);
	if (entry === null) {
		const { text, ...marks } = typed(draft.text, draft.labels ?? []);
		return doc.insert(section, "end", withDraftRepeat(newTask(text, { dueDate, slot: unsorted ? null : (slot ?? null), ...marks, projects: draftProjects(doc, draft, []) ?? [] }), draft, today, boundary));
	}
	if (entry.path.length > 0) return placeSubtask(doc, entry, draft, today, boundary);
	const same = samePlacement(placementOfEntry(entry, today, boundary), draft.placement);
	return (same && !draft.repeat ? draftedTask : placing(draftedTask))(doc, entry, draft, today, boundary);
}

/** The task as the draft says, its marks and its place; the place it has already moves nothing, another one takes its time off. */
function draftedTask(doc: TaskDocument, entry: TaskEntry, draft: TaskDraft, today: LocalDate, boundary: DayBoundary): TaskDocument {
	const { section, dueDate } = placementTarget(doc, draft.placement, today, entry.section);
	const same = samePlacement(placementOfEntry(entry, today, boundary), draft.placement);
	const changed = { ...entry.task, ...draftMarks(entry.task, draft), ...(same ? {} : { dueDate, slot: null }), ...(draftProjects(doc, draft, entry.task.projects) !== undefined && { projects: draftProjects(doc, draft, entry.task.projects)! }) };
	const edited = doc.replace(entry, withDraftRepeat(changed, draft, today, boundary));
	if (same || entry.section === section) return edited;
	return edited.moveEntry(sameEntryIn(edited, entry), section, "end");
}

/**
 * The task sent to `placement` as it is, its marks kept, as the field's place button sends a renamed one: a list's end, its
 * due date and time gone; Now or a day by its due date, the time gone too. The place it stands in already changes
 * nothing: a task on today's calendar stays there for Now. A subtask stands under its task: it stays.
 */
function toPlacement(doc: TaskDocument, entry: TaskEntry, placement: Placement, today: LocalDate, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	if (entry.path.length > 0 || samePlacement(placementOfEntry(entry, today, boundary), placement)) return doc;
	const { section, dueDate } = placementTarget(doc, placement, today, entry.section);
	const edited = doc.replace(entry, { ...entry.task, dueDate, slot: null });
	return entry.section === section ? edited : edited.moveEntry(sameEntryIn(edited, entry), section, "end");
}

/** A subtask stays under its task: another placement only gives it a due date of its own, or takes it away. The draft's repeat is not a subtask's to take. */
function placeSubtask(doc: TaskDocument, entry: TaskEntry, draft: TaskDraft, today: LocalDate, boundary: DayBoundary): TaskDocument {
	const current = placementOfEntry(entry, today, boundary);
	const placed = samePlacement(current, draft.placement) ? {} : { dueDate: subtaskDueDate(draft.placement, current, today), slot: null };
	return doc.replace(entry, { ...entry.task, ...draftMarks(entry.task, draft), ...placed });
}

/** What a title typed is written with: its labels. */
type Typed = { readonly text: string; readonly labels: readonly string[] };

/** A title as typed, with the labels chosen for it, as the file is to get it. */
function typed(text: string, labels: readonly string[]): Typed {
	return { text: taskTitle(text), labels };
}

/** What an edit writes: the draft's text and its labels, else the task's own. */
function draftMarks(task: Task, draft: TaskDraft): Typed {
	return typed(draft.text, draft.labels ?? task.labels);
}

/**
 * The draft's projects: `projects`, else the one of `project` (null: none); undefined keeps the task's own. A folder the
 * task (`had`) doesn't carry already is left out: nothing gives a task a folder.
 */
function draftProjects(doc: TaskDocument, draft: TaskDraft, had: readonly string[]): readonly string[] | undefined {
	const named = draft.projects !== undefined ? draft.projects : draft.project === undefined ? undefined : draft.project === null ? [] : [draft.project];
	return named === undefined ? undefined : uniqueNames(named.filter((name) => namesProject(had, name) || !isFolder(doc, name)));
}

/** The end of Inbox, Backlog or Soon: a drop on that list from another one, or at the end of its own. The time goes, and into Inbox and Backlog the due date too. */
function toEnd(doc: TaskDocument, entry: TaskEntry, section: EndList): TaskDocument {
	const prepared = patch(doc, entry, { slot: null, ...(isUndated(section) && { dueDate: null }) });
	return prepared.moveEntry(sameEntryIn(prepared, entry), section, "end");
}

/** The Soon column holds tasks without a date or a time: the task loses both, and today's one also leaves Now for the end of Soon. */
function toSoon(doc: TaskDocument, entry: TaskEntry, date: LocalDate, today: LocalDate): TaskDocument {
	const undated = patch(doc, entry, { dueDate: null, slot: null });
	return date === today ? undated.moveEntry(sameEntryIn(undated, entry), doc.datedSoon(), "end") : undated;
}

/** Put off to `date`: the time goes, and the task waits in Soon for a later day or comes to the end of Now for today. */
function putOff(doc: TaskDocument, entry: TaskEntry, date: LocalDate, today: LocalDate): TaskDocument {
	const postponed = patch(doc, entry, { dueDate: date, slot: null });
	const section: SectionKey = date <= today ? "now" : doc.datedSoon(entry.section);
	return entry.section === section ? postponed : postponed.moveEntry(sameEntryIn(postponed, entry), section, "end");
}

/** The group of that name in the list, the tasks outside any section for null; -1 when the list has none of the name. */
export function groupIndex(doc: TaskDocument, list: GroupedList, name: GroupName): number {
	const groups = doc.groups(list);
	return name === null ? ungroupedIndex(groups) : groups.findIndex((g) => g.index > 0 && g.name === name);
}

/** The presets that can name a section: not blank, the first of two alike. */
export function usablePresets(presets: readonly string[]): readonly string[] {
	const trimmed = presets.map((p) => p.trim());
	return trimmed.filter((p, i) => p !== "" && trimmed.indexOf(p) === i);
}

/** A new preset section goes after the last preset the list has that comes before it, else before the first that comes after it, else last. */
export function presetPlace(groups: readonly TaskGroup[], name: string, presets: readonly string[]): number {
	const rank = (g: TaskGroup) => (g.index > 0 && g.name !== null ? presets.indexOf(g.name) : -1);
	const own = presets.indexOf(name);
	const earlier = groups.filter((g) => rank(g) >= 0 && rank(g) < own);
	if (earlier.length > 0) return earlier[earlier.length - 1].index + 1;
	const later = groups.find((g) => rank(g) > own);
	return later ? later.index : groups.length;
}

/**
 * What a task takes entering a list: Now is today; Soon, Inbox and Backlog hold tasks without a slot, Soon on a later day's column
 * with that day as the due date, else with none.
 */
function enteringList(list: GroupedList, today: LocalDate, date: LocalDate | null): Partial<Task> {
	if (list === "now") return { dueDate: today, slot: null };
	return { dueDate: isSoon(list) && date !== null && date > today ? date : null, slot: null };
}

/**
 * A task of Soon's far part sent to a later day's column (whose list is the near part's) keeps its place and section in
 * the far part, only taking that day (Decision 6): a drop there is a date, not a move to This week.
 */
function staysFar(doc: TaskDocument, entry: TaskEntry, list: GroupedList, today: LocalDate, date: LocalDate | null): date is LocalDate {
	return entry.path.length === 0 && entry.section === "soonFar" && list === "soonNear" && doc.soonSplit() && date !== null && date > today;
}

/**
 * `before`: a task of `list` the card goes right before; one of another list (a later day's column shows Now's tasks too)
 * puts it at the end of `group`. `date`: the day of the column dropped on. A subtask taken out keeps its parent's projects.
 */
function intoGroup(doc: TaskDocument, entry: TaskEntry, list: GroupedList, group: GroupName, before: TaskEntry | null, today: LocalDate, date: LocalDate | null = null): TaskDocument {
	if (before !== null && entry.path.length === 0 && before.section === entry.section && before.index === entry.index) return doc;
	if (staysFar(doc, entry, list, today, date)) return patch(doc, entry, { dueDate: date, slot: null });
	const entered = patch(withGroup(doc, list, group), entry, enteringList(list, today, date));
	return entered.moveEntry(sameEntryIn(entered, entry), list, positionIn(entered, list, group, before));
}

/**
 * The task moved among its own list's tasks (a subtask: its task's list, out of its task), into `group` right before
 * `before` (one of that list's tasks; else at the end of `group`). Nothing on its line changes: its date, time,
 * reminder and fields stay.
 */
export function reorder(doc: TaskDocument, entry: TaskEntry, group: GroupName, before: TaskEntry | null): TaskDocument {
	if (before !== null && samePlace(before, entry)) return doc;
	const list = entry.section;
	if (list === "done") return doc;
	return doc.moveEntry(entry, list, positionIn(doc, list, group, before));
}

/** `doc` with section `group` in `list`: opened last when the list lacks it (a later day's column shows Soon's far part's sections too, and what is put there goes to the near one). */
function withGroup(doc: TaskDocument, list: GroupedList, group: GroupName): TaskDocument {
	return group === null || groupIndex(doc, list, group) >= 0 ? doc : doc.addGroup(list, group, doc.groups(list).length);
}

/** Right before `before` when it is one of `list`'s tasks, else at the end of `group`. */
function positionIn(doc: TaskDocument, list: GroupedList, group: GroupName, before: TaskEntry | null): InsertPosition {
	if (before !== null && before.section === list) return before.index;
	return group === null ? "end" : { endOf: groupIndex(doc, list, group) };
}

/**
 * Where a new task goes: in a list before `before` (one of that list's tasks; else at the end of `group`), as a subtask
 * of `parent` before its subtask `before` or last, or in a time slot. `date`: the day of the column typed in.
 */
export type CreatePlace =
	| { kind: "list"; list: GroupedList; group: GroupName; before: TaskEntry | null; date: LocalDate | null }
	| { kind: "subtask"; parent: TaskEntry; before: TaskEntry | null }
	| { kind: "slot"; slot: Slot };

/**
 * A new task at `place`; `repeat` is set as `setRepeat` sets it on a task of its own; a subtask takes none. `own`, the task's projects whatever the place's; a subtask takes none.
 */
export function createInPlace(doc: TaskDocument, typedText: string, place: CreatePlace, today: LocalDate, boundary: DayBoundary, repeat?: RepeatRule | null, labels: readonly string[] = [], own?: readonly string[]): TaskDocument {
	const { text, ...marks } = typed(typedText, labels);
	const projects = uniqueNames(own ?? []);
	switch (place.kind) {
		case "subtask":
			return intoUnfolded(doc, place.parent, (d, same) =>
				d.insertUnder(same(place.parent), newTask(text, marks), place.before && same(place.before)),
			);
		case "slot": {
			const made = createInSlot(doc, place.slot, text, { ...marks, projects }, today, boundary);
			const inserted = repeat ? made.insertedSince(doc) : undefined;
			return repeat && inserted ? setRepeat(made, inserted, repeat, today, boundary) : made;
		}
		case "list": {
			const { list, before } = place;
			const dueDate = list === "now" ? (place.date ?? today) : enteringList(list, today, place.date).dueDate;
			const task = withRepeat(newTask(text, { dueDate, ...marks, projects }), repeat, today, boundary);
			const opened = withGroup(doc, list, place.group);
			return opened.insert(list, positionIn(opened, list, place.group, before), task);
		}
	}
}

function intoNewGroup(doc: TaskDocument, entry: TaskEntry, list: GroupedList, name: string, groups: GroupSettings, today: LocalDate, date: LocalDate | null = null): TaskDocument {
	const trimmed = name.trim();
	if (trimmed === "") return doc;
	if (staysFar(doc, entry, list, today, date)) return patch(doc, entry, { dueDate: date, slot: null });
	if (trimmed === groups.ungrouped) return moveToGroup(doc, entry, list, null, null, today, date);
	if (groupIndex(doc, list, trimmed) >= 0) return moveToGroup(doc, entry, list, trimmed, null, today, date);
	const presets = usablePresets(groups.presets);
	const at = presets.includes(trimmed) ? presetPlace(doc.groups(list), trimmed, presets) : doc.groups(list).length;
	const added = doc.addGroup(list, trimmed, at);
	return moveToGroup(added, sameEntryIn(added, entry), list, trimmed, null, today, date);
}

/**
 * The quick-entry field switched to a section, at `before` in `group` of the column, or at its end (empty sections spec §4):
 * the tasks the column shows from `before` to the group's end go into `#### name`, written right after the group; those it
 * hides stay. A blank name, the No section name, the group's own name or a past day changes nothing; a name the list has
 * takes the tasks to the end of that section. Another list's tasks (Now's on a later day) enter it first, but
 * one on another day's time stays: a section holds none, and its time is not the new section's to take.
 */
export function createSection(doc: TaskDocument, column: Column, group: GroupName, before: TaskEntry | null, name: string, groups: GroupSettings, today: LocalDate, boundary = DayBoundary.MIDNIGHT): TaskDocument {
	const list = columnList(column, today, doc.daySoon());
	const trimmed = name.trim();
	if (list === null || trimmed === "" || trimmed === groups.ungrouped || trimmed === group) return doc;
	const shown = columnGroups(doc, column, today, boundary).find((g) => g.name === group)?.entries ?? [];
	const at = before === null ? shown.length : shown.findIndex((e) => samePlace(e, before));
	if (at < 0) throw new Error(`Not a task the column shows in its group: ${before!.raw}`);
	const below = shown.slice(at);
	const own = below.filter((e) => e.section === list);
	const found = groupIndex(doc, list, group);
	const index = found >= 0 ? found : doc.groups(list).length - 1;
	const twin = groupIndex(doc, list, trimmed) >= 0;
	if (twin && below.length === 0) return doc;
	let split = doc.splitGroup(list, index, trimmed, own);
	if (twin) split = split.mergeGroup(list, index + 1, split.groups(list).findIndex((g) => g.index > 0 && g.index !== index + 1 && g.name === trimmed), "end");
	const date = column.kind === "day" ? column.date : null;
	return below
		.filter((e) => e.section !== list && e.task.slot === null && !staysFar(doc, e, list, today, date))
		.reduce((current, entry) => {
			const target = current.groups(list)[groupIndex(current, list, trimmed)].entries;
			const first = own.length > 0 ? target[target.length - own.length] : null;
			return moveToGroup(current, current.byId(entry.id)!, list, trimmed, first, today, date);
		}, split);
}

/** A section goes before another one or last; one put above the tasks outside any section pushes them under their heading. */
export function moveGroupTo(doc: TaskDocument, list: GroupedList, group: GroupName, place: GroupPlace): TaskDocument {
	const from = groupIndex(doc, list, group);
	const before = place === "end" ? doc.groups(list).length : groupIndex(doc, list, place.before);
	if (before === from) return doc;
	if (before > 0) return doc.moveGroup(list, from, before);
	const moved = doc.moveGroup(list, from, 1);
	return doc.groups(list)[0].entries.length === 0 ? moved : moved.moveGroup(list, 0, 2);
}

/** A blank or unchanged name does nothing; the No section name hands the tasks over to it; a twin name merges (rule 6). */
export function renameGroup(doc: TaskDocument, list: GroupedList, from: string, to: string, ungrouped: string): TaskDocument {
	const name = to.trim();
	if (name === "" || name === from) return doc;
	if (name === ungrouped) return removeGroup(doc, list, from);
	return doc.renameGroup(list, groupIndex(doc, list, from), name);
}

export function removeGroup(doc: TaskDocument, list: GroupedList, name: string): TaskDocument {
	return doc.mergeGroup(list, groupIndex(doc, list, name), ungroupedIndex(doc.groups(list)), "end");
}

export const setDueDate = placing(dueOn);
export const moveBefore = placing(putBefore);
export const nest = placing(putUnder);
export const sendTo = placing(toPlacement);
export const moveToGroup = placing(intoGroup);
export const createGroup = placing(intoNewGroup);
export const setSlot = placing(leavingItsTask(placeOnTimeline));
export const moveToList = placing(leavingItsTask(toList));
export const moveToSoon = placing(leavingItsTask(toSoon));
export const postpone = placing(leavingItsTask(putOff));
export const moveToEnd = placing(leavingItsTask(toEnd));
