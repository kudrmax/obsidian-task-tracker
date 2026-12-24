import { isOpen, type LocalDate, type ReminderKind, type Slot, type TaskStatus } from "../domain/Task";
import type { DayBoundary } from "../domain/DayBoundary";
import type { TaskDocument } from "../domain/TaskDocument";
import type { DescriptionEdit } from "../domain/description";
import type {
	CreatedTask,
	ProjectsDrop,
	DroppedTask,
	DropFrom,
	DropLanding,
	DropPreview,
	DropTo,
	EndList,
	ListPlace,
	ProjectsDropPreview,
	ProjectsPlace,
	ScreenView,
	GroupedList,
	GroupName,
	GroupPlace,
	MenuStatusId,
	NewTaskPlace,
	Placement,
	RepeatRule,
	SectionPlace,
	TaskDraft,
	TaskItem,
	TaskKey,
	TaskStep,
} from "./contracts";
import { dropMoves, type DropMove, readDrop } from "./drops";
import type { Random } from "./ports";
import { tileStatus, toggledLabels } from "./menus";
import type { Read, Snapshot, TaskReads } from "./TaskReads";
import type { Operation, TaskRules, TypedDraft } from "./TaskRules";
import { droppedSpan } from "./TimelineSpans";
import { landingOf } from "./landing";
import { projectsDropSteps, projectsLandingOf } from "./projectsDrop";
import { projectsNewPlace } from "./projectsEntry";
import { keyOf } from "./taskKeys";
import type { TreePlace } from "../domain/ProjectTree";
import { isFolder } from "../domain/ProjectWrites";
import { dayColumn } from "../domain/Days";
import { projectTreeOf } from "./projects";
import { filterNode, projectOfNode } from "./projectsScreen";
import { afterShown, shownUnder, type TaskTest } from "./projectFilter";
import type { CarryState, ProjectsNodeId } from "./contracts";
import type { ReadDrop } from "./drops";

/** The project of the cleaned name `clean`, as the tree after a write has it; null when it has none. */
function namedIn(change: DocChange | null, clean: string | null): string | null {
	return clean === null || !change ? null : (change.after.projectTree().find(clean)?.node.name ?? null);
}

/** The document as normalized before and after an operation ran. */
export interface DocChange {
	readonly before: TaskDocument;
	readonly after: TaskDocument;
}

/** One call's write: the operation (null: nothing to write), and what the call answers once it ran (null: it did not). */
export interface Write<R> {
	readonly operation: Operation | null;
	answer(change: DocChange | null): R;
}

const nothing = (operation: Operation | null): Write<void> => ({ operation, answer: () => undefined });

/**
 * Every write of the task service, synchronous: the operation it makes of its arguments, and of the file as read when
 * it needs to look first (a snapshot), and the answer it gives. TaskServiceImpl runs them over the vault's file, the
 * phone's door over the text it is handed.
 */
export class TaskWrites {
	constructor(
		private readonly rules: TaskRules,
		private readonly reads: TaskReads,
		private readonly random: Random,
	) {}

	createInList(date: LocalDate, text: string): Write<void> {
		return nothing(this.rules.createInList(date, text));
	}

	createInSoon(text: string): Write<void> {
		return nothing(this.rules.createInSoon(text));
	}

	createAtTime(date: LocalDate, start: number, text: string): Write<void> {
		return nothing(this.rules.createAtTime(date, start, text));
	}

	createInPlace(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels: readonly string[] = [], project?: string | readonly string[] | null, filter?: ProjectsNodeId | null, description?: string | null): Write<TaskKey | null> {
		const write = this.createWithId(text, place, repeat, labels, project, filter, description);
		return { operation: write.operation, answer: (change) => write.answer(change)?.key ?? null };
	}

	createWithId(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels: readonly string[] = [], project?: string | readonly string[] | null, filter?: ProjectsNodeId | null, description?: string | null): Write<CreatedTask | null> {
		return {
			operation: this.rules.withDescription(
				place.kind === "projects"
					? this.createInProjects(text, place, repeat, labels, project)
					: filter !== null && filter !== undefined && !this.rules.isBlank(text)
						? (doc, today, settings, boundary) => this.rules.placeNew(text, this.shownPlace(doc, place, this.reads.shownTest(filter, doc), today, boundary), repeat, labels, project)(doc, today, settings, boundary)
						: this.rules.createInPlace(text, place, repeat, labels, project),
				description,
			),
			answer: (change) => {
				const created = change?.after.insertedSince(change.before);
				return created ? { key: keyOf(created), id: created.id } : null;
			},
		};
	}

	/** A task typed in the Projects list: its place read off the screen as the file then stands (`projectsNewPlace`). */
	private createInProjects(text: string, place: ProjectsPlace, repeat: RepeatRule | null | undefined, labels: readonly string[], project: string | readonly string[] | null | undefined): Operation | null {
		if (this.rules.isBlank(text)) return null;
		return (doc, today, settings, boundary) => {
			const view = this.reads.projectsScreen({ text: "", doc, today, boundary }, place.node);
			const at = projectsNewPlace(view, doc, (key) => this.rules.entryOf(doc, key), place, today);
			return this.rules.placeNew(text, at, repeat, labels, project)(doc, today, settings, boundary);
		};
	}

	create(draft: TaskDraft, slot?: Slot): Write<void> {
		return nothing(this.rules.create(draft, slot));
	}

	createSubtask(parent: TaskKey, draft: TaskDraft): Write<void> {
		return nothing(this.rules.createSubtask(parent, draft));
	}

	firstStep(key: TaskKey, text: string): Write<void> {
		return nothing(this.rules.firstStep(key, text));
	}

	stepSubtask(key: TaskKey, text: string): Write<void> {
		return nothing(this.rules.stepSubtask(key, text));
	}

	edit(s: Snapshot, key: TaskKey, draft: TaskDraft): Write<TaskItem | null> {
		const edit = this.rules.edit(key, draft);
		if (!edit || !this.rules.editChanges(s, key, draft)) return { operation: null, answer: () => null };
		return {
			operation: edit.operation,
			answer: (change) => {
				const place = edit.place();
				if (!change || !place || change.before.serialize() === change.after.serialize()) return null;
				return this.reads.itemAt(change.after, place, this.rules.today());
			},
		};
	}

	keepTyped(key: TaskKey, draft: TypedDraft, was: TaskItem | null): Write<void> {
		return nothing(this.rules.keepTyped(key, draft, was));
	}

	setStatus(key: TaskKey, status: TaskStatus): Write<void> {
		return nothing(this.rules.setStatus(key, status));
	}

	toggleDone(key: TaskKey): Write<void> {
		return nothing(this.rules.toggleDone(key));
	}

	setDueDate(key: TaskKey, date: LocalDate | null): Write<void> {
		return nothing(this.rules.setDueDate(key, date));
	}

	setLabels(key: TaskKey, labels: readonly string[]): Write<TaskItem | null> {
		const all = this.setLabelsAll([{ key, labels }]);
		return { operation: all.operation, answer: (change) => all.answer(change)[0] ?? null };
	}

	setLabelsAll(steps: readonly { readonly key: TaskKey; readonly labels: readonly string[] }[]): Write<readonly (TaskItem | null)[]> {
		if (steps.length === 0) return { operation: null, answer: () => [] };
		const labelled = this.rules.setLabelsAll(steps);
		return {
			operation: labelled.operation,
			answer: (change) => {
				if (!change) return steps.map(() => null);
				const today = this.rules.today();
				return labelled.places().map((place) => (place ? this.reads.itemAt(change.after, place, today) : null));
			},
		};
	}

	setProject(keys: readonly TaskKey[], project: string | null): Write<void> {
		return nothing(this.rules.setProject(keys, project));
	}

	/** Each task as it then stands, found by its id, in the order given; null for one gone. */
	toggleProject(keys: readonly TaskKey[], name: string): Write<readonly (TaskItem | null)[]> {
		return {
			operation: this.rules.toggleProject(keys, name),
			answer: (change) => {
				if (!change) return keys.map(() => null);
				const today = this.rules.today();
				return keys.map((key) => this.itemAfter(change, key, today));
			},
		};
	}

	/** The task `key` names, as `change` left it, wherever it stands now; null when it is gone. */
	private itemAfter(change: DocChange, key: TaskKey, today: LocalDate): TaskItem | null {
		const entry = change.after.byId(this.rules.entryOf(change.before, key).id);
		return entry ? this.reads.itemAt(change.after, entry, today) : null;
	}

	/**
	 * «New project…»: the project as the tree has it after the write (the one of that name it had), or null for a name of
	 * nothing and for a folder's name, which no task may be given: an answer is always a project to pick.
	 */
	newProject(name: string, keys: readonly TaskKey[]): Write<string | null> {
		const operation = this.rules.newProject(name, keys);
		return {
			operation,
			answer: (change) => {
				const made = operation === null ? null : namedIn(change, this.rules.cleanName(name));
				return made === null || isFolder(change!.after, made) ? null : made;
			},
		};
	}

	dropOnProject(cards: readonly ProjectsDrop[], to: string | null): Write<void> {
		return nothing(this.rules.dropOnProject(cards, to));
	}

	/** Funnel cards let go on the tree: each shown under the project `filter` shows it by (`shownUnder`), then as `dropOnProject`. */
	dropTasksOnProject(keys: readonly TaskKey[], to: string | null, filter: ProjectsNodeId | null): Write<void> {
		if (keys.length === 0) return nothing(null);
		return nothing((doc, today, settings, boundary) => {
			const tree = projectTreeOf(doc);
			const node = filterNode(filter, tree);
			const cards = keys.map((key): ProjectsDrop => ({ key, from: shownUnder(this.rules.entryOf(doc, key), node, tree, doc, this.reads.subprojects()) }));
			const operation = this.rules.dropOnProject(cards, to);
			return operation ? operation(doc, today, settings, boundary) : doc;
		});
	}

	/** The project made, as the tree has it; null when nothing was written. */
	createProject(name: string, place: TreePlace): Write<string | null> {
		const operation = this.rules.createProject(name, place);
		return { operation, answer: (change) => (operation === null || !change || change.after.serialize() === change.before.serialize() ? null : namedIn(change, this.rules.cleanName(name))) };
	}

	moveProject(name: string, place: TreePlace): Write<void> {
		return nothing(this.rules.moveProject(name, place));
	}

	/** Whether the rename wrote. */
	renameProject(from: string, to: string): Write<boolean> {
		const operation = this.rules.renameProject(from, to);
		return { operation, answer: (change) => change !== null && change.after.serialize() !== change.before.serialize() };
	}

	deleteProject(name: string): Write<void> {
		return nothing(this.rules.deleteProject(name));
	}

	/** Whether the project's folder mark changed. */
	setProjectFolder(name: string, folder: boolean): Write<boolean> {
		const operation = this.rules.setProjectFolder(name, folder);
		return { operation, answer: (change) => change !== null && change.after.serialize() !== change.before.serialize() };
	}

	setProjectNote(name: string, link: string | null): Write<void> {
		return nothing(this.rules.setProjectNote(name, link));
	}

	setReminder(key: TaskKey, reminder: ReminderKind): Write<void> {
		return nothing(this.rules.setReminder(key, reminder));
	}

	/** No task picked reads and writes nothing. */
	toggleLabel(keys: readonly TaskKey[], name: string): Read<Write<readonly (TaskItem | null)[]>> {
		return {
			reads: keys.length > 0,
			answer: (s) => {
				if (!s) return { operation: null, answer: () => [] };
				const all = this.setLabelsAll(toggledLabels(this.reads.itemsAt(s, keys), name));
				return { operation: all.operation, answer: (change) => all.answer(change).slice(0, keys.length) };
			},
		};
	}

	removeDue(s: Snapshot, keys: readonly TaskKey[]): Write<void> {
		const steps = this.reads.itemsAt(s, keys).flatMap((item): TaskStep[] => (item.can.removeDue ? [{ key: item.key, change: { kind: "dueDate", date: null } }] : []));
		if (steps.length === 0) return nothing(null);
		if (keys.length === 1) return this.setDueDate(steps[0].key, null);
		return this.applyAll(steps);
	}

	pickStatus(keys: readonly TaskKey[], id: MenuStatusId): Write<void> {
		const status = tileStatus(id);
		if (keys.length === 1) return status === null ? this.stop(keys[0]) : nothing(this.rules.pickStatus(keys[0], status));
		return this.applyAll(keys.map((key) => ({ key, change: status === null ? { kind: "stop" } : { kind: "status", status } })));
	}

	postponeAll(s: Snapshot, keys: readonly TaskKey[], date: LocalDate): Write<void> {
		const steps = this.reads.itemsAt(s, keys).flatMap((item): TaskStep[] => (item.can.postpone ? [{ key: item.key, change: { kind: "postpone", date } }] : []));
		if (steps.length === 0) return nothing(null);
		if (keys.length === 1) return this.postpone(steps[0].key, date);
		return this.applyAll(steps);
	}

	sendTo(s: Snapshot, keys: readonly TaskKey[], placement: Placement): Write<void> {
		const steps = this.reads.itemsAt(s, keys).flatMap((item): TaskStep[] => (item.can.postpone && !item.isSubtask ? [{ key: item.key, change: { kind: "place", placement } }] : []));
		return steps.length === 0 ? nothing(null) : this.applyAll(steps);
	}

	decideLater(keys: readonly TaskKey[], date: LocalDate | null): Write<void> {
		return nothing(this.rules.decideLater(keys, date, keys.map(() => this.random.next())));
	}

	setRepeatAll(s: Snapshot, picked: readonly TaskKey[], rule: RepeatRule | null): Write<void> {
		const keys = this.rules.wholeKeys(s.doc, picked);
		const steps = this.reads.itemsAt(s, keys).flatMap((item): TaskStep[] => (item.repeatable ? [{ key: item.key, change: { kind: "repeat", rule } }] : []));
		if (steps.length === 0) return nothing(null);
		if (keys.length === 1) return this.setRepeat(steps[0].key, rule);
		return this.applyAll(steps);
	}

	removeAll(keys: readonly TaskKey[]): Write<void> {
		if (keys.length === 1) return this.remove(keys[0]);
		return this.applyAll(keys.map((key) => ({ key, change: { kind: "remove" } })));
	}

	setCollapsed(key: TaskKey, collapsed: boolean): Write<void> {
		return nothing(this.rules.setCollapsed(key, collapsed));
	}

	toggleCollapsed(key: TaskKey): Write<void> {
		return nothing(this.rules.toggleCollapsed(key));
	}

	unfoldAbove(key: TaskKey): Write<void> {
		return nothing(this.rules.unfoldAbove(key));
	}

	/** What showing a found task writes first: a subtask's tasks show their subtasks; a task, nothing. */
	revealUnfold(item: TaskItem): Write<void> {
		return nothing(item.isSubtask ? this.rules.unfoldAbove(item.key) : null);
	}

	setRepeat(key: TaskKey, rule: RepeatRule | null): Write<void> {
		return nothing(this.rules.setRepeat(key, rule));
	}

	stop(key: TaskKey): Write<void> {
		return nothing(this.rules.stop(key));
	}

	rename(s: Snapshot, key: TaskKey, text: string): Write<TaskItem | null> {
		if (!this.rules.renameChanges(s.doc, key, text)) return { operation: null, answer: () => null };
		return { operation: this.rules.rename(key, text), answer: (change) => change && this.itemAfter(change, key, s.today) };
	}

	addSubtasks(s: Snapshot, key: TaskKey, texts: readonly string[]): Write<TaskItem | null> {
		return { operation: this.rules.addSubtasks(key, texts), answer: (change) => change && this.itemAfter(change, key, s.today) };
	}

	editDescription(key: TaskKey, edit: DescriptionEdit): Write<void> {
		return nothing(this.rules.editDescription(key, edit));
	}

	setDescription(key: TaskKey, markdown: string): Write<void> {
		return nothing(this.rules.setDescription(key, markdown));
	}

	addContext(key: TaskKey, text: string): Write<void> {
		return nothing(this.rules.addContext(key, text));
	}

	remove(key: TaskKey): Write<void> {
		return nothing(this.rules.remove(key));
	}

	moveBefore(key: TaskKey, before: TaskKey | null, date: LocalDate): Write<void> {
		return nothing(this.rules.moveBefore(key, before, date));
	}

	nest(key: TaskKey, parent: TaskKey, before: TaskKey | null): Write<void> {
		return nothing(this.rules.nest(key, parent, before));
	}

	setSlot(key: TaskKey, slot: Slot): Write<void> {
		return nothing(this.rules.setSlot(key, slot));
	}

	/** A drop on the timeline of `day` at `start`: the task's own duration from the file when it came from the timeline. */
	toTime(s: Snapshot, key: TaskKey, from: DropFrom, start: number, day: LocalDate): Write<void> {
		const { slot } = this.rules.entryOf(s.doc, key).task;
		const span = droppedSpan(start, from === "timeline" && slot && slot.end !== null ? slot.end - slot.start : null);
		return this.setSlot(key, s.boundary.slotAt(day, span.start, span.end));
	}

	resize(s: Snapshot, key: TaskKey, day: LocalDate, edge: "start" | "end", minute: number, minDurationMin: number): Write<boolean> {
		const { slot, status } = this.rules.entryOf(s.doc, key).task;
		const next = slot && this.reads.timeline().resized({ slot, open: isOpen(status) }, day, edge, minute, minDurationMin);
		if (!next) return { operation: null, answer: () => false };
		return { operation: this.rules.setSlot(key, next), answer: () => true };
	}

	clearSlot(key: TaskKey, place?: { readonly before: TaskKey | null; readonly date: LocalDate }): Write<void> {
		return nothing(this.rules.clearSlot(key, place));
	}

	moveToList(key: TaskKey, date: LocalDate): Write<void> {
		return nothing(this.rules.moveToList(key, date));
	}

	moveToSoon(key: TaskKey, date: LocalDate): Write<void> {
		return nothing(this.rules.moveToSoon(key, date));
	}

	postpone(key: TaskKey, date: LocalDate): Write<void> {
		return nothing(this.rules.postpone(key, date));
	}

	moveToEnd(key: TaskKey, section: EndList): Write<void> {
		return nothing(this.rules.moveToEnd(key, section));
	}

	moveToGroup(key: TaskKey, list: GroupedList, group: GroupName, before: TaskKey | null, date?: LocalDate): Write<void> {
		return nothing(this.rules.moveToGroup(key, list, group, before, date));
	}

	createGroup(key: TaskKey, list: GroupedList, name: string, date?: LocalDate): Write<void> {
		return nothing(this.rules.createGroup(key, list, name, date));
	}

	toSection(s: Snapshot, keys: readonly TaskKey[], name: GroupName): Write<void> {
		const steps = keys.flatMap((key): TaskStep[] => {
			const change = this.rules.sectionChange(this.rules.entryOf(s.doc, key), name);
			return change ? [{ key, change }] : [];
		});
		if (steps.length === 0) return nothing(null);
		if (keys.length !== 1) return this.applyAll(steps);
		const { key, change } = steps[0];
		if (change.kind === "moveToGroup") return this.moveToGroup(key, change.list, change.group, change.before, change.date);
		if (change.kind === "createGroup") return this.createGroup(key, change.list, change.name, change.date);
		return nothing(null);
	}

	moveGroup(list: GroupedList, group: GroupName, place: GroupPlace): Write<void> {
		return nothing(this.rules.moveGroup(list, group, place));
	}

	/** The screen of `day` once `moveGroup(list, group, place)` is written, writing nothing: the move tried over the file as read, as `dropPreview` tries a drop. */
	groupPreview(list: GroupedList, group: GroupName, place: GroupPlace, day: LocalDate, filter?: ProjectsNodeId | null): Read<ScreenView> {
		const move = this.moveGroup(list, group, place);
		return {
			reads: true,
			answer: (s) => {
				const after = move.operation ? this.rules.trial(s!.doc, move.operation).after : s!.doc;
				return this.reads.screen({ text: after.serialize(), doc: after, today: s!.today, boundary: s!.boundary }, day, filter);
			},
		};
	}

	/** Reads first only when there is a name to write: a blank one or the section's own answers false at once. */
	renameGroup(list: GroupedList, group: string, name: string, day?: LocalDate): Read<Write<boolean>> {
		const operation = this.rules.renameGroup(list, group, name, day);
		return {
			reads: operation !== null,
			answer: (s) => {
				if (!operation || !s || operation(s.doc, s.today, this.rules.moment().settings, s.boundary) === s.doc) return { operation: null, answer: () => false };
				return { operation, answer: () => true };
			},
		};
	}

	removeGroup(list: GroupedList, group: string, day?: LocalDate): Write<void> {
		return nothing(this.rules.removeGroup(list, group, day));
	}

	createSection(name: string, place: SectionPlace): Write<{ readonly list: GroupedList; readonly group: string } | null> {
		const made = this.rules.createSection(name, place);
		return {
			operation: made?.operation ?? null,
			answer: (change) => {
				if (!made || !change || change.after.serialize() === change.before.serialize()) return null;
				return { list: made.list, group: made.group };
			},
		};
	}

	applyAll(steps: readonly TaskStep[]): Write<void> {
		return nothing(this.rules.applyAll(steps));
	}

	/**
	 * What a drop means: the moves, and whether one of them sets a time and so reads the task's duration first. It answers
	 * the tasks' keys as the file now has them, in their order; one not found again is left out.
	 */
	drop(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null, carry?: CarryState): Read<Write<readonly TaskKey[]>> {
		const read = readDrop(to, (column) => this.reads.columnSections(column, day));
		const filtered = filter !== null && filter !== undefined && read.kind === "group" && read.before === null;
		return {
			reads: filtered || read.kind === "title" || (tasks.length === 1 && read.kind === "time"),
			answer: (s) => {
				const moves = dropMoves(tasks, filtered && s ? this.shownDrop(s, read, filter!, tasks) : read, day);
				return this.landed(tasks, this.opened(moves.kind === "one" ? this.moveOne(s, moves.key, moves.move) : this.applyAll(moves.steps), tasks, filter, carry));
			},
		};
	}

	/**
	 * Where `drop` would leave the tasks, writing nothing: its operation tried over the file as read, and the screen of
	 * `day` read over the result by the same code as the screen.
	 */
	landing(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null, carry?: CarryState): Read<readonly DropLanding[]> {
		const preview = this.dropPreview(tasks, to, day, filter, carry);
		return { reads: true, answer: (s) => preview.answer(s).landings };
	}

	/** `landing`, with the whole screen the drop leaves and the text it is read from. */
	dropPreview(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null, carry?: CarryState): Read<DropPreview> {
		const drop = this.drop(tasks, to, day, filter, carry);
		return {
			reads: true,
			answer: (s) => {
				const ids = tasks.map((task) => this.rules.entryOf(s!.doc, task.key).id);
				const write = drop.answer(s);
				const after = write.operation ? this.rules.trial(s!.doc, write.operation).after : s!.doc;
				const text = after.serialize();
				const screen = this.reads.screen({ text, doc: after, today: s!.today, boundary: s!.boundary }, day, filter);
				const timeline = this.reads.timeline();
				return { landings: ids.map((id) => landingOf(screen, id, day, timeline)), screen, tasks: text };
			},
		};
	}

	/** A drop in the Projects list: the funnel's moves the screen as read gives it (`projectsDropSteps`), one write. */
	dropInProjects(cards: readonly ProjectsDrop[], place: ListPlace, node?: ProjectsNodeId): Read<Write<readonly TaskKey[]>> {
		return {
			reads: true,
			answer: (s) => {
				const steps = projectsDropSteps(this.reads.projectsScreen(s, node), s!.doc, (key) => this.rules.entryOf(s!.doc, key), cards, place, s!.today);
				return this.landed(cards, this.applyAll(steps));
			},
		};
	}

	/** `dropInProjects` tried over the file as read: where each card lands on the Projects screen it leaves. */
	projectsDropPreview(cards: readonly ProjectsDrop[], place: ListPlace, node?: ProjectsNodeId): Read<ProjectsDropPreview> {
		const drop = this.dropInProjects(cards, place, node);
		return {
			reads: true,
			answer: (s) => {
				const ids = cards.map((card) => this.rules.entryOf(s!.doc, card.key).id);
				const write = drop.answer(s);
				const after = write.operation ? this.rules.trial(s!.doc, write.operation).after : s!.doc;
				const text = after.serialize();
				const view = this.reads.projectsScreen({ text, doc: after, today: s!.today, boundary: s!.boundary }, node);
				return { landings: ids.map((id) => projectsLandingOf(view, id, place.kind === "task" ? place.group : undefined)), view, tasks: text };
			},
		};
	}

	/** A drop at a section's end of a filtered list: right after the last task of the section the filter shows (`afterShown`). */
	private shownDrop(s: Snapshot, read: Extract<ReadDrop, { readonly kind: "group" }>, filter: ProjectsNodeId, tasks: readonly DroppedTask[]): ReadDrop {
		const shows = this.reads.shownTest(filter, s.doc);
		if (shows === null) return read;
		const carried = new Set(tasks.map((task) => this.rules.entryOf(s.doc, task.key).id));
		const { group } = this.rules.realPlace(s.doc, read, s.today, s.boundary, shows);
		return { ...read, group, before: afterShown(s.doc, read.list, group, shows, carried) };
	}

	/** A new task's place at a section's end of a list under `filter`: right after the last task of the section the filter shows (`afterShown`). */
	private shownPlace(doc: TaskDocument, place: NewTaskPlace, shows: TaskTest | null, today: LocalDate, boundary: DayBoundary): NewTaskPlace {
		if ((place.kind !== "list" && place.kind !== "day") || place.before !== null || shows === null) return place;
		const list = place.kind === "list" ? place.list : dayColumn(place.date, today, doc.daySoon()).list;
		const { group } = this.rules.realPlace(doc, { list, group: place.group, before: null, date: place.date }, today, boundary, shows);
		return { ...place, group, before: afterShown(doc, list, group, shows) };
	}

	/**
	 * A carry let go in a list under a filter it opened on its way (`carryAt` over a row, so the filter differs from the
	 * lift's, `carry.under`): the move, then, in the same write, each task gives the project it was shown by under the
	 * lift's filter (`shownUnder`; none with no filter or No project: the project is added) to the opened one, as
	 * `dropOnProject` does; the opened No project takes that project off. Done opened, or the lift's filter, change none.
	 */
	private opened(write: Write<void>, tasks: readonly { readonly key: TaskKey }[], filter: ProjectsNodeId | null | undefined, carry: CarryState | undefined): Write<void> {
		const move = write.operation;
		if (!carry || !move || filter === null || filter === undefined) return write;
		const operation: Operation = (doc, today, settings, boundary) => {
			const tree = projectTreeOf(doc);
			const under = filterNode(carry.under, tree);
			const now = filterNode(filter, tree);
			const after = move(doc, today, settings, boundary);
			if (now === null || now === under || now === "done") return after;
			const entries = tasks.map((task) => this.rules.entryOf(doc, task.key));
			const cards = entries.flatMap((entry): ProjectsDrop[] => {
				const moved = after.byId(entry.id);
				return moved ? [{ key: keyOf(moved), from: under === null || under === "none" ? null : shownUnder(entry, under, tree, doc, this.reads.subprojects()) }] : [];
			});
			const relabel = this.rules.dropOnProject(cards, now === "none" ? null : projectOfNode(now));
			return relabel ? relabel(after, today, settings, boundary) : after;
		};
		return { operation, answer: write.answer };
	}

	/** The dropped tasks where `write` left them. */
	private landed(tasks: readonly { readonly key: TaskKey }[], write: Write<void>): Write<readonly TaskKey[]> {
		return {
			operation: write.operation,
			answer: (change) => {
				if (!change) return tasks.map((task) => task.key);
				const moved = tasks.map((task) => this.rules.entryOf(change.before, task.key));
				return change.after.movedSince(change.before, moved).flatMap((entry) => (entry ? [keyOf(entry)] : []));
			},
		};
	}

	private moveOne(s: Snapshot | null, key: TaskKey, move: DropMove): Write<void> {
		switch (move.kind) {
			case "toTime":
				return this.toTime(s!, key, move.from, move.start, move.day);
			case "clearSlot":
				return this.clearSlot(key, move.place);
			case "moveToGroup":
				return this.moveToGroup(key, move.list, move.group, move.before, move.date);
			case "nest":
				return this.nest(key, move.parent, move.before);
			case "moveBefore":
				return this.moveBefore(key, move.before, move.date);
			case "moveToList":
				return this.moveToList(key, move.date);
			case "moveToSoon":
				return this.moveToSoon(key, move.date);
			case "moveToEnd":
				return this.moveToEnd(key, move.section);
		}
	}
}
