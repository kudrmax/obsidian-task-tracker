import { type ColumnList, type DayEvents, type ProjectsNodeId, listCardMenuFrom, type LocalDate, type MenuFrom as CoreMenuFrom, type ScreenReader, type TaskItem, type ViewChoice } from "../../core/application/contracts";
import type { ListId, MenuFrom, Now, ScreenContext, ScreenData } from "../ui/engine/port";
import { type CorePortServices, type CoreReads, EVERY, type ScreenPlace } from "./CoreReads";
import type { ProjectsList } from "./ProjectsList";
import type { ScreenDrawing, ScreenSource } from "./ScreenDrawing";

/**
 * One screen's place over the shared reads (`CoreReads`): its context (the node it is drawn in, the project a new task
 * starts with, whether Done is drawn), the day's screen as it draws in that context, the task a card names, and the
 * screen's two ways to write (`written`, `viewWritten`). Every part of the screen's port (`CoreMoves`, `CoreMenus`,
 * `CoreProjects`, `CoreFind`, `CoreEntry`, `FullScreens`) stands on it, so none reads another screen's context.
 */
export class CoreScreen {
	private readonly cache = new Map<string, ScreenData>();
	/** What each day was last read as, in each context: what the screen draws while a drag holds it still. */
	private readonly given = new Map<string, ScreenData>();
	/** Done is drawn: the screen stands at it. */
	private done = false;
	/** The node this screen is drawn in (`EVERY` for none): what its writes and menus go by. */
	private context = EVERY;
	/** The project a new task typed in this screen starts with. */
	private project: string | null = null;

	constructor(
		readonly shared: CoreReads,
		/** The context this screen is fixed to (a note's block); null: the main screen, drawn in the device's filter. */
		readonly fixed: ScreenContext | null,
		/** Where the screen stands: its view is the main screen's, or the block's of its note. */
		readonly place: ScreenPlace,
	) {
		if (fixed) this.setContext(fixed);
	}

	get core(): CorePortServices {
		return this.shared.core;
	}

	get drawing(): ScreenDrawing {
		return this.shared.drawing;
	}

	get reader(): ScreenReader {
		return this.shared.reader(this.context);
	}

	setContext(context: ScreenContext): void {
		this.context = context.node ?? EVERY;
		this.project = context.project ?? null;
		this.done = context.done === true;
	}

	/** The read changed: every day is drawn anew. */
	forget(): void {
		this.cache.clear();
	}

	/** The screen of the day `dayOffset` in the context it is drawn in now: what the port's own answers start from, never another context's. */
	read(dayOffset: number): ScreenData {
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

	/** The day `dayOffset` as the screen last read it in this context (what it draws while a drag holds it still), else read now. */
	lastRead(dayOffset: number): ScreenData {
		return this.given.get(this.givenKey(dayOffset)) ?? this.read(dayOffset);
	}

	/** The day's `screen` of the core at `date` drawn in the engine's words, a task held by a dot drawn at `held`. */
	draw(date: LocalDate, screen: ReturnType<ScreenReader["screen"]>, held: ScreenSource["held"] | null = null): ScreenData {
		return this.drawing.draw({ date, screen, lists: this.drawing.listsOf(screen), events: this.eventsOf(date), ...(held && { held }) }, this.plates());
	}

	/** The held read's screen of `date`, a task held by a dot drawn at `held`. */
	drawn(date: LocalDate, held: ScreenSource["held"] | null): ScreenData {
		return this.draw(date, this.reader.screen(date), held);
	}

	view(): ViewChoice {
		return this.reader.view(this.place.wide, this.place.note);
	}

	/** The node a fixed screen (a note's block) is drawn for; null for a main screen. */
	fixedNode(): string | null {
		return this.fixed ? (this.fixed.node ?? EVERY) : null;
	}

	now(): Now {
		const minute = this.core.days.boundary().offsetOf(this.core.days.today(), this.core.clock.now());
		return { minute, label: this.core.days.clockAt(minute) };
	}

	refresh(): Promise<void> {
		return this.shared.refresh();
	}

	/** A write of the tasks file, the one way (`CoreReads.write`): the file is read anew after it, whether it was written or failed. */
	async written<T>(job: () => Promise<T>, otherwise: T): Promise<T> {
		const result = await this.shared.write(job, otherwise);
		await this.refresh();
		return result;
	}

	/** A write of the device's view, the one way (`CoreReads.keepView`). */
	viewWritten(job: () => Promise<void>): Promise<void> {
		return this.shared.keepView(job, undefined);
	}

	/** A task the screen drew that the file no longer has as it was: changed or gone from outside since (`TaskItem.id`). */
	changedOutside(id: string): boolean {
		return this.item(id) === null && this.shared.eventNamed(id) === null;
	}

	eventsOf(date: LocalDate): DayEvents | null {
		return this.shared.eventsOf(date);
	}

	/** The day `dayOffset` days from today, as the core steps days. */
	dateOf(dayOffset: number): LocalDate {
		return this.core.days.step(this.core.days.today(), dayOffset);
	}

	itemOf(id: string): TaskItem {
		const item = this.item(id);
		if (!item) throw new Error(`no task ${id}`);
		return item;
	}

	/** The task a card of the screen names: By project's rows by their own ids, every other card by its task's. */
	item(id: string): TaskItem | null {
		return this.projectsList()?.rowOf(id)?.item ?? this.reader.item(id);
	}

	items(ids: readonly string[]): readonly TaskItem[] {
		return ids.flatMap((id) => this.item(id) ?? []);
	}

	coreFrom(item: TaskItem, from: MenuFrom): CoreMenuFrom {
		return from === "calendar" ? "timeline" : from === "list" ? listCardMenuFrom(item) : from;
	}

	/** By project's list as this screen draws it; null while the mode draws none. */
	projectsList(): ProjectsList | null {
		const node = this.fixedNode();
		if (node !== null) return this.view().source === "projectsScreen" ? this.shared.fixedList(node) : null;
		return this.shared.projectLists.get(this.context) ?? null;
	}

	/** `data` with By project's list drawn in it, from `list` (the one read now when absent). */
	withProjects(data: ScreenData, list: ProjectsList | null = this.projectsList()): ScreenData {
		if (!list) return data;
		const { list: drawn, cards } = list.draw(this.drawing, this.view().emptyLabel);
		return { ...data, lists: { ...data.lists, projects: drawn }, cards: { ...data.cards, ...cards } };
	}

	/** The node By project's list is read for: the screen's, none for All. */
	node(): ProjectsNodeId | undefined {
		return this.context === EVERY ? undefined : this.context;
	}

	/** The node the screen is filtered by and the project a new task starts with, as the quick entry and a drop take them; null for every task. */
	filter(): { readonly node: ProjectsNodeId; readonly project: string | null } | null {
		return this.context === EVERY ? null : { node: this.context, project: this.project };
	}

	/** The column `list` of the day `dayOffset` as it draws, and the grouped list whose sections it shows; null for one that shows none. */
	columnOf(list: ListId, dayOffset: number): { readonly column: ColumnList; readonly list: NonNullable<ColumnList["sections"]>["list"] } | null {
		if (list === "projects") return null;
		const column = this.drawing.column(this.reader.screen(this.dateOf(dayOffset)), list);
		return column.sections ? { column, list: column.sections.list } : null;
	}

	/** An empty list's plate (F64): the core's words under a filter, as its view's plates are; none for every task. */
	private plates(): ViewChoice["plates"] {
		return this.reader.view(this.place.wide, this.place.note).plates;
	}

	private givenKey(dayOffset: number): string {
		return `${dayOffset}#${this.context}`;
	}
}
