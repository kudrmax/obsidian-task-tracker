import { type DayService, type DropColumn, screenListColumn, type EntryList, type EntryState, labelTitle, type LocalDate, type MenuProject, type ProjectsNodeId, type Placement, type QuickEntryView, QuickEntrySession, type ScreenReader, sameRule, type TaskItem, type TaskService, textParts, type WriteLine } from "../../core/application/contracts";
import type { WriteQueue } from "./WriteQueue";
import type { CardFace, Destination, EntryBar, EntryCommit, EntryDraft, EntryField, EntryShift, FullEntryAt, ListId, MenuFrom, PlaceId, RenameStart } from "../ui/engine/port";
import type { ProjectsList } from "./ProjectsList";
import { ListCards } from "./ListCards";
import { projectPageOf, repeatPageFor } from "./menuModel";
import type { ScreenDrawing } from "./ScreenDrawing";

const NO_DRAFT: EntryDraft = { labels: [], projects: [], descriptionLine: null, section: false, repeat: null };
const ENTRY_LISTS: readonly ListId[] = ["day", "soon", "soonFar", "soonNear", "inbox", "backlog"];
const BY_PROJECT: readonly ListId[] = ["projects"];
/** A field with no Project button of its own (a subtask's, a section's name): an empty page, never drawn. */
const NO_PROJECT_PAGE: MenuProject = { current: null, options: [], none: true, noneLabel: "", value: "", disabled: true, newLabel: "" };

/** The writes a session only asked where a field opens queues: none, it writes nothing. */
const NO_WRITES: WriteLine = { push: () => undefined, idle: () => Promise.resolve() };

/** A menu opened on the full screen: its fields stand there. */
const onFull = (from: MenuFrom) => from === "full" || from === "fullSubtask";

/** A field of the full screen: a new last subtask of `under`, or `renaming` renamed there. */
const fullField = (under: string, renaming: string | null, dayOffset: number): EntryField => ({ at: { list: "day", before: null, dayOffset, under }, renaming, stack: false, full: true });

/** The task `id` of Done renamed on its card there: written as on the full screen, by its stack, with no place to choose and no next task under it (#196). */
const doneField = (id: string, dayOffset: number): EntryField => ({ at: { list: "day", before: null, dayOffset, row: id }, renaming: id, stack: false, drawnIn: "done" });

/** A field the engine names, but for its depth, as one key of its parts in a fixed order: two such are the same field, shifted or not. */
const placeOf = ({ at, renaming, stack, full, drawnIn }: EntryField): string =>
	JSON.stringify([at.list, at.before, at.dayOffset, at.section ?? null, at.row ?? null, at.title ?? null, at.at ?? null, at.end ?? null, at.under ?? null, at.along ?? [], at.away?.list ?? null, at.away?.dayOffset ?? null, renaming, stack, full ?? false, drawnIn ?? null]);

/** What the quick entry reads of the screen, kept as it changes: the day the field's list shows and the lists in sight. */
interface Look {
	date: LocalDate;
	shown: readonly ListId[];
}

/**
 * The new task's field over the core's quick entry (`QuickEntrySession`, which holds every rule of it). One session lives
 * as long as its screen's port, every screen's fields writing through the one write queue: the engine's field is followed on it (its depth by the
 * session's own shifts, its text and bar by the session's setters), so what Enter queued is still known to the next field
 * and every write lands in the order typed. Where a new field would open is asked of a session that writes nothing.
 */
export class CoreEntry {
	private readonly look: Look;
	private readonly session: QuickEntrySession;
	/** The engine's field the live session stands at; null while none is open. */
	private field: EntryField | null = null;
	/** A step renamed on its folded task's card or block: the card's id, which the field carries, to the step's own (issue #99). */
	private readonly stepsOn = new Map<string, string>();
	private pushed = 0;

	constructor(
		private readonly core: { readonly tasks: TaskService; readonly days: DayService },
		private readonly drawing: ScreenDrawing,
		private readonly reader: () => ScreenReader,
		private readonly refresh: () => Promise<void>,
		/** The one write queue every screen's field writes through, in the order typed. */
		private readonly queue: WriteQueue,
		private readonly filter: () => { readonly node: ProjectsNodeId; readonly project: string | null } | null = () => null,
		/** By project's list as the screen draws it; null while the mode draws none. */
		private readonly projects: () => ProjectsList | null = () => null,
		/** The task a card of the screen names (By project's rows by their own ids). */
		private readonly taskOf: (id: string) => TaskItem | null = (id) => this.reader().item(id),
	) {
		this.look = { date: core.days.today(), shown: ENTRY_LISTS };
		const counted: WriteLine = {
			push: (job) => {
				this.pushed++;
				this.queue.push(job);
			},
			idle: () => this.queue.idle(),
		};
		this.session = new QuickEntrySession(core.tasks, this.viewOf(this.look), counted);
	}

	/** Where the plus opens a field on the screen showing `shown`; null where it opens none (a list writing by parts with none that takes it). */
	plus(dayOffset: number, shown: readonly ListId[]): Destination | null {
		const asked = this.asking(dayOffset, shown);
		return asked.openFromPlus() ? this.fieldOf(asked.state, dayOffset).at : null;
	}

	end(list: ListId, dayOffset: number): Destination {
		const asked = this.asking(dayOffset);
		asked.openAtEnd(list);
		return this.fieldOf(asked.state, dayOffset).at;
	}

	/** Where a double click above section `section`'s header opens a field (the core's `openAbove`); null for a section the list no longer has. */
	above(list: ListId, dayOffset: number, section: string): Destination | null {
		const group = this.cards(list, dayOffset).groupOf(section);
		if (group === undefined) return null;
		const asked = this.asking(dayOffset);
		asked.openAbove(list, group);
		return this.fieldOf(asked.state, dayOffset).at;
	}

	/** A new last subtask of `id`: on the full screen there, else in the list that shows it, else in its menu's stack (a calendar's task): the core's `subtaskSpot`. */
	subtask(id: string, dayOffset: number, from: MenuFrom): EntryField {
		if (onFull(from)) return fullField(id, null, dayOffset);
		const asked = this.asking(dayOffset);
		asked.open(asked.subtaskSpot(this.item(id).key, id));
		const field = this.fieldOf(asked.state, dayOffset);
		return { ...field, at: { ...field.at, under: id } };
	}

	/** The field a level in or out by the session's own shift (`indent`), as far as its neighbours let it, and what is set there; null where the bar offers no such shift. */
	shift(field: EntryField, draft: EntryDraft, text: string, by: 1 | -1): EntryShift | null {
		const state = this.follow(field, draft, text);
		const offered = state.bar.some((group) => group.actions.some((action) => action.id === (by > 0 ? "indent" : "outdent") && !action.disabled));
		if (!offered) return null;
		this.session.indent(by);
		this.field = { ...this.fieldOf(this.session.state, field.at.dayOffset), renaming: field.renaming };
		return { field: this.field, draft: this.draftOf(this.session.state!) };
	}

	rename(id: string, from: MenuFrom, dayOffset: number): RenameStart {
		if (onFull(from)) return this.renameAt(fullField(id, id, dayOffset));
		const asked = this.asking(dayOffset);
		const item = this.item(id);
		const spot = asked.renameSpot(item, from === "stack", id);
		if (!spot && asked.renamesInDone(item)) return this.renameAt(doneField(id, dayOffset));
		if (!spot) throw new Error(`no place to rename ${id}`);
		asked.open(spot, item);
		const state = asked.state!;
		const opened = this.fieldOf(state, dayOffset);
		/** A task's own card is renamed by the id its row is drawn by (By project's, a task in two parts). */
		const field = opened.renaming === item.id ? { ...opened, renaming: id } : opened;
		if (field.renaming !== null && field.renaming !== id) this.stepsOn.set(field.renaming, id);
		else if (field.renaming !== null) this.stepsOn.delete(field.renaming);
		return { field, draft: this.draftOf(state), text: state.text };
	}

	/** A rename at a field that stands off the lists, as it opens. */
	private renameAt(field: EntryField): RenameStart {
		const state = this.follow(field, null, null);
		return { field, draft: this.draftOf(state), text: state.text };
	}

	/** The screen let `field` go without a commit: its live session ends as Escape ends it. A field already followed by another (a commit's next) is no longer live, and ending it ends nothing. */
	ended(field: EntryField): void {
		if (this.field !== field) return;
		if (this.session.state) this.session.escape();
		this.field = null;
	}

	/** Where the full screen of `id` draws the live field: its title, a card's place, or a new subtask's (the core's `stackEntry`). */
	fullEntry(id: string): FullEntryAt | null {
		const item = this.reader().item(id);
		const at = item && this.field?.full ? this.session.stackEntry(item)?.at : null;
		if (!at) return null;
		return at.kind === "title" ? { kind: "title" } : { kind: at.kind, index: at.index, depth: at.level };
	}

	/** The field opened where `field` names, as the core opens it: the session there, and its place among the drawn rows. */
	at(field: EntryField): EntryField {
		const state = this.follow(field, null, null);
		this.field = { ...this.fieldOf(state, field.at.dayOffset), renaming: field.renaming, stack: field.stack, ...(field.full ? { full: true } : {}), ...(field.drawnIn ? { drawnIn: field.drawnIn } : {}) };
		return this.field;
	}

	/** What is set once the flag's label `name` is tapped, as the core's quick entry toggles it. */
	label(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft {
		this.follow(field, draft, text);
		this.session.toggleLabel(name);
		return this.draftOf(this.session.state!);
	}

	/** What is set once the bar's Project page's `name` is tapped, as the core's quick entry toggles it. */
	project(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft {
		this.follow(field, draft, text);
		this.session.toggleProject(name);
		return this.draftOf(this.session.state!);
	}

	/** What a new field at `field` starts with: the session opened there, as the core sets it (a project's screen, a list's part). */
	draft(field: EntryField): EntryDraft {
		return this.draftOf(this.follow(field, null, null));
	}

	bar(field: EntryField, draft: EntryDraft, text: string): EntryBar {
		const state = this.follow(field, draft, text);
		return {
			bar: state.bar,
			labels: state.marks.tiles.labels.map((tile) => ({ name: tile.mark.name, title: labelTitle(tile.mark.name), color: tile.mark.color, on: tile.on })),
			tint: state.marks.tint,
			project: projectPageOf(state.project?.page ?? NO_PROJECT_PAGE),
			where: state.place && { id: state.place.kind, title: this.core.tasks.placementTitle(state.place) },
			places: state.places.map((choice) => ({ id: choice.kind, title: choice.kind === "date" ? null : this.core.tasks.listName(choice.kind), on: choice.on })),
			date: { today: this.core.days.today(), first: this.core.days.firstDueDay(), picked: state.place && this.core.tasks.dayOfPlacement(state.place) },
			repeat: repeatPageFor(state.repeatDay, state.repeat),
		};
	}

	place(field: EntryField, choice: PlaceId, date: string | null, reach: readonly ListId[]): EntryField {
		this.follow(field, null, null);
		const move = this.session.choosePlace(this.placementOf(choice, date));
		if (!move) return field;
		const home = { ...field.at, away: undefined };
		const dayOffset = move.day === null ? field.at.dayOffset : this.core.days.offset(this.core.days.today(), move.day);
		this.look.date = this.dateOf(dayOffset);
		const moved = this.landed(field, home, dayOffset, reach);
		this.field = moved;
		return moved;
	}

	commit(field: EntryField, text: string, draft: EntryDraft, next: boolean): EntryCommit {
		const before = this.follow(field, draft, text);
		const renamed = before.renaming;
		const pushed = this.pushed;
		if (next) this.session.enter();
		else this.session.blur();
		const written = this.pushed > pushed;
		const after = this.session.state;
		const pending = this.session.renamed.find((rename) => rename.id === renamed?.id);
		this.field = after ? this.nextOf(field, after) : null;
		return {
			write: written ? this.queue.idle().then(() => this.refresh()) : null,
			face: renamed && pending && written ? { ...this.pendingFace(this.drawing.face(renamed, null), pending.title, before.marks.colors, before.over?.line ?? null), id: field.renaming ?? renamed.id } : null,
			next: this.field,
			draft: after ? this.draftOf(after) : NO_DRAFT,
		};
	}

	/**
	 * A renamed card as it shows until the write is drawn (F298): its new title, and its title's line with it where it shows
	 * no step; a step renamed on its folded card, the card's two lines as typed (`over`, its small line; issue #99).
	 */
	private pendingFace(face: CardFace, title: string, colors: readonly string[], over: string | null): CardFace {
		if (over !== null) return { ...face, title: over, step: title, colors, parts: textParts(title) };
		return { ...face, title, colors, parts: face.step === null ? textParts(title) : face.parts };
	}

	/**
	 * The field open after a commit: where the session stands; but a field kept where it stood while it writes elsewhere
	 * (a list out of reach) stays so, as the next one types to the same place.
	 */
	private nextOf(field: EntryField, after: EntryState): EntryField {
		if (field.full) return { ...this.fieldOf(after, field.at.dayOffset), stack: false, full: true };
		return field.at.away ? { ...field, renaming: after.renaming?.id ?? null } : this.fieldOf(after, field.at.dayOffset);
	}

	/** The field a place moved to: where the session now stands, or kept where it stood when the screen can't bring that list into sight. */
	private landed(field: EntryField, home: Destination, dayOffset: number, reach: readonly ListId[]): EntryField {
		const at = this.fieldOf(this.session.state, dayOffset).at;
		return reach.includes(at.list) ? { ...field, at } : { ...field, at: { ...home, away: { list: at.list, dayOffset } } };
	}

	/**
	 * The live session at the engine's `field`, with its bar set as `draft` and `text` typed (null: as they stand). The same
	 * field shifted takes the session's own shifts; another field is opened afresh, the one open before dropped as Escape
	 * drops it (what Enter queued is still written).
	 */
	private follow(field: EntryField, draft: EntryDraft | null, text: string | null): EntryState {
		if (!this.field || placeOf(this.field) !== placeOf(field)) this.open(field);
		else this.shiftBy((field.at.depth ?? 0) - (this.field.at.depth ?? 0));
		this.field = field;
		if (draft) this.setDraft(draft);
		if (text !== null && this.session.state?.text !== text) this.session.type(text);
		return this.session.state!;
	}

	private shiftBy(by: number): void {
		for (let n = 0; n < Math.abs(by); n++) this.session.indent(by > 0 ? 1 : -1);
	}

	private open(field: EntryField): void {
		if (this.session.state) this.session.escape();
		const { at } = field;
		const away = at.away;
		this.look.date = this.dateOf(away?.dayOffset ?? at.dayOffset);
		this.look.shown = this.lists();
		const session = this.session;
		if (field.full || field.drawnIn) this.openInStack(field);
		else if (field.renaming !== null) this.openRename(field);
		else if (away) session.openAtEnd(away.list);
		else if (field.stack) session.open({ kind: "stack", parent: this.item(at.under!).key });
		else if (at.at !== undefined) session.openSlot(this.core.tasks.newSlot(this.look.date, at.at));
		else if (at.under !== undefined) session.open(session.subtaskSpot(this.item(at.under).key, at.under));
		else {
			const gap = this.cards(at.list, at.dayOffset).gapOf(at);
			if (gap) session.open({ kind: "list", column: at.list, place: gap });
			else session.openAtEnd(at.list);
		}
	}

	/** A field on the full screen or on a card of Done: the stack of the task renamed (its title or its card), or of the task a new subtask goes under. */
	private openInStack(field: EntryField): void {
		const renamed = field.renaming === null ? null : this.item(field.renaming);
		this.session.open({ kind: "stack", parent: (renamed ?? this.item(field.at.under!)).key }, renamed ?? undefined);
	}

	/** A rename's field at its own card, moved where the bar's place sends it. */
	private openRename(field: EntryField): void {
		const item = this.item(this.stepsOn.get(field.renaming!) ?? field.renaming!);
		const spot = this.session.renameSpot(item, field.stack, field.renaming!);
		if (!spot) throw new Error(`no place to rename ${item.id}`);
		this.session.open(spot, item);
		const { at } = field;
		const target = at.away ? this.placementOfList(at.away.list, at.away.dayOffset) : null;
		if (target) this.session.choosePlace(target);
	}

	private setDraft(draft: EntryDraft): void {
		const state = () => this.session.state!;
		if (!sameNames(draft.labels, state().labels)) this.session.setLabels(draft.labels);
		if (draft.projects !== null) this.setProjects(draft.projects);
		if (draft.descriptionLine !== null && draft.descriptionLine !== state().description) {
			this.session.openDescription();
			this.session.typeDescription(draft.descriptionLine);
		}
		if (draft.overLine && draft.overLine.text !== state().over?.text) this.session.typeOver(draft.overLine.text);
		if (draft.section !== (state().section === true) && state().section !== null) this.session.toggleSection();
		if (!sameRule(draft.repeat, state().repeat)) this.session.setRepeat(draft.repeat);
	}

	private setProjects(names: readonly string[]): void {
		const has = this.projectsOf(this.session.state);
		if (has.length === names.length && has.every((name, i) => name === names[i])) return;
		this.session.setProject(null);
		for (const name of names) this.session.toggleProject(name);
	}

	private projectsOf(state: EntryState | null): readonly string[] {
		return (state?.project?.page.options ?? []).filter((option) => option.checked).map((option) => option.project.name);
	}

	private draftOf(state: EntryState): EntryDraft {
		return { labels: state.labels, projects: state.project && this.projectsOf(state), descriptionLine: state.description, section: state.section === true, repeat: state.repeat, ...(state.over && { overLine: { prefix: state.over.prefix, text: state.over.text } }) };
	}

	/** The engine's field for the core's: a list's gap as the card it goes before, a slot as its minute, a stack by its task. */
	private fieldOf(state: EntryState | null, dayOffset: number): EntryField {
		if (!state) throw new Error("no field");
		const { spot } = state;
		const renaming = state.renaming?.id ?? null;
		const date = this.dateOf(dayOffset);
		if (spot.kind === "slot") return { at: { list: "day", before: null, dayOffset, at: this.core.days.boundary().spanOf(spot.slot, date).start }, renaming, stack: false };
		if (spot.kind === "stack") return { at: { list: "day", before: null, dayOffset, under: spot.parent.id }, renaming, stack: true };
		const list = spot.column as ListId;
		return { at: { list, dayOffset, ...this.cards(list, dayOffset).destinationOf(spot.place) }, renaming, stack: false };
	}

	/** The lists a task's card is looked for in: By project's while the screen draws it (its hidden columns hold the same tasks, #190), else the funnel's. */
	private lists(): readonly ListId[] {
		return this.projects() ? BY_PROJECT : ENTRY_LISTS;
	}

	/** A session that writes nothing, over the screen of `dayOffset` showing `shown`: where a new field would open. */
	private asking(dayOffset: number, shown: readonly ListId[] = this.lists()): QuickEntrySession {
		return new QuickEntrySession(this.core.tasks, this.viewOf({ date: this.dateOf(dayOffset), shown }), NO_WRITES);
	}

	/** What the quick entry reads of the screen: each list's cards and sections as the core's held read draws them on `look`'s day. */
	private viewOf(look: Look): QuickEntryView {
		const column = (list: EntryList) => this.drawing.column(this.reader().screen(look.date), list as DropColumn);
		const cards = (list: EntryList) => (list === "projects" ? (this.projects()?.entryLook().cards ?? []) : new ListCards(column(list)).cards);
		return {
			cards,
			sections: (list) => (list === "projects" ? (this.projects()?.entryLook().sections ?? []) : column(list).groups.filter((group) => group.header).map((group) => group.name)),
			parts: (list) => (list === "projects" ? (this.projects()?.entryLook().parts ?? []) : []),
			sectioned: (list) => list !== "projects" && column(list).sections !== null,
			day: () => look.date,
			today: () => this.core.days.today(),
			shown: () => look.shown,
			fresh: async (beforeShow) => {
				await this.refresh();
				beforeShow?.(cards);
			},
			onChange: () => undefined,
			filter: () => this.filter(),
		};
	}

	private cards(list: ListId, dayOffset: number): ListCards {
		if (list === "projects") return this.projects()?.cards() ?? new ListCards({ groups: [] });
		const date = this.dateOf(dayOffset);
		return new ListCards(this.drawing.column(this.reader().screen(date), list), null, (group) => this.drawing.headerRow(list, date, group));
	}

	private placementOf(choice: PlaceId, date: string | null): Placement {
		if (choice === "date") return this.core.tasks.placementOfDay(date ?? this.core.days.today());
		return { kind: choice };
	}

	private placementOfList(list: ListId, dayOffset: number): Placement | null {
		const column = screenListColumn(list);
		return column && this.core.tasks.placementOfColumn(column, this.dateOf(dayOffset));
	}

	private item(id: string): TaskItem {
		const item = this.taskOf(id);
		if (!item) throw new Error(`no task ${id}`);
		return item;
	}

	private dateOf(dayOffset: number): LocalDate {
		return this.core.days.step(this.core.days.today(), dayOffset);
	}
}

/** The same names in the same order. */
function sameNames(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((name, i) => name === b[i]);
}
