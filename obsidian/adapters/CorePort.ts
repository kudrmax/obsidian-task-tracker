import { DEFAULT_LIST_SHARE, type FunnelModel, SWIPE_FLICK_SPEED, type Zoom, zoomAfterPinch, CAREFUL_SPEED, dividerAt, endsSelection, LIST_WIDTHS, layoutShareAt, layoutWidths, type LayoutWidths, levelsBetween, liftedPicks, subtreeEnd, listShareOf, listTypedOnIn, type ListWidths, listWidths, NO_PICKS, type PickKeys, type Picks, type PickTap, pressedBeside, screenCardFrom, screenListColumn, screenListDoes, setPicking, tapPick, treeWidths, type AssistantOutcome, type CalendarPoll, type UndoOutcome, undoNotice, type ViewChoice, type ViewLayout, type ViewMode } from "../../core/application/contracts";
import type { Answer, FunnelList, FunnelPlace, FunnelSpot, AnswerField, CarryEnd, Destination, Edge, EntryBar, EntryCommit, EntryDraft, EntryField, EntryShift, FoundGroup, FullEntryAt, FullTask, LevelRange, ListAbilities, ListId, MenuAction, MenuHandoff, MenuHandoffRow, MenuFrom, MenuModel, MoreRow, Now, PlaceId, ProjectsData, RenameStart, RepeatChange, RepeatPage, Revealed, ScreenContext, ScreenData, ScreenPort, SectionNameEnd, ShownList, TaskMenuModel, TreeLanding } from "../ui/engine/port";
import { CoreEntry } from "./CoreEntry";
import { CoreFind } from "./CoreFind";
import { CoreMenus } from "./CoreMenus";
import { CoreMoves } from "./CoreMoves";
import { CoreProjects } from "./CoreProjects";
import { type CorePortServices, CoreReads, type ScreenPlace } from "./CoreReads";
import { CoreScreen } from "./CoreScreen";
import { FullScreens } from "./FullScreens";

export type { CorePortServices, MoreAssistant, MorePlace, ScreenPlace } from "./CoreReads";

const MAIN_NARROW: ScreenPlace = { wide: false, note: null };

/**
 * The engine's port over the core (spec 2026-11-18, Part 2.3; the audit, «What the core serves the port»): every read is
 * the core's held read (`TaskService.reader`), taken anew when the core says the tasks changed; every write a call of the
 * core's services; every rule the core's. It decides nothing: it turns the engine's words (a list, a card it goes before,
 * a depth, a minute) into the core's (a column, a gap, a key, a slot) and back. One port per mounted screen, in that
 * screen's context: what it reads, what a drop or a new task writes, go by its own context, never another screen's.
 *
 * Its parts are its owners' (issue #52), each over the screen's one place (`CoreScreen`): what the finger carries
 * (`CoreMoves`), the menus (`CoreMenus`), the field (`CoreEntry`), the full screen (`FullScreens`), the projects
 * (`CoreProjects`), the search and the assistant (`CoreFind`); the reads every screen shares are `CoreReads`. This class
 * is the screen's one surface over them, with the screen's subscriptions and the core's pure rules.
 */
export class CorePort implements ScreenPort {
	private readonly listeners = new Set<() => void>();
	private readonly todayListeners = new Set<() => void>();
	private readonly noticeListeners = new Set<(text: string) => void>();
	private readonly screen: CoreScreen;
	private readonly moves: CoreMoves;
	private readonly menus: CoreMenus;
	private readonly entry: CoreEntry;
	private readonly fulls: FullScreens;
	private readonly projectsPart: CoreProjects;
	private readonly find: CoreFind;

	/** @internal Made by `CoreReads.view`. */
	constructor(shared: CoreReads, fixed: ScreenContext | null, place: ScreenPlace) {
		const screen = new CoreScreen(shared, fixed, place);
		this.screen = screen;
		this.moves = new CoreMoves(screen);
		this.menus = new CoreMenus(screen);
		this.entry = new CoreEntry(shared.core, shared.drawing, () => screen.reader, () => screen.refresh(), shared.queue, () => screen.filter(), () => screen.projectsList(), (id) => screen.item(id));
		this.fulls = new FullScreens(shared.core.tasks, shared.drawing, () => screen.reader, (job) => screen.written(job, undefined), (ms, run) => shared.core.days.wait(ms, run));
		this.projectsPart = new CoreProjects(screen);
		this.find = new CoreFind(screen, () => this.chooseProject(null));
	}

	/** The port over `core`, once the file is read, in every task's context. */
	static async open(core: CorePortServices): Promise<CorePort> {
		const reads = new CoreReads(core, await core.tasks.reader(null), (shared, fixed, place) => new CorePort(shared, fixed, place));
		/** The device's filter read before the first screen draws: it opens in it, never in every task first. */
		await Promise.all([reads.askView(true), reads.askView(false)]);
		return reads.view(null, MAIN_NARROW);
	}

	/** Another screen's port over the same read, fixed to `context` (without one, a main screen in the device's filter), standing at `screen` (the main screen, a narrow one, when absent). */
	within(context?: ScreenContext, screen: ScreenPlace = MAIN_NARROW): CorePort {
		return this.screen.shared.view(context ?? null, screen);
	}

	/** The node a fixed screen (a note's block) is drawn for; null for a main screen. */
	fixedNode(): string | null {
		return this.screen.fixedNode();
	}

	/** This screen's port is let go: its screen is gone. */
	release(): void {
		this.listeners.clear();
		this.todayListeners.clear();
		this.noticeListeners.clear();
		this.screen.shared.release(this);
	}

	/** Lets go of the core's subscriptions: every screen is gone (the plugin unloads). */
	dispose(): void {
		this.listeners.clear();
		this.screen.shared.dispose();
	}

	/** @internal The read changed: drawn anew. */
	changed(): void {
		this.screen.forget();
		this.moves.forget();
		for (const listener of this.listeners) listener();
	}

	/** @internal The day starts at another hour now. */
	dayMoved(): void {
		for (const listener of this.todayListeners) listener();
	}

	/** @internal The core's notice of a write; whether a screen heard it. */
	told(text: string): boolean {
		for (const listener of this.noticeListeners) listener(text);
		return this.noticeListeners.size > 0;
	}

	/** The calendars kept fresh while the host's screens are on view (F109); the host wakes it and stops it with the plugin. */
	keepFresh(hidden: () => boolean): CalendarPoll {
		return this.screen.shared.keepFresh(hidden);
	}

	/** What an assistant's run came to in the engine's words (F264, F265): the chosen task's card as the list draws it; `field`, the answer's field for what the model missed. */
	answerOf(outcome: Exclude<AssistantOutcome, { kind: "stopped" }>, field: AnswerField | null): Answer {
		return this.find.answerOf(outcome, field);
	}

	/** The project named `name` chosen, its branch unfolded so its row shows (the stand's command, a search hit's path); null: none. */
	chooseProject(name: string | null): Promise<void> {
		return this.projectsPart.chooseProject(name);
	}

	view(): ViewChoice {
		return this.screen.view();
	}
	setContext(context: ScreenContext): void {
		this.screen.setContext(context);
	}
	read(dayOffset: number): ScreenData {
		return this.screen.read(dayOffset);
	}
	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}
	onDayStartMoved(listener: () => void): () => void {
		this.todayListeners.add(listener);
		return () => this.todayListeners.delete(listener);
	}
	onNotice(listener: (text: string) => void): () => void {
		this.noticeListeners.add(listener);
		return () => this.noticeListeners.delete(listener);
	}
	now(): Now {
		return this.screen.now();
	}
	onMinute(listener: () => void): () => void {
		return this.screen.core.days.onMinute(listener);
	}
	wait(ms: number, run: () => void): () => void {
		return this.screen.core.days.wait(ms, run);
	}
	createFile(): Promise<void> {
		return this.screen.written(() => this.screen.core.tasks.createFile(), undefined);
	}
	refreshSources(): Promise<void> {
		return this.screen.shared.refreshSources();
	}
	/** A mode picked: the main screen's, or in a note's block every block's (the core's `setNoteViewMode`). */
	setViewMode(mode: ViewMode): Promise<void> {
		return this.screen.viewWritten(() => (this.screen.place.note === null ? this.screen.core.tasks.setViewMode(mode) : this.screen.core.tasks.setNoteViewMode(mode)));
	}
	toggleSubprojects(): Promise<void> {
		return this.screen.viewWritten(() => this.screen.core.tasks.toggleSubprojects());
	}
	canUndo(): boolean {
		return this.screen.core.undo.canUndo();
	}
	canRedo(): boolean {
		return this.screen.core.undo.canRedo();
	}
	undo(): Promise<UndoOutcome> {
		return this.screen.written(() => this.screen.core.undo.undo(), "nothing");
	}
	redo(): Promise<UndoOutcome> {
		return this.screen.written(() => this.screen.core.undo.redo(), "nothing");
	}
	undoNotice(step: "undo" | "redo", outcome: UndoOutcome): string | null {
		return undoNotice(step, outcome);
	}

	snap(minute: number, hourPx: number, tolerancePx: number): number {
		return this.screen.core.tasks.snap(minute, hourPx, tolerancePx);
	}
	levels(above: number | null, below: number | null): LevelRange {
		return levelsBetween(above, below);
	}
	subtreeEnd(levels: readonly (number | null)[], at: number): number {
		return subtreeEnd(levels, at);
	}
	clockAt(minute: number): string {
		return this.screen.core.days.clockAt(minute);
	}
	listDoes(list: ShownList): ListAbilities {
		return screenListDoes(list);
	}

	/** The core's, Soon whole or split as the settings say (Decision 33); bound, as the engine hands it on as a rule of its own. */
	readonly placeShowing = (list: FunnelList, at: FunnelSpot): FunnelPlace => this.screen.core.days.funnelPlaceShowing(list, at);

	funnel(): FunnelModel {
		return this.screen.core.tasks.funnel();
	}

	readonly flickSpeed = SWIPE_FLICK_SPEED;

	/** The whole day's height is known here, so the settings' levels play no part in where a pinch settles. */
	zoomAfterPinch(hourPx: number, wholeDayPx: number): Zoom {
		return zoomAfterPinch(hourPx, wholeDayPx, []);
	}
	titleDrop(list: ShownList, dayOffset: number): Destination | null {
		const column = screenListColumn(list);
		return column === null || !screenListDoes(list).titleDrop || this.screen.projectsList() !== null ? null : { list: column, before: null, dayOffset, title: true };
	}
	changes(id: string, to: Destination): boolean {
		return this.moves.changes(id, to);
	}

	readonly listBounds = LIST_WIDTHS;
	readonly slowSpeed = CAREFUL_SPEED;
	readonly openingShare = DEFAULT_LIST_SHARE;
	openingSpot(): FunnelSpot {
		return this.screen.core.tasks.firstPlace();
	}
	keepSpot(spot: FunnelSpot): void {
		void this.screen.core.tasks.setFunnelPlace(spot);
	}
	layoutWidths(layout: ViewLayout, share: number, viewWidth: number, dividerWidth: number): LayoutWidths | null {
		return layoutWidths(layout, share, viewWidth, dividerWidth);
	}
	layoutShareAt(layout: ViewLayout, at: number, viewWidth: number, dividerWidth: number): number | null {
		return layoutShareAt(layout, at, viewWidth, dividerWidth);
	}
	listWidths(share: number, viewWidth: number, dividerWidth: number): ListWidths {
		return listWidths(share, viewWidth, dividerWidth);
	}
	listShareOf(width: number, viewWidth: number, dividerWidth: number): number {
		return listShareOf(width, viewWidth, dividerWidth);
	}
	treeWidths(viewWidth: number, dividerWidth: number): ListWidths {
		return treeWidths(viewWidth, dividerWidth);
	}
	dividerAt(wanted: number, widths: ListWidths): number {
		return dividerAt(wanted, widths);
	}

	preview(id: string, to: Destination): ScreenData {
		return this.moves.preview(id, to);
	}
	ready(id: string, to: Destination): void {
		this.moves.ready(id, to);
	}
	takes(id: string, to: Destination): boolean {
		return this.moves.takes(id, to);
	}
	stretched(id: string, dayOffset: number, edge: Edge, minute: number): ScreenData {
		return this.moves.stretched(id, dayOffset, edge, minute);
	}
	resized(id: string, dayOffset: number, edge: Edge, minute: number, least: number): Destination | null {
		return this.moves.resized(id, dayOffset, edge, minute, least);
	}
	move(id: string, to: Destination): Promise<void> {
		return this.moves.move(id, to);
	}
	sectionMoves(list: ListId, dayOffset: number, section: string, before: string | null): boolean {
		return this.moves.sectionMoves(list, dayOffset, section, before);
	}
	moveSection(list: ListId, dayOffset: number, section: string, before: string | null): Promise<void> {
		return this.moves.moveSection(list, dayOffset, section, before);
	}
	previewSection(list: ListId, dayOffset: number, section: string, before: string | null): ScreenData {
		return this.moves.previewSection(list, dayOffset, section, before);
	}

	newTaskPlace(dayOffset: number, shown: readonly ListId[]): Destination | null {
		return this.entry.plus(dayOffset, shown);
	}
	listEnd(list: ShownList, dayOffset: number): Destination | null {
		return screenListDoes(list).type ? this.entry.end(list as ListId, dayOffset) : null;
	}
	typedOnAt(at: Destination): Destination | null {
		const list = listTypedOnIn(at.list);
		return list && this.entry.end(list, at.dayOffset);
	}
	aboveSection(list: ShownList, dayOffset: number, section: string): Destination | null {
		return screenListDoes(list).type ? this.entry.above(list as ListId, dayOffset, section) : null;
	}
	subtaskPlace(id: string, dayOffset: number, from: MenuFrom): EntryField {
		return this.entry.subtask(id, dayOffset, from);
	}
	entryShift(field: EntryField, draft: EntryDraft, text: string, by: 1 | -1): EntryShift | null {
		return this.entry.shift(field, draft, text, by);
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
	entryProject(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft {
		return this.entry.project(field, draft, text, name);
	}
	entryPlace(field: EntryField, choice: PlaceId, date: string | null, reach: readonly ListId[]): EntryField {
		return this.entry.place(field, choice, date, reach);
	}
	entryDescription(field: EntryField): string {
		return field.renaming === null ? "" : (this.screen.item(field.renaming)?.description ?? "");
	}
	rename(id: string, from: MenuFrom, dayOffset: number): RenameStart {
		return this.entry.rename(id, from, dayOffset);
	}
	commit(field: EntryField, text: string, draft: EntryDraft, next: boolean): EntryCommit {
		return this.entry.commit(field, text, draft, next);
	}
	entryEnded(field: EntryField): void {
		this.entry.ended(field);
	}
	blankProjectName(name: string): boolean {
		return this.screen.core.tasks.isBlankProjectName(name);
	}
	newProject(name: string): Promise<string | null> {
		return this.screen.written(async () => (await this.screen.core.tasks.newProject(name, []))?.name ?? null, null);
	}

	menu(id: string, from: MenuFrom, dayOffset: number): MenuModel {
		return this.menus.menu(id, from, dayOffset);
	}
	act(id: string, action: MenuAction, from: MenuFrom, dayOffset: number): Promise<string | null> {
		return this.menus.act(id, action, from, dayOffset);
	}
	actAll(ids: readonly string[], action: MenuAction, dayOffset: number): Promise<readonly (string | null)[]> {
		return this.menus.actAll(ids, action, dayOffset);
	}
	bulkMenu(ids: readonly string[], dayOffset: number): TaskMenuModel {
		return this.menus.bulkMenu(ids, dayOffset);
	}
	repeatEdit(page: RepeatPage, change: RepeatChange): RepeatPage | null {
		return this.menus.repeatEdit(page, change);
	}
	pressAssistant(id: string, ids: readonly string[], many: boolean, from: MenuFrom, dayOffset: number): void {
		this.menus.pressAssistant(id, ids, many, from, dayOffset);
	}
	handoff(handoff: MenuHandoff, row: MenuHandoffRow["id"]): void {
		this.menus.handoff(handoff, row);
	}

	firstStepView(id: string, dayOffset: number, under = false): ScreenData {
		return this.menus.firstStepView(id, dayOffset, under);
	}
	firstStep(id: string, text: string): Promise<void> {
		return this.menus.firstStep(id, text);
	}

	stepSubtask(id: string, text: string): Promise<void> {
		return this.menus.stepSubtask(id, text);
	}
	fold(id: string): Promise<void> {
		return this.menus.fold(id);
	}
	sectionNameEnd(how: SectionNameEnd, text: string): string | null {
		return this.menus.sectionNameEnd(how, text);
	}
	renameSection(list: ListId, dayOffset: number, section: string, name: string): Promise<void> {
		return this.menus.renameSection(list, dayOffset, section, name);
	}
	removeSection(list: ListId, dayOffset: number, section: string): Promise<void> {
		return this.menus.removeSection(list, dayOffset, section);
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

	readonly noPicks = NO_PICKS;
	tapPick(picks: Picks, id: string, list: ShownList, cards: readonly string[], keys: PickKeys): PickTap {
		return tapPick(picks, id, screenCardFrom(list, this.screen.item(id)), cards, keys);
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
	carriedWith(lifted: string, picked: readonly string[]): readonly string[] {
		return this.menus.carriedWith(lifted, picked);
	}
	endsPicking(landed: boolean): boolean {
		return endsSelection(landed ? "dropped" : "nowhere");
	}

	search(query: string): Promise<readonly FoundGroup[]> {
		return this.find.search(query);
	}
	reveal(id: string): Promise<Revealed | null> {
		return this.find.reveal(id);
	}
	moreRows(): readonly MoreRow[] {
		return this.find.moreRows();
	}
	busy(): boolean {
		return this.find.busy();
	}
	pressMore(id: string, input?: string): void {
		this.find.pressMore(id, input);
	}
	acceptsInput(id: string, text: string): boolean {
		return this.find.acceptsInput(id, text);
	}

	projects(wide: boolean): ProjectsData | null {
		return this.projectsPart.projects(wide);
	}
	pickNode(node: string, wide: boolean): Promise<void> {
		return this.projectsPart.pickNode(node, wide);
	}
	clearFilter(): Promise<void> {
		return this.projectsPart.clearFilter();
	}
	setPanel(open: boolean): Promise<void> {
		return this.projectsPart.setPanel(open);
	}
	renameProject(from: string, to: string): Promise<boolean> {
		return this.projectsPart.renameProject(from, to);
	}
	setProjectFolder(name: string, folder: boolean): Promise<void> {
		return this.projectsPart.setProjectFolder(name, folder);
	}
	setProjectNote(name: string, link: string | null): Promise<void> {
		return this.projectsPart.setProjectNote(name, link);
	}
	deleteProject(name: string): Promise<void> {
		return this.projectsPart.deleteProject(name);
	}
	treeLanding(gap: number, shift: number, lifted: string | null): TreeLanding | null {
		return this.projectsPart.treeLanding(gap, shift, lifted);
	}
	moveProject(node: string, gap: number, shift: number): Promise<void> {
		return this.projectsPart.moveProject(node, gap, shift);
	}
	createProject(name: string, gap: number, shift: number): Promise<boolean> {
		return this.projectsPart.createProject(name, gap, shift);
	}
	startCarry(ids: readonly string[], plus: boolean, wide: boolean): Promise<void> {
		return this.projectsPart.startCarry(ids, plus, wide);
	}
	carryAt(edge: boolean, node: string | null): Promise<number | null> {
		return this.projectsPart.carryAt(edge, node);
	}
	carryOnNode(node: string): Promise<void> {
		return this.projectsPart.carryOnNode(node);
	}
	endCarry(how: CarryEnd): Promise<void> {
		return this.projectsPart.endCarry(how);
	}
}
