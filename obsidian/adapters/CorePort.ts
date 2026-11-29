import { type AssistantOffer, type AssistantOutcome, canPick, endsSelection, keyId, liftedPicks, NO_PICKS, type PickKeys, type Picks, type PickTap, pressedBeside, setPicking, tapPick, DIVIDER_SNAP, type ColumnList, groupPlaceOf, SectionNameEntry, levelRange, sameSlot, type CalendarEvent, type CalendarService, dividerAt, type DividerStop, LIST_WIDTHS, listShareOf, type ListWidths, listWidths, type Clock, type DayEvents, type DayChange, type DayService, type DropColumn, type DroppedTask, type DropTo, type LocalDate, listCardMenuFrom, type MenuFrom as CoreMenuFrom, originOf, type ScreenReader, type ShownChange, type TaskItem, type TaskService, type UndoOutcome, undoNotice, type ViewChoice, type ViewMode, type ViewLayout, type LayoutWidths, layoutWidths, layoutShareAt, projectNodeOf, type ProjectsNodeId, RepeatPage as CoreRepeatPage, type RepeatRule, type UndoService, type FunnelView, type ListPlace, type ProjectsDrop, projectsTakes, projectsDrop, type ProjectsRow, type CalendarPoll, StaleTaskError } from "../../core/application/contracts";
import type { Answer, AnswerField, ListAbilities, ShownList, FoundGroup, MoreRow, Revealed, TaskMenuModel, FullEntryAt, FullTask, RepeatChange, RepeatPage, ScreenContext, SectionNameEnd, Destination, Edge, EntryBar, EntryCommit, EntryDraft, EntryField, LevelRange, ListId, MenuAction, MenuFrom, MenuModel, Now, PlaceId, RenameStart, ScreenData, ScreenPort, FunnelList, CarryEnd, ProjectsData, TreeLanding } from "../ui/engine/port";
import { CoreEntry } from "./CoreEntry";
import { FullScreens } from "./FullScreens";
import { WriteQueue } from "./WriteQueue";
import { ListCards } from "./ListCards";
import { bulkMenuModelOf, menuModelOf, repeatPageEdited } from "./menuModel";
import { NO_PROJECTS, projectsDataOf } from "./projectsModel";
import { ProjectsList } from "./ProjectsList";
import { ScreenDrawing, type ScreenSource } from "./ScreenDrawing";

/** The core's services `CorePort` forwards to, as `composeCore` gives them. */
export interface CorePortServices {
	readonly tasks: TaskService;
	readonly days: DayService;
	readonly calendars: CalendarService;
	readonly undo: UndoService;
	readonly clock: Clock;
	/** A write that failed: the host says so, as the old screen does (a notice). */
	readonly onError: (error: unknown) => void;
	/** Where the tasks file is looked for, as the settings name it: what the screen says when it is missing. */
	readonly tasksFile: () => string;
	/** What leaves the screen for another tab or app: the host's. */
	readonly opens: ScreenOpens;
	/** The assistant's rows of «⋯» and their runs, as the host keeps them; none where no model is served. */
	readonly more?: MoreAssistant;
}

/** The tasks file at a task's line (Open in Obsidian, F126), Apple's Calendar at an event (Open in Calendar). */
export interface ScreenOpens {
	line(line: number): void | Promise<void>;
	event(event: CalendarEvent): void;
}

/**
 * What «⋯» gets of the assistant (F261–F266): the core's offers for «⋯», whether a run waits, their changes, and a tap on
 * a row, which the host runs and whose answer it shows wherever Max is by then.
 */
export interface MoreAssistant {
	offers(): readonly AssistantOffer[];
	readonly busy: boolean;
	onChange(listener: () => void): () => void;
	press(actionId: string): void;
	stop(actionId: string): void;
}

/**
 * A move as the core takes it: a drop (the task and where it was dragged from, where it is let go, the screen's day), a
 * time written as it is (a let-go dot's `at` and `end`), or none at all (let go where it was lifted).
 */
type CoreMove =
	| { readonly kind: "drop"; readonly tasks: readonly DroppedTask[]; readonly to: DropTo; readonly day: LocalDate }
	| { readonly kind: "slot"; readonly key: TaskItem["key"]; readonly slot: NonNullable<TaskItem["slot"]>; readonly day: LocalDate }
	| { readonly kind: "projects"; readonly cards: readonly ProjectsDrop[]; readonly place: ListPlace }
	| { readonly kind: "home" };

/** Where a screen stands, for its view: on a wide screen or not, and the note whose block it is (null: the main screen). */
export interface ScreenPlace {
	readonly wide: boolean;
	readonly note: string | null;
}

const MAIN_NARROW: ScreenPlace = { wide: false, note: null };

/** The Repeat page's rule written as the menu closes, as the core's `RepeatPage` says: once, never the task's own rule again. */
async function repeatWrite(item: TaskItem, rule: RepeatRule | null, write: (rule: RepeatRule | null) => Promise<void>): Promise<void> {
	let written: Promise<void> = Promise.resolve();
	const page = new CoreRepeatPage(item, (end) => (written = write(end)));
	if (rule === null) page.remove();
	else page.change(rule);
	page.close();
	await written;
}

/** Whose menu a tap came from: one task's (its Repeat page writes as the core's `RepeatPage` says) or the picked tasks' (the core's `setRepeatAll`, one write). */
type MenuOf = "one" | "picked";

/** The context of every task: no project chosen. */
const EVERY = "";

/** A card and its place, as one key. */
const readyKey = (id: string, to: Destination): string => JSON.stringify([id, to.before, to.depth ?? null, to.section ?? null]);

const COLUMNS: Readonly<Record<FunnelList, DropColumn>> = { inbox: "inbox", backlog: "backlog", soon: "soon", day: "day" };
/** No filter: every task's context. */
const NO_FILTER = { node: null, project: null } as const;

/** The column of the core a list is, where a task is carried and typed into; Done and By project are none (Done's cards are only tapped, By project's go by their parts). */
const DROP_COLUMNS: Readonly<Record<ShownList, DropColumn | null>> = { ...COLUMNS, done: null, projects: null };
/** By project's cards are carried and typed in by their parts, and picked as their tasks' own columns allow (F235, Decision 175). */
const BY_PROJECT_DOES: ListAbilities = { pick: true, carry: true, type: true };
/** Whether a found task's list draws Done in sight. */
const SHOWS_DONE: Readonly<Record<ShownList, boolean>> = { done: true, inbox: false, backlog: false, soon: false, day: false, projects: false };
/** The list a found task's screen shows it in. */
const FOUND_LIST: Readonly<Record<"done" | "inbox" | "backlog" | "soon", ShownList>> = { done: "done", inbox: "inbox", backlog: "backlog", soon: "soon" };

/**
 * What every screen's port over the core shares (Decision 145): the core's held read of the file, taken anew when the
 * core says the tasks changed, its reads within each project, the calendars' events, the one write queue, and the core's
 * subscriptions. Each mounted screen has a port of its own over it (`CorePort.within`), in that screen's context.
 */
class CoreReads {
	readonly drawing: ScreenDrawing;
	readonly queue: WriteQueue;
	private readonly screens = new Set<CorePort>();
	/** The main screen's projects (the panel, the filter), a wide screen's and a narrow one's, as last read. */
	private readonly funnels = new Map<boolean, ProjectsData>();
	/** The projects a screen has asked for, a wide one and a narrow one: read again with every read of the file. */
	private readonly wanted = new Set<boolean>();
	/** The calendars kept fresh while a screen is on view (`keepFresh`, the host's); none until the host asks. */
	private poll: CalendarPoll | null = null;
	private readonly events = new Map<LocalDate, DayEvents>();
	private readonly asked = new Set<LocalDate>();
	private readonly offs: (() => void)[];
	/** The same read within each project a screen is drawn in (`ScreenReader.within`), kept until the next read. */
	private readonly readers = new Map<string, ScreenReader>();
	/** The next held read asked for and not begun yet: every ask before it begins shares it. */
	private queued: Promise<void> | null = null;
	private reads: Promise<void> = Promise.resolve();

	constructor(
		readonly core: CorePortServices,
		/** The core's held read of the file, every task. */
		private base: ScreenReader,
	) {
		this.drawing = new ScreenDrawing(core.tasks, core.days, core.calendars, core.tasksFile);
		this.queue = new WriteQueue(core.onError);
		this.offs = [core.tasks.onChange(() => void this.refresh()), core.tasks.onShownChange((change) => this.settingsChanged(change)), core.days.onDayChange((change) => this.dayChanged(change)), core.undo.onChange(() => this.changed()), core.calendars.onChange(() => this.forgetEvents()), ...(core.more ? [core.more.onChange(() => this.changed())] : [])];
	}

	/** A screen's port in `context`, told of every change from now on. */
	view(fixed: ScreenContext | null, screen: ScreenPlace): CorePort {
		const view = new CorePort(this, fixed, screen);
		this.screens.add(view);
		return view;
	}

	/** A screen gone: a note's By project list no screen fixed to its node draws any more is read no more. */
	release(view: CorePort): void {
		this.screens.delete(view);
		const node = view.fixedNode();
		if (node !== null && ![...this.screens].some((other) => other.fixedNode() === node)) this.fixedLists.delete(node);
	}

	dispose(): void {
		for (const off of this.offs) off();
		this.screens.clear();
		this.poll?.stop();
		this.poll = null;
	}

	/** The calendars kept fresh by the core's polling (F109) from now until `dispose`: each tick reads the shown days' events anew. */
	keepFresh(hidden: () => boolean): CalendarPoll {
		this.poll?.stop();
		this.poll = this.core.calendars.keepFresh({ refresh: () => this.refreshEvents(), hidden });
		return this.poll;
	}

	/** Refresh now (F276): through the polling, which asks the phone first; without it, the day's events fetched afresh. */
	refreshSources(): Promise<void> {
		return this.poll ? this.poll.refreshNow() : this.refreshEvents();
	}


	/** The held read within `context`: the same read, another filter, at once. */
	reader(context: string): ScreenReader {
		if (context === EVERY) return this.base;
		let within = this.readers.get(context);
		if (!within) {
			within = this.base.within(context);
			this.readers.set(context, within);
		}
		return within;
	}

	/** A held read of the file begun after this ask, every screen told once it is in; asks before it begins share it. */
	refresh(): Promise<void> {
		if (this.queued) return this.queued;
		const run = this.reads.then(async () => {
			this.queued = null;
			const base = await this.core.tasks.reader(null);
			await Promise.all([...this.fixedLists.keys()].map((node) => this.readFixed(node)));
			this.base = base;
			this.readers.clear();
			this.changed();
			for (const wide of [...this.funnels.keys()].filter((kept) => !this.wanted.has(kept))) this.funnels.delete(wide);
			await Promise.all([...this.wanted].map((wide) => this.askView(wide)));
		});
		this.queued = run;
		this.reads = run.catch(() => undefined);
		return run;
	}

	/** The main screen's projects on a `wide` screen or a narrow one: the device's as the core read them last, asked again in the background. */
	projectsOf(wide: boolean): ProjectsData {
		this.wanted.add(wide);
		const kept = this.funnels.get(wide);
		if (kept) return kept;
		void this.askView(wide);
		return NO_PROJECTS;
	}

	/** The device's filter, the panel and By project's list as the core reads them now; every screen told when they differ. */
	async askView(wide: boolean): Promise<void> {
		this.wanted.add(wide);
		const funnel = await this.core.tasks.funnelView(wide);
		const lists = await this.askProjects(funnel);
		const projects = projectsDataOf(funnel);
		this.treeRows = funnel.panel?.rows ?? [];
		if (!lists && JSON.stringify(projects) === JSON.stringify(this.funnels.get(wide))) return;
		this.funnels.set(wide, projects);
		this.changed();
	}

	/** By project's list of the node the main screen is filtered by, read again while the mode draws it (F229); dropped otherwise. Whether there is one. */
	private async askProjects(funnel: FunnelView): Promise<boolean> {
		if (funnel.view.source !== "projectsScreen") {
			this.projectLists.clear();
			return false;
		}
		const node = funnel.filter?.node;
		this.projectLists.set(node ?? EVERY, new ProjectsList(await this.core.tasks.projectsScreen(node)));
		return true;
	}

	/** The tree's rows as the core read them last: what a gap of the tree is counted over. */
	treeRows: readonly ProjectsRow[] = [];
	/** By project's list of each node the main screen draws it for (`EVERY` for All), as the core read it last; none while the mode draws none. */
	readonly projectLists = new Map<string, ProjectsList>();
	/** By project's list of each node a fixed screen (a note's block) draws it for, read again with every read of the file; null until first in. */
	private readonly fixedLists = new Map<string, ProjectsList | null>();

	/** By project's list of `node` for a screen fixed to it, as read with the last read of the file; null until it is first in. */
	fixedList(node: string): ProjectsList | null {
		if (this.fixedLists.has(node)) return this.fixedLists.get(node) ?? null;
		this.fixedLists.set(node, null);
		void this.readFixed(node).then(() => this.changed());
		return null;
	}

	/** `node`'s By project list read anew while a screen still draws it; a failed read keeps the last one. */
	private async readFixed(node: string): Promise<void> {
		try {
			const list = new ProjectsList(await this.core.tasks.projectsScreen(node === EVERY ? undefined : (node as ProjectsNodeId)));
			if (this.fixedLists.has(node)) this.fixedLists.set(node, list);
		} catch {
			if (this.fixedLists.get(node) === null) this.fixedLists.delete(node);
		}
	}

	/**
	 * The one way a write reaches the core: in the one write queue, after every write before it; one that fails reaches
	 * the host's notice (`onError`: «the task changed in the file», «tasks file not found») and resolves to `otherwise`,
	 * never rejected.
	 */
	async write<T>(job: () => Promise<T>, otherwise: T): Promise<T> {
		let result = otherwise;
		this.queue.push(async () => {
			result = await job();
		});
		await this.queue.idle();
		return result;
	}

	/** A write of the device's view (the mode, Subprojects, the panel, a carry): every screen reads its view again once it is kept. */
	async keepView<T>(job: () => Promise<T>, otherwise: T): Promise<T> {
		const result = await this.write(job, otherwise);
		await Promise.all([...this.wanted].map((wide) => this.askView(wide)));
		this.changed();
		return result;
	}

	eventsOf(date: LocalDate): DayEvents | null {
		const kept = this.events.get(date);
		if (kept || this.asked.has(date)) return kept ?? null;
		this.asked.add(date);
		const ask = this.core.calendars.events(date, "open");
		if (ask.cached) this.events.set(date, ask.cached);
		void ask.fresh?.().then((fresh) => {
			this.events.set(date, fresh);
			this.changed();
		});
		return ask.cached;
	}

	/**
	 * The calendars kept fresh while a screen is in sight (F109): the core's polling every refresh interval of the
	 * settings, the shown days' events fetched afresh at each tick; `hidden` is the host's word that no screen shows.
	 */
	/** Both sources fetched afresh (`refresh`), then every day drawn asks for its events again. */
	private async refreshEvents(): Promise<void> {
		const day = this.asked.values().next().value ?? this.core.days.today();
		await this.core.calendars.events(day, "refresh").fresh?.();
		this.forgetEvents();
	}

	eventNamed(id: string) {
		for (const day of this.events.values()) {
			const found = day.events.find((event) => event.id === id);
			if (found) return found;
		}
		return null;
	}

	/** A setting the screen shows changed: the tasks are read anew by `onChange`; what is drawn straight from the settings is drawn anew here, the calendars' events fetched anew. */
	private settingsChanged(change: ShownChange): void {
		if (change.calendars) this.forgetEvents();
		if (change.drawn || change.cards || change.timeline || change.gestures) void this.refresh();
	}

	/** A day ended: the lists read anew. Another hour for the day's start: every screen opens today afresh, its lists read in the new day. */
	private dayChanged(change: DayChange): void {
		void this.refresh();
		if (change === "moved") for (const view of this.screens) view.dayMoved();
	}

	private forgetEvents(): void {
		this.events.clear();
		this.asked.clear();
		this.changed();
	}

	private changed(): void {
		for (const view of this.screens) view.changed();
	}
}

/**
 * The engine's port over the core (spec 2026-11-18, Part 2.3; the audit, «What the core serves the port»): every read is
 * the core's held read (`TaskService.reader`), taken anew when the core says the tasks changed; every write a call of the
 * core's services; every rule the core's. It decides nothing: it turns the engine's words (a list, a card it goes before,
 * a depth, a minute) into the core's (a column, a gap, a key, a slot) and back. One port per mounted screen, in that
 * screen's context: what it reads, what a drop or a new task writes, go by its own context, never another screen's.
 */
export class CorePort implements ScreenPort {
	private readonly listeners = new Set<() => void>();
	private readonly todayListeners = new Set<() => void>();
	private readonly cache = new Map<string, ScreenData>();
	/** By project's drops as they will stand, asked while carried (`ready`), by the card and its place. */
	private readonly readied = new Map<string, ScreenData>();
	/** What each day was last read as, in each context: what the screen draws while a drag holds it still. */
	private readonly given = new Map<string, ScreenData>();
	private readonly entry: CoreEntry;
	private readonly fulls: FullScreens;
	/** Done is drawn: the screen stands at it. */
	private done = false;

	/** The node this screen is drawn in (`EVERY` for none): what its writes and menus go by. */
	private context = EVERY;
	/** The project a new task typed in this screen starts with. */
	private project: string | null = null;

	/** @internal Made by `CoreReads.view`. */
	constructor(
		private readonly shared: CoreReads,
		/** The context this screen is fixed to (a note's block); null: the main screen, drawn in the device's filter. */
		private readonly fixed: ScreenContext | null,
		/** Where the screen stands: its view is the main screen's, or the block's of its note. */
		private readonly screen: ScreenPlace,
	) {
		if (fixed) this.use(fixed);
		this.entry = new CoreEntry(shared.core, shared.drawing, () => this.reader, () => this.refresh(), shared.queue, () => this.filter(), () => this.projectsList(), (id) => this.item(id));
		this.fulls = new FullScreens(shared.core.tasks, shared.drawing, () => this.reader, (job) => this.written(job, undefined));
	}

	/** The port over `core`, once the file is read, in every task's context. */
	static async open(core: CorePortServices): Promise<CorePort> {
		const reads = new CoreReads(core, await core.tasks.reader(null));
		/** The device's filter read before the first screen draws: it opens in it, never in every task first. */
		await Promise.all([reads.askView(true), reads.askView(false)]);
		return reads.view(null, MAIN_NARROW);
	}

	/** Another screen's port over the same read, fixed to `context` (without one, a main screen in the device's filter), standing at `screen` (the main screen, a narrow one, when absent). */
	within(context?: ScreenContext, screen: ScreenPlace = MAIN_NARROW): CorePort {
		return this.shared.view(context ?? null, screen);
	}

	/** The node a fixed screen (a note's block) is drawn for; null for a main screen. */
	fixedNode(): string | null {
		return this.fixed ? (this.fixed.node ?? EVERY) : null;
	}

	/** This screen's port is let go: its screen is gone. */
	release(): void {
		this.listeners.clear();
		this.todayListeners.clear();
		this.shared.release(this);
	}

	/** Lets go of the core's subscriptions: every screen is gone (the plugin unloads). */
	dispose(): void {
		this.listeners.clear();
		this.shared.dispose();
	}

	/** @internal The read changed: drawn anew. */
	changed(): void {
		this.cache.clear();
		this.readied.clear();
		for (const listener of this.listeners) listener();
	}

	private get core(): CorePortServices {
		return this.shared.core;
	}

	private get drawing(): ScreenDrawing {
		return this.shared.drawing;
	}

	private get reader(): ScreenReader {
		return this.shared.reader(this.context);
	}

	private refresh(): Promise<void> {
		return this.shared.refresh();
	}

	/** A write of the tasks file, the one way (`CoreReads.write`): the file is read anew after it, whether it was written or failed. */
	private async written<T>(job: () => Promise<T>, otherwise: T): Promise<T> {
		const result = await this.shared.write(job, otherwise);
		await this.refresh();
		return result;
	}

	/** A write of the device's view, the one way (`CoreReads.keepView`). */
	private viewWritten(job: () => Promise<void>): Promise<void> {
		return this.shared.keepView(job, undefined);
	}

	/** A task the screen drew that the file no longer has as it was: changed or gone from outside since (`TaskItem.id`). */
	private changedOutside(id: string): boolean {
		return this.item(id) === null && this.shared.eventNamed(id) === null;
	}

	private eventsOf(date: LocalDate): DayEvents | null {
		return this.shared.eventsOf(date);
	}

	read(dayOffset: number, context?: ScreenContext): ScreenData {
		this.use(context);
		return this.drawnNow(dayOffset);
	}

	/** The screen of the day `dayOffset` in the context it is drawn in now: what the port's own answers start from, never another context's. */
	private drawnNow(dayOffset: number): ScreenData {
		const key = `${dayOffset}@${this.now().minute}#${this.context}${this.done ? "+done" : ""}`;
		let data = this.cache.get(key);
		if (!data) {
			if (this.cache.size > 16) this.cache.clear();
			const date = this.dateOf(dayOffset);
			const screen = this.reader.screen(date);
			data = this.withProjects(this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date), done: this.done }, this.plates()));
			this.cache.set(key, data);
		}
		if (this.given.size > 16) this.given.clear();
		this.given.set(this.givenKey(dayOffset), data);
		return data;
	}

	view(): ViewChoice {
		return this.reader.view(this.screen.wide, this.screen.note);
	}

	projects(wide: boolean): ProjectsData | null {
		return this.fixed ? null : this.shared.projectsOf(wide);
	}

	pickNode(node: string, wide: boolean): Promise<void> {
		return this.viewWritten(() => this.core.tasks.pickProjectNode(node, wide));
	}

	/** The project named `name` chosen, its branch unfolded so its row shows (the stand's command, a search hit's path); null: none. */
	chooseProject(name: string | null): Promise<void> {
		return this.viewWritten(() => (name === null ? this.core.tasks.clearProjectFilter() : this.core.tasks.selectProjectNode(projectNodeOf(name))));
	}

	clearFilter(): Promise<void> {
		return this.viewWritten(() => this.core.tasks.clearProjectFilter());
	}

	setPanel(open: boolean): Promise<void> {
		return this.viewWritten(() => this.core.tasks.setProjectsPanel(open));
	}

	renameProject(from: string, to: string): Promise<boolean> {
		return this.written(() => this.core.tasks.renameProject(from, to), false);
	}

	setProjectFolder(name: string, folder: boolean): Promise<void> {
		return this.written(async () => void (await this.core.tasks.setProjectFolder(name, folder)), undefined);
	}

	setProjectNote(name: string, link: string | null): Promise<void> {
		return this.written(() => this.core.tasks.setProjectNote(name, link), undefined);
	}

	deleteProject(name: string): Promise<void> {
		return this.written(() => this.core.tasks.deleteProject(name), undefined);
	}

	treeLanding(gap: number, shift: number, lifted: string | null): TreeLanding | null {
		const rows = this.shared.treeRows;
		if (lifted !== null && !rows.some((row) => row.node === lifted)) return null;
		const landing = projectsDrop(rows, gap, shift, lifted);
		return { depth: landing.depth, moves: landing.moves };
	}

	moveProject(node: string, gap: number, shift: number): Promise<void> {
		const rows = this.shared.treeRows;
		const name = rows.find((row) => row.node === node)?.project?.name;
		if (name === undefined) return Promise.resolve();
		return this.written(() => this.core.tasks.moveProject(name, projectsDrop(rows, gap, shift, node).place), undefined);
	}

	createProject(name: string, gap: number, shift: number): Promise<boolean> {
		return this.written(async () => {
			try {
				return (await this.core.tasks.createProject(name, projectsDrop(this.shared.treeRows, gap, shift, null).place)) !== null;
			} finally {
				await this.core.tasks.endProjectName();
			}
		}, false);
	}

	startCarry(ids: readonly string[], plus: boolean, wide: boolean): Promise<void> {
		const keys = ids.flatMap((id) => this.item(id)?.key ?? []);
		return this.shared.write(() => this.core.tasks.startCarry({ keys, ...(plus ? { plus } : {}) }, wide), undefined);
	}

	carryAt(edge: boolean, node: string | null): Promise<number | null> {
		return this.shared.keepView(async () => (await this.core.tasks.carryAt({ edge, node }, this.core.clock.now().getTime())).wait, null);
	}

	carryOnNode(node: string): Promise<void> {
		return this.viewWritten(() => this.core.tasks.carryOnNode(node));
	}

	endCarry(how: CarryEnd): Promise<void> {
		return this.viewWritten(() => this.core.tasks.endCarry(how));
	}

	/** A mode picked: the main screen's, or in a note's block every block's (the core's `setNoteViewMode`). */
	setViewMode(mode: ViewMode): Promise<void> {
		return this.viewWritten(() => (this.screen.note === null ? this.core.tasks.setViewMode(mode) : this.core.tasks.setNoteViewMode(mode)));
	}

	layoutWidths(layout: ViewLayout, share: number, viewWidth: number, dividerWidth: number): LayoutWidths | null {
		return layoutWidths(layout, share, viewWidth, dividerWidth);
	}

	layoutShareAt(layout: ViewLayout, at: number, viewWidth: number, dividerWidth: number): number | null {
		return layoutShareAt(layout, at, viewWidth, dividerWidth);
	}

	/** The calendars kept fresh while the host's screens are on view (F109); the host wakes it and stops it with the plugin. */
	keepFresh(hidden: () => boolean): CalendarPoll {
		return this.shared.keepFresh(hidden);
	}

	refreshSources(): Promise<void> {
		return this.shared.refreshSources();
	}

	toggleSubprojects(): Promise<void> {
		return this.viewWritten(() => this.core.tasks.toggleSubprojects());
	}

	onDayStartMoved(listener: () => void): () => void {
		this.todayListeners.add(listener);
		return () => this.todayListeners.delete(listener);
	}

	/** @internal The day starts at another hour now. */
	dayMoved(): void {
		for (const listener of this.todayListeners) listener();
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	now(): Now {
		const minute = this.core.days.boundary().offsetOf(this.core.days.today(), this.core.clock.now());
		return { minute, label: this.core.days.clockAt(minute) };
	}

	preview(id: string, to: Destination, context?: ScreenContext): ScreenData {
		this.use(context);
		if (this.changedOutside(id)) return this.given.get(this.givenKey(to.dayOffset)) ?? this.read(to.dayOffset);
		const move = this.moveOf(id, to);
		const date = this.dateOf(to.dayOffset);
		if (!move || move.kind === "home") return this.drawnNow(to.dayOffset);
		if (move.kind === "projects") return this.readied.get(readyKey(id, to)) ?? this.drawnNow(to.dayOffset);
		if (move.kind === "slot") return this.drawn(date, { id, ...this.core.days.boundary().spanOf(move.slot, date) });
		const { screen } = this.reader.dropPreview(move.tasks, move.to, move.day);
		return this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date) }, this.plates());
	}

	/**
	 * By project's drop as it will stand (`projectsDropPreview`, which reads the file) asked while the card is carried, so
	 * the drop draws it at once (`preview`); a funnel's preview needs no asking. A place the core finds stale readies nothing.
	 */
	ready(id: string, to: Destination): void {
		const move = this.moveOf(id, to);
		const key = readyKey(id, to);
		if (move?.kind !== "projects" || this.readied.has(key)) return;
		const day = to.dayOffset;
		void this.core.tasks.projectsDropPreview(move.cards, move.place, this.node()).then((ahead) => {
			if (this.readied.size > 16) this.readied.clear();
			this.readied.set(key, this.withProjects(this.drawnNow(day), new ProjectsList(ahead.view)));
		}, () => undefined);
	}

	/** Nothing changes where the core leaves the task as it is: a card let go where it was lifted (`placeOfDrop`), a time it has already (`sameSlot`). */
	changes(id: string, to: Destination): boolean {
		if (this.changedOutside(id)) return true;
		const move = this.moveOf(id, to);
		const item = this.item(id);
		if (!move || !item || move.kind === "home") return false;
		if (move.kind === "projects") return true;
		if (move.kind === "slot") return !sameSlot(item.slot, move.slot);
		if (move.to.kind !== "time") return true;
		const landed = this.reader.dropPreview(move.tasks, move.to, move.day).landings[0];
		return !(landed?.kind === "timeline" && sameSlot(landed.item.slot, item.slot));
	}

	/** A task changed from outside while it is carried is taken anywhere: its drop is the core's to refuse, with its notice. */
	takes(id: string, to: Destination): boolean {
		if (this.changedOutside(id)) return true;
		const move = this.moveOf(id, to);
		if (!move) return false;
		if (move.kind === "projects") return projectsTakes(this.projectsList()!.view, move.cards, move.place);
		return move.kind !== "drop" || this.reader.takes(move.tasks.map((task) => task.from), move.to);
	}

	stretched(id: string, dayOffset: number, edge: Edge, minute: number, context?: ScreenContext): ScreenData {
		this.use(context);
		const date = this.dateOf(dayOffset);
		const span = this.reader.stretch(id, date, edge, minute);
		return this.drawn(date, span && { id, start: span.start, end: span.end > span.start ? span.end : null });
	}

	resized(id: string, dayOffset: number, edge: Edge, minute: number, least: number): Destination | null {
		const date = this.dateOf(dayOffset);
		const slot = this.reader.resizedSlot(id, date, edge, minute, least);
		if (!slot) return null;
		const span = this.core.days.boundary().spanOf(slot, date);
		return { list: "day", before: null, dayOffset, at: span.start, end: span.end };
	}

	move(id: string, to: Destination): Promise<void> {
		return this.written(async () => {
			if (this.changedOutside(id)) throw new StaleTaskError();
			const move = this.moveOf(id, to);
			if (!move || move.kind === "home") return;
			if (move.kind === "slot") await this.core.tasks.setSlot(move.key, move.slot);
			else if (move.kind === "projects") await this.core.tasks.dropInProjects(move.cards, move.place, this.node());
			else await this.core.tasks.drop(move.tasks, move.to, move.day, this.filter()?.node ?? null);
		}, undefined);
	}

	firstStepView(id: string, dayOffset: number, context?: ScreenContext): ScreenData {
		this.use(context);
		const item = this.item(id);
		const date = this.dateOf(dayOffset);
		if (!item) return this.drawnNow(dayOffset);
		const screen = this.core.tasks.firstStepScreen(this.reader.screen(date), item.key);
		return this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date) }, this.plates());
	}

	firstStep(id: string, text: string): Promise<void> {
		const item = this.item(id);
		return this.written(async () => {
			if (item) await this.core.tasks.firstStep(item.key, text);
		}, undefined);
	}

	fold(id: string): Promise<void> {
		const item = this.item(id);
		if (!item) return Promise.resolve();
		return this.written(() => this.core.tasks.toggleCollapsed(item.key), undefined);
	}

	sectionNameEnd(how: SectionNameEnd, text: string): string | null {
		let name: string | null = null;
		const entry = new SectionNameEntry((ended) => (name = ended));
		if (how === "enter") entry.enter(text);
		else if (how === "escape") entry.escape();
		else entry.blur();
		return name;
	}

	renameSection(list: ListId, dayOffset: number, section: string, name: string): Promise<void> {
		const found = this.sectionOf(list, dayOffset, section);
		const menu = found?.group.menu;
		if (!found || !menu?.rename) return Promise.resolve();
		return this.written(async () => void (await this.core.tasks.renameGroup(found.list, menu.section, name)), undefined);
	}

	removeSection(list: ListId, dayOffset: number, section: string): Promise<void> {
		const found = this.sectionOf(list, dayOffset, section);
		const menu = found?.group.menu;
		if (!found || !menu?.remove) return Promise.resolve();
		return this.written(() => this.core.tasks.removeGroup(found.list, menu.section), undefined);
	}

	sectionMoves(list: ListId, dayOffset: number, section: string, before: string | null): boolean {
		return this.groupMove(list, dayOffset, section, before) !== null;
	}

	moveSection(list: ListId, dayOffset: number, section: string, before: string | null): Promise<void> {
		const move = this.groupMove(list, dayOffset, section, before);
		if (!move) return Promise.resolve();
		return this.written(() => this.core.tasks.moveGroup(move.list, move.name, move.place), undefined);
	}

	previewSection(list: ListId, dayOffset: number, section: string, before: string | null, context?: ScreenContext): ScreenData {
		this.use(context);
		const move = this.groupMove(list, dayOffset, section, before);
		if (!move) return this.read(dayOffset, context);
		const date = this.dateOf(dayOffset);
		const screen = this.reader.groupPreview(move.list, move.name, move.place, date);
		return this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date) }, this.plates());
	}

	readonly listBounds = LIST_WIDTHS;

	readonly slowSpeed = DIVIDER_SNAP.slowSpeed;

	listWidths(share: number, viewWidth: number, dividerWidth: number): ListWidths {
		return listWidths(share, viewWidth, dividerWidth);
	}

	listShareOf(width: number, viewWidth: number, dividerWidth: number): number {
		return listShareOf(width, viewWidth, dividerWidth);
	}

	dividerAt(wanted: number, widths: ListWidths, speed: number): DividerStop {
		return dividerAt(wanted, widths, speed);
	}

	blankProjectName(name: string): boolean {
		return this.core.tasks.isBlankProjectName(name);
	}

	newProject(name: string): Promise<string | null> {
		return this.written(async () => {
			const made = await this.core.tasks.newProject(name, []);
			return made && !made.folder ? made.name : null;
		}, null);
	}

	canUndo(): boolean {
		return this.core.undo.canUndo();
	}

	canRedo(): boolean {
		return this.core.undo.canRedo();
	}

	undo(): Promise<UndoOutcome> {
		return this.written(() => this.core.undo.undo(), "nothing");
	}

	redo(): Promise<UndoOutcome> {
		return this.written(() => this.core.undo.redo(), "nothing");
	}

	undoNotice(step: "undo" | "redo", outcome: UndoOutcome): string | null {
		return undoNotice(step, outcome);
	}

	clockAt(minute: number): string {
		return this.core.days.clockAt(minute);
	}

	newTaskPlace(dayOffset: number, shown: readonly ListId[]): Destination | null {
		return this.entry.plus(dayOffset, shown);
	}

	listEnd(list: ShownList, dayOffset: number): Destination | null {
		return list === "done" ? null : this.entry.end(list, dayOffset);
	}

	titleDrop(list: ShownList, dayOffset: number): Destination | null {
		const column = DROP_COLUMNS[list];
		return column === null || this.projectsList() !== null ? null : { list: list as ListId, before: null, dayOffset, title: true };
	}

	subtaskPlace(id: string, dayOffset: number, from: MenuFrom): EntryField {
		return this.entry.subtask(id, dayOffset, from);
	}

	entryShift(field: EntryField, draft: EntryDraft, text: string, by: 1 | -1): EntryField | null {
		return this.entry.shift(field, draft, text, by);
	}

	snap(minute: number, hourPx: number, tolerancePx: number): number {
		return this.core.tasks.snap(minute, hourPx, tolerancePx);
	}

	levels(above: number | null, below: number | null): LevelRange {
		const cards = [...(above === null ? [] : [{ level: above, group: null }]), ...(below === null ? [] : [{ level: below, group: null }])];
		return levelRange(cards, above === null ? 0 : 1, null);
	}

	createFile(): Promise<void> {
		return this.written(() => this.core.tasks.createFile(), undefined);
	}

	entryAt(field: EntryField): EntryField {
		return this.entry.at(field);
	}

		entryDraft(field: EntryField): EntryDraft {
		return this.entry.draft(field);
	}

	entryBar(field: EntryField, draft: EntryDraft, text: string): EntryBar {
		return this.entry.bar(field, draft, text);
	}

	entryLabel(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft {
		return this.entry.label(field, draft, text, name);
	}

	entryEnded(field: EntryField): void {
		this.entry.ended(field);
	}

	entryPlace(field: EntryField, choice: PlaceId, date: string | null, reach: readonly ListId[]): EntryField {
		return this.entry.place(field, choice, date, reach);
	}

	entryDescription(field: EntryField): string {
		return field.renaming === null ? "" : (this.item(field.renaming)?.description ?? "");
	}

	rename(id: string, from: MenuFrom, dayOffset: number): RenameStart {
		return this.entry.rename(id, from, dayOffset);
	}

	commit(field: EntryField, text: string, draft: EntryDraft, next: boolean): EntryCommit {
		return this.entry.commit(field, text, draft, next);
	}

	full(id: string): FullTask | null {
		return this.fulls.task(id);
	}

	fullEntry(id: string): FullEntryAt | null {
		return this.entry.fullEntry(id);
	}

	tick(id: string): Promise<void> {
		return this.fulls.tick(id);
	}

	typeNotes(id: string, text: string): void {
		this.fulls.typed(id, text);
	}

	focusNotes(id: string, focused: boolean): void {
		this.fulls.focus(id, focused);
	}

	leaveNotes(id: string): Promise<void> {
		return this.fulls.leave(id);
	}

	repeatEdit(page: RepeatPage, change: RepeatChange): RepeatPage | null {
		return repeatPageEdited(page, change);
	}

	menu(id: string, from: MenuFrom, dayOffset: number): MenuModel {
		const event = this.shared.eventNamed(id);
		if (event) return { kind: "event", title: event.title };
		const item = this.itemOf(id);
		const row = this.projectsList()?.rowOf(id);
		const model = this.reader.menu(item.id, row?.card?.menuFrom ?? this.coreFrom(item, from), this.dateOf(dayOffset));
		if (!model) throw new Error(`no task ${id}`);
		return menuModelOf(item, model, from === "calendar" ? item.subtasks.map((sub) => sub.id) : [], (list) => this.core.tasks.listName(list), this.core.days.today(), this.core.days.firstDueDay());
	}

	/** The core's ids stay through every write it makes (`TaskItem.id`): the task's own id, null once it is gone. */
	async act(id: string, action: MenuAction, from: MenuFrom, dayOffset: number): Promise<string | null> {
		const item = this.item(id);
		if (action.kind === "row") return this.open(id, item, action.id);
		const model = item && this.reader.menu(id, this.coreFrom(item, from), this.dateOf(dayOffset));
		const [after] = await this.write(item ? [item] : [], model?.statusTasks ?? (item ? [item] : []), action, "one");
		return after ?? null;
	}

	async search(query: string): Promise<readonly FoundGroup[]> {
		const groups = await this.core.tasks.search(query);
		const paths = this.context !== EVERY;
		return groups.map((group) => ({
			title: this.core.tasks.listName(group.list),
			hits: group.hits.map((hit) => ({
				id: hit.item.id,
				face: this.drawing.face(hit.item, null),
				title: hit.title,
				line: hit.project ? { kind: "project", parts: hit.project } : hit.description ? { kind: "notes", parts: hit.description } : null,
				path: paths ? hit.projectPath : null,
			})),
		}));
	}

	async reveal(id: string): Promise<Revealed | null> {
		const item = this.reader.item(id) ?? this.shared.reader(EVERY).item(id);
		if (!item) return null;
		const filter = this.filter();
		const found = await this.shared.write(() => this.core.tasks.foundAt(item, { node: filter?.node ?? null, wide: this.screen.wide, note: this.screen.note !== null }), null);
		if (!found) return null;
		const kept = filter ? { node: filter.node, project: filter.project } : NO_FILTER;
		if (found.kind === "full") {
			await this.refresh();
			return { list: "done", day: null, context: kept, full: true };
		}
		/** A main screen follows the device's filter (Decision 162): a found task it hides takes the filter off there. */
		if (found.clearsFilter && !this.fixed) await this.clearFilter();
		await this.refresh();
		const context = found.clearsFilter ? NO_FILTER : kept;
		const screen = found.screen;
		if (screen.kind === "day") return { list: "day", day: this.core.days.offset(this.core.days.today(), screen.date), context, full: false };
		const list = FOUND_LIST[screen.list];
		return { list, day: null, context: { ...context, done: SHOWS_DONE[list] }, full: false };
	}

	moreRows(): readonly MoreRow[] {
		return (this.core.more?.offers() ?? []).map((offer) => ({ id: offer.actionId, label: offer.label, icon: offer.icon, running: offer.running }));
	}

	busy(): boolean {
		return this.core.more?.busy ?? false;
	}

	pressMore(id: string): void {
		const assistant = this.core.more;
		const offer = assistant?.offers().find((row) => row.actionId === id);
		if (!assistant || !offer) return;
		if (offer.running) assistant.stop(id);
		else assistant.press(id);
	}

	listDoes(list: ShownList): ListAbilities {
		if (list === "projects") return BY_PROJECT_DOES;
		const column = DROP_COLUMNS[list];
		return { pick: canPick(column ?? "done"), carry: column !== null, type: column !== null };
	}

	endsPicking(landed: boolean): boolean {
		return endsSelection(landed ? "dropped" : "nowhere");
	}

	bulkMenu(ids: readonly string[], dayOffset: number): TaskMenuModel {
		const items = this.items(ids);
		return bulkMenuModelOf(items.length, this.coreBulkMenu(items, dayOffset), (list) => this.core.tasks.listName(list), this.core.days.today(), this.core.days.firstDueDay());
	}

	async actAll(ids: readonly string[], action: MenuAction, dayOffset: number): Promise<readonly (string | null)[]> {
		const items = this.items(ids);
		return this.write(items, this.coreBulkMenu(items, dayOffset).statusTasks, action, "picked");
	}

	carriedWith(lifted: string, picked: readonly string[]): readonly string[] {
		const item = this.item(lifted);
		if (!item) return [];
		const byKey = new Map(picked.flatMap((id) => {
			const found = this.item(id);
			return found ? [[keyId(found.key), id] as const] : [];
		}));
		return this.core.tasks.carried(item.key, picked.flatMap((id) => this.item(id)?.key ?? [])).flatMap((key) => byKey.get(keyId(key)) ?? []);
	}

	readonly noPicks = NO_PICKS;

	tapPick(picks: Picks, id: string, list: ShownList, cards: readonly string[], keys: PickKeys): PickTap {
		const item = list === "projects" ? this.item(id) : null;
		return tapPick(picks, id, item ? listCardMenuFrom(item) : (DROP_COLUMNS[list] ?? "done"), cards, keys);
	}

	setPicking(picks: Picks, on: boolean): Picks {
		return setPicking(picks, on);
	}

	pressedBeside(picks: Picks): Picks {
		return pressedBeside(picks);
	}

	liftedPicks(picks: Picks, id: string): Picks {
		return liftedPicks(picks, id);
	}

	/** What an assistant's run came to in the engine's words (F264, F265): the chosen task's card as the list draws it; `field`, the answer's field for what the model missed. */
	answerOf(outcome: Exclude<AssistantOutcome, { kind: "stopped" }>, field: AnswerField | null): Answer {
		if (outcome.kind === "failed") return { kind: "failed", title: outcome.title, words: outcome.words };
		const face = this.drawing.face(outcome.task, null);
		const { over, title } = outcome.card;
		return { kind: "task", title: outcome.title, face: { ...face, title: over ?? title, step: over === null ? null : title }, notice: outcome.notice, note: outcome.note, field };
	}

	/**
	 * What a tap in a menu writes on its tasks `items` (one task's or the picked ones'), one write: a status on the tasks the
	 * core's menu names for it (`statusTasks`: a folded card's shown step, never the folded task with its open subtasks),
	 * anything else on the tasks themselves, in the one write queue (`written`); none left to write on (changed or gone from
	 * outside since the menu opened) is the core's refusal. Resolves to their ids as the file now has them, null for one gone.
	 */
	private async write(items: readonly TaskItem[], statusTasks: readonly TaskItem[], action: MenuAction, menu: MenuOf): Promise<readonly (string | null)[]> {
		await this.written(() => this.writeOn(items, statusTasks, action, menu), undefined);
		return items.map((item) => (this.reader.item(item.id) ? item.id : null));
	}

	private async writeOn(items: readonly TaskItem[], statusTasks: readonly TaskItem[], action: MenuAction, menu: MenuOf): Promise<void> {
		if (items.length === 0) throw new StaleTaskError();
		const tasks = this.core.tasks;
		const keys = items.map((item) => item.key);
		switch (action.kind) {
			case "row":
				return;
			case "status":
				await tasks.pickStatus(statusTasks.map((task) => task.key), action.id);
				break;
			case "priority":
				await tasks.togglePriority(keys, action.prefix);
				break;
			case "label":
				await tasks.toggleLabel(keys, action.name);
				break;
			case "date":
				await (action.date === null ? tasks.removeDue(keys) : tasks.postponeAll(keys, action.date));
				break;
			case "sendTo":
				await tasks.sendTo(keys, { kind: action.list });
				break;
			case "reminder":
				for (const key of keys) await tasks.setReminder(key, action.reminder);
				break;
			case "section":
				await tasks.toSection(keys, action.name);
				break;
			case "repeat":
				await (menu === "one" ? repeatWrite(items[0], action.rule, (rule) => tasks.setRepeat(items[0].key, rule)) : tasks.setRepeatAll(keys, action.rule));
				break;
			case "project":
				await (action.name === null ? tasks.setProject(keys, null) : tasks.toggleProject(keys, action.name));
				break;
			case "newProject":
				await tasks.newProject(action.name, keys);
				break;
			case "delete":
				await tasks.removeAll(keys);
		}
	}

	/** The core's menu for the picked `items` over the screen of the day `dayOffset`, each from the column its card stands in. */
	private coreBulkMenu(items: readonly TaskItem[], dayOffset: number) {
		const day = this.dateOf(dayOffset);
		const screen = this.reader.screen(day);
		return this.core.tasks.bulkMenu(items.map((item) => ({ item, from: listCardMenuFrom(item) })), { today: this.core.days.today(), day, offer: screen.offer, projects: screen.projectTree });
	}

	private items(ids: readonly string[]): readonly TaskItem[] {
		return ids.flatMap((id) => this.item(id) ?? []);
	}

	/** The column `list` of the day `dayOffset` as it draws, and the grouped list whose sections it shows; null for one that shows none. */
	private columnOf(list: ListId, dayOffset: number): { readonly column: ColumnList; readonly list: NonNullable<ColumnList["sections"]>["list"] } | null {
		if (list === "projects") return null;
		const column = this.drawing.column(this.reader.screen(this.dateOf(dayOffset)), COLUMNS[list]);
		return column.sections ? { column, list: column.sections.list } : null;
	}

	/** The group of `list` whose header is `section`, and its grouped list. */
	private sectionOf(list: ListId, dayOffset: number, section: string) {
		const found = this.columnOf(list, dayOffset);
		const group = found?.column.groups.find((g) => g.header && g.id === section);
		return found && group ? { list: found.list, group } : null;
	}

	/** Where the section lifted goes let go before `before` (the core's `groupPlaceOf` over the headers the column draws); null at its own place. */
	private groupMove(list: ListId, dayOffset: number, section: string, before: string | null) {
		const found = this.columnOf(list, dayOffset);
		if (!found) return null;
		const groups = found.column.groups.filter((g) => g.header);
		const lifted = groups.findIndex((g) => g.id === section);
		const slot = before === null ? groups.length : groups.findIndex((g) => g.id === before);
		if (lifted < 0 || slot < 0) return null;
		const place = groupPlaceOf(groups.map((g) => g.name), lifted, slot);
		return place && { list: found.list, name: groups[lifted].name, place };
	}

	/** A row that leaves the screen: the tasks file at the task's line, Apple's Calendar at the event. */
	private async open(id: string, item: TaskItem | null, row: string): Promise<string | null> {
		const event = this.shared.eventNamed(id);
		if (row === "calendar" && event) this.core.opens.event(event);
		if (row === "openInObsidian" && item) {
			try {
				await this.core.opens.line(await this.core.tasks.lineOf(item.key));
			} catch (error) {
				this.core.onError(error);
			}
		}
		return item ? id : null;
	}

	private givenKey(dayOffset: number): string {
		return `${dayOffset}#${this.context}`;
	}

	/** The day `dayOffset` days from today, as the core steps days. */
	private dateOf(dayOffset: number): LocalDate {
		return this.core.days.step(this.core.days.today(), dayOffset);
	}

	/** The held read's screen of `date`, a task held by a dot drawn at `held`. */
	private drawn(date: LocalDate, held: ScreenSource["held"] | null): ScreenData {
		const screen = this.reader.screen(date);
		return this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date), ...(held && { held }) }, this.plates());
	}

	private itemOf(id: string): TaskItem {
		const item = this.item(id);
		if (!item) throw new Error(`no task ${id}`);
		return item;
	}

	private coreFrom(item: TaskItem, from: MenuFrom): CoreMenuFrom {
		return from === "calendar" ? "timeline" : from === "list" ? listCardMenuFrom(item) : from;
	}

	/**
	 * What the core takes for the task `id` let go at `to`: a time written as it is (a let-go dot), a minute of a day's
	 * calendar, or a list's gap; none for a task it can't carry or a place that is gone (`ListCards.gapOf`).
	 */
	private moveOf(id: string, to: Destination): CoreMove | null {
		const item = this.item(id);
		const from = item && originOf(item);
		if (!item || !from) return null;
		const day = this.dateOf(to.dayOffset);
		if (to.at === undefined && this.projectsList()?.rowOf(id)) return this.projectsMove(id, to);
		if (to.at !== undefined && to.end !== undefined) return { kind: "slot", key: item.key, slot: this.core.days.boundary().slotAt(day, to.at, to.end), day };
		const tasks = [{ key: item.key, from }, ...this.droppedAlong(to.along ?? [])];
		if (to.at !== undefined) return { kind: "drop", tasks, to: { kind: "time", start: to.at }, day };
		const column: DropColumn | undefined = COLUMNS[to.list as FunnelList];
		if (!column) return null;
		if (to.title) return { kind: "drop", tasks, to: this.reader.screen(day).titleDrops[column], day };
		if (!this.core.tasks.opensGaps(tasks.map((task) => task.from), column, day)) return { kind: "drop", tasks, to: { kind: "place", column, place: null }, day };
		const place = new ListCards(this.drawing.column(this.reader.screen(day), column), id).dropOf(to);
		if (place === null) return null;
		return place === "home" ? { kind: "home" } : { kind: "drop", tasks, to: { kind: "place", column, place }, day };
	}

	/** A card of By project let go at `to` (F235, F236): its row's drop at the gap the core's nesting finds; home where it was lifted; none for a part that is gone. */
	private projectsMove(id: string, to: Destination): CoreMove | null {
		const list = this.projectsList();
		const row = list?.rowOf(id);
		if (!list || !row) return null;
		const place = list.cards(id).dropOf(to);
		if (place === null) return null;
		return place === "home" ? { kind: "home" } : { kind: "projects", cards: [row.drop], place };
	}

	/** By project's list as this screen draws it; null while the mode draws none. */
	private projectsList(): ProjectsList | null {
		const node = this.fixedNode();
		if (node !== null) return this.view().source === "projectsScreen" ? this.shared.fixedList(node) : null;
		return this.shared.projectLists.get(this.context) ?? null;
	}

	/** `data` with By project's list drawn in it, from `list` (the one read now when absent). */
	private withProjects(data: ScreenData, list: ProjectsList | null = this.projectsList()): ScreenData {
		if (!list) return data;
		const { list: drawn, cards } = list.draw(this.drawing, this.view().emptyLabel);
		return { ...data, lists: { ...data.lists, projects: drawn }, cards: { ...data.cards, ...cards } };
	}

	/** The task a card of the screen names: By project's rows by their own ids, every other card by its task's. */
	private item(id: string): TaskItem | null {
		return this.projectsList()?.rowOf(id)?.item ?? this.reader.item(id);
	}

	/** An empty list's plate (F64): the core's words under a filter, as its view's plates are; none for every task. */
	private plates(): ViewChoice["plates"] {
		return this.reader.view(this.screen.wide, this.screen.note).plates;
	}

	/** The picked tasks carried along with another (F149), each from where it stands. */
	private droppedAlong(ids: readonly string[]): DroppedTask[] {
		return ids.flatMap((id) => {
			const item = this.item(id);
			const from = item && originOf(item);
			return item && from ? [{ key: item.key, from }] : [];
		});
	}

	/** The node By project's list is read for: the screen's, none for All. */
	private node(): ProjectsNodeId | undefined {
		return this.context === EVERY ? undefined : this.context;
	}

	/** The screen drawn in `context` (every task when absent) from now on. */
	private use(context: ScreenContext | undefined): void {
		this.context = context?.node ?? EVERY;
		this.project = context?.project ?? null;
		this.done = context?.done === true;
	}

	/** The node the screen is filtered by and the project a new task starts with, as the quick entry and a drop take them; null for every task. */
	private filter(): { readonly node: ProjectsNodeId; readonly project: string | null } | null {
		return this.context === EVERY ? null : { node: this.context, project: this.project };
	}
}
