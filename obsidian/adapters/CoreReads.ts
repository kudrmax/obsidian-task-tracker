import { type AssistantOffer, type AssistantTarget, type TaskItem, type CalendarEvent, type CalendarService, type Clock, type DayEvents, type DayChange, type DayService, type LocalDate, type ScreenReader, type ShownChange, type TaskService, type ProjectsNodeId, type UndoService, type FunnelView, type ProjectsRow, type CalendarPoll } from "../../core/application/contracts";
import type { ScreenContext, ProjectsData } from "../ui/engine/port";
import type { CorePort } from "./CorePort";
import { NO_PROJECTS, projectsDataOf } from "./projectsModel";
import { ProjectsList } from "./ProjectsList";
import { ScreenDrawing } from "./ScreenDrawing";
import { WriteQueue } from "./WriteQueue";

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

/** The tasks file at a task's line (Open in Obsidian, F126), Apple's Calendar at an event (Open in Calendar), Discuss in Claude's link and prompt. */
interface ScreenOpens {
	line(line: number): void | Promise<void>;
	event(event: CalendarEvent): void;
	/** A link to another app (Discuss in Claude's `claude://`); absent where nothing opens one. */
	link?(url: string): void;
	/** `text` on the clipboard, then a notice saying `said`; absent where nothing copies. */
	copy?(text: string, said: string): void;
}

/** Which «⋯» a row is in: the main screen's, or a project note's block's. */
export type MorePlace = "more" | "note";

/**
 * What «⋯» gets of the assistant (F261–F266): the core's offers for «⋯», whether a run waits, their changes, and a tap on
 * a row, which the host runs and whose answer it shows wherever Max is by then.
 */
export interface MoreAssistant {
	/** The rows at `target`: «⋯» of the main screen (`more`) or of a project note's block (`note`), a task's menu (`task`), the picked tasks' (`selection`). */
	offers(target: AssistantTarget): readonly AssistantOffer[];
	/** A task's menu's or the picked tasks' own rows (the core's `menuRows`). */
	menuRows(target: AssistantTarget & { readonly place: "task" | "selection" }, tasks: readonly TaskItem[]): readonly AssistantOffer[];
	readonly busy: boolean;
	onChange(listener: () => void): () => void;
	/** A tap on a row: its run, with the text its field took (`input`), or Stop while it runs (the core's `AssistantService.tap`). */
	tap(actionId: string, target: AssistantTarget, input?: string): void;
	/** Whether Enter in a row's field runs it with `text` (the core's `AssistantService.acceptsInput`). */
	acceptsInput(actionId: string, text: string): boolean;
	/** A task menu's AI row (AI first step) pressed on the task `taskId` (`TaskItem.id`): its run, its failure shown when it comes. */
	onTask(actionId: string, taskId: string): void;
}

/** Where a screen stands, for its view: on a wide screen or not, and the note whose block it is (null: the main screen). */
export interface ScreenPlace {
	readonly wide: boolean;
	readonly note: string | null;
}

/** The context of every task: no project chosen. */
export const EVERY = "";

/**
 * What every screen's port over the core shares (Decision 145): the core's held read of the file, taken anew when the
 * core says the tasks changed, its reads within each project, the calendars' events, the one write queue, and the core's
 * subscriptions. Each mounted screen has a port of its own over it (`CorePort.within`), in that screen's context.
 */
export class CoreReads {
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
		/** A screen's port over these reads (`CorePort`'s constructor). */
		private readonly portOf: (reads: CoreReads, fixed: ScreenContext | null, screen: ScreenPlace) => CorePort,
	) {
		this.drawing = new ScreenDrawing(core.tasks, core.days, core.calendars, core.tasksFile);
		this.queue = new WriteQueue(core.onError);
		this.offs = [core.tasks.onChange(() => void this.refresh()), core.tasks.onShownChange((change) => this.settingsChanged(change)), core.tasks.onNotice((text) => this.tell(text)), core.days.onDayChange((change) => this.dayChanged(change)), core.undo.onChange(() => this.changed()), core.calendars.onChange(() => this.forgetEvents()), ...(core.more ? [core.more.onChange(() => this.changed())] : [])];
	}

	/** A screen's port in `context`, told of every change from now on. */
	view(fixed: ScreenContext | null, screen: ScreenPlace): CorePort {
		const view = this.portOf(this, fixed, screen);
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

	/** What a write took from a task unasked, said once however many screens show: the first screen that hears it. */
	private tell(text: string): void {
		[...this.screens].some((view) => view.told(text));
	}

	private changed(): void {
		for (const view of this.screens) view.changed();
	}
}

