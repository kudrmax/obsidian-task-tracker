import { DESIGN } from "../../shared/design";
import { createStore, type StoreApi } from "zustand/vanilla";
import { EVERY_TASK } from "../port";
import { type Stop, stopShowing } from "../layout/columns";
import type { LayoutWidths, ViewChoice, ViewMode, Destination, SectionNameEnd, DividerStop, Edge, ScreenContext, UndoOutcome, EntryBar, EntryDraft, EntryField, FieldActionId, FoundGroup, LevelRange, ListId, ListAbilities, MenuAction, MenuFrom, MoreRow, Now, PlaceId, PickKeys, Picks, RepeatChange, ScreenData, ScreenPort, ShownList, FullEntryAt, FullTask } from "../port";
import { share } from "./share";
import { type ProjectsActions, projectsSlice, type ProjectsState } from "./projects";
import { type Anchor, type Asking, type BarPanelKind, type Full, type Layer, layerOf, type Menu, type MenuPage, NO_ANCHOR, openLayer, restateLayer, shutLayer } from "./layers";

export type { Stop };

/** Nothing came or went: one object, so a selector of it draws nothing again. */
const NONE: ReadonlySet<string> = new Set();
const NO_DRAFT: EntryDraft = { level: null, labels: [], projects: [], descriptionLine: null, section: false, repeat: null };
/** The search with nothing typed: nothing shows (F253). */
const NOTHING_FOUND = { query: "", groups: [] } as const;
/** No field open: what closing one leaves (its bar's panel goes with it, `set`). */
const NO_ENTRY = { entry: null, draft: NO_DRAFT, entryText: "" } as const;

/** The task the full screen shows: the last one opened. */
const topOf = (full: { readonly ids: readonly string[] }): string => full.ids[full.ids.length - 1];

/** The one gesture that holds the pointer (spec, «Which gesture holds the pointer»). */
type Gesture = "drag" | "ribbon" | "resize" | "zoom" | "divider" | "wheel";

/** Where the calendar was zoomed to: an hour's height, or the whole day whatever the calendar's height. */
export type Zoom = number | "wholeDay";

export type { Asking, BarPanelKind, Layer, Menu };

/** A layer of the screen besides a task's menu, opened by `openSheet`: «⋯»'s menu over the capsule (F261), the search (F251). */
type Sheet = "more" | "search";

interface ScreenState {
	/** What the screen draws: the last read, or a drop's preview until its write is read back. */
	readonly shown: ScreenData;
	/** The last read: the order the rows glide by (Motion's `layoutDependency`, stage 0 «Integration findings» 3). */
	readonly read: ScreenData;
	/**
	 * The days drawn beside the shown one, as they stood, by their offset: the day's pages a turn brings into sight and the
	 * day turned away from, each drawn as it was however fast the strokes came. The few near the shown day only.
	 */
	readonly left: Readonly<Record<number, { readonly shown: ScreenData; readonly read: ScreenData }>>;
	/** The shown day, in days from today. */
	readonly dayOffset: number;
	readonly stop: Stop;
	readonly gesture: Gesture | null;
	/** The task carried now. */
	readonly lifted: string | null;
	/** The other picked tasks carried with it as a stack (F149): they wait in their places and go where it lands, in one write. */
	readonly along: readonly string[];
	/** The level the carried task would take where it stands now (its swipes there, `SwipeLevel`); null: its own. */
	readonly liftedDepth: number | null;
	/** Data came while a drag or its write held the screen still: read once they end. */
	readonly pending: boolean;
	/** The present minute from today's start, ticking each minute (spec, «Time»). */
	readonly now: Now;
	/**
	 * The screen's one layer stack, bottom to top (spec, «Layers and focus»; issue #50): the full screen, a task's menu,
	 * the view button's menu, the sources window, «⋯»'s menu, the search, the project menu, the field's panel.
	 */
	readonly layers: readonly Layer[];
	/** The view the screen draws (the port's, F10–F14). */
	readonly view: ViewChoice;
	/**
	 * The field a task is typed in, open while not null (the plugin's one quick entry): a new task's or a rename's, where it
	 * stands; in a list, on the calendar, or in an open menu's stack.
	 */
	readonly entry: EntryField | null;
	/** Where the carried plus would open the field: a list and the index among its rows, where they part for it. */
	readonly plusAt: { readonly into: ListId; readonly index: number } | null;
	/** Where the carried plus would open the field on the calendar: a minute of the shown day, where its place stands. */
	readonly plusMinute: number | null;
	/**
	 * Whether a carried card may scroll the room it is over (F162, the plugin's `AutoScroll`): only once it has headed into
	 * the room's edge and stayed there a quarter second; heading away, it stops.
	 */
	readonly scrollArmed: boolean;
	/** The calendar's zoom (spec, «Time scale»): kept on the device by the host. */
	readonly zoom: Zoom;
	/** The day list's share of the columns beside the calendar, as the divider set it (F51–F53): kept on the device by the host. */
	readonly listShare: number;
	/** The divider is dragged and no step into the middle or out of it glides now: the list's width follows the hand at once; else a change glides (F52). */
	readonly listFollow: boolean;
	/** The list's bounds on a phone (the port's): the stylesheet draws a kept share within them as the window changes. */
	readonly listBounds: { readonly min: number; readonly max: number };
	/** The port's slow speed, px/ms: a finger slower than it is careful. */
	readonly slowSpeed: number;
	/** The calendar's selected task: its two dots show, to resize it (F102); a tap elsewhere lets it go. */
	readonly selected: string | null;
	/** The task being resized by a dot, and which: its moving edge's time shows on a pill. */
	readonly resizing: { readonly id: string; readonly edge: "start" | "end" } | null;
	/** What the bar has set for the task being typed, and the text typed so far (a level's prefix lights the flag). */
	readonly draft: EntryDraft;
	readonly entryText: string;
	/** The bar of the field open (the port's answer), worked out again only when the field, what the bar set, the text typed or the read changes; null without a field. */
	readonly bar: EntryBar | null;
	/** The open menu's block stands higher than its task (Decision 120): its copy is not over the task, so the task's dots go. */
	readonly menuLifted: boolean;
	/** Counts the fields opened: each new one (after Enter) is a fresh, empty field. */
	readonly entrySeq: number;
	/** Counts the reads that changed what the screen shows: the screen says when it has drawn one (`drawn`). */
	readonly readSeq: number;
	/**
	 * Tasks new in the last read, until the screen has drawn it (`drawn`): their rows come in as they mount then; a row
	 * mounted later (scrolled into sight, carried onto the calendar) does not.
	 */
	readonly fresh: ReadonlySet<string>;
	/** Tasks gone from the screen in the last read (done, deleted, sent where it doesn't show them): their rows fade out (Decision 132). */
	readonly gone: ReadonlySet<string>;
	/** What the screen is drawn in besides the day: the chosen project (Decision 132). */
	readonly context: ScreenContext;
	/**
	 * Counts the contexts: each region of rows is keyed by it, so a new context mounts in place, without motion (spec,
	 * principle 3); a task's row of another context is another row (`MovingRow`'s layout id).
	 */
	readonly contextSeq: number;
	/** Whether Undo has a step to take back and Redo one to do again (the port's answers, read with the data): Undo is dim without one (F267). */
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	/** A notice to show once per `seq` (the port's words): «Can’t undo: the tasks file changed». */
	readonly notice: { readonly text: string; readonly seq: number } | null;
	/** Where the full screen draws the open field (the port's answer for the field and the task shown), null for none. */
	readonly fullAt: FullEntryAt | null;
	/**
	 * The task sent to New section from its menu (F121; the design's «Поле имени»): it waits at the end of its list under
	 * the new section's name field; null while none does.
	 */
	readonly namingSection: string | null;
	/** Something on the full screen is typed in: Done shows, the bottom row hides. */
	readonly fullTyping: boolean;
	/** A card to take the keyboard's focus, once per `seq`: the one a rename ended on by a key (Decision 58). */
	readonly focusCard: { readonly id: string; readonly seq: number } | null;
	/** A task to bring into sight in its list, once per `seq`. */
	readonly reveal: { readonly id: string; readonly seq: number } | null;
	/** The task whose First step is typed on its own card (F199–F201): the screen drawn as the port folds it meanwhile. */
	readonly firstStep: string | null;
	/** A section's header renamed in place (F62): its row, its list and the section while its name is typed. */
	readonly sectionField: { readonly row: string; readonly list: ListId; readonly section: string } | null;
	/** What the search found for what is typed in it, and what is typed (F252, F253). */
	readonly found: { readonly query: string; readonly groups: readonly FoundGroup[] };
	/** The task the search led to: its card wears the ring until the screen is touched (F256). */
	readonly ringed: string | null;
	/** «⋯»'s rows the assistant offers (the port's), and whether its run waits: the dots spin (F261–F263). */
	readonly moreRows: readonly MoreRow[];
	readonly busy: boolean;
	/** Select tasks is on (F135): every list card shows its circle, a tap picks it. */
	readonly picking: boolean;
	/** The tasks picked, in the order they were picked (F135, F138); the menu for them all opens over them. */
	readonly picked: readonly string[];
	/** The card a Shift-click picks a run from: the one picked or run to last; none once a ⌘-click let one go (F138). */
	readonly pickAnchor: string | null;
}

interface ScreenActions {
	setStop(stop: Stop): void;
	/**
	 * The ribbon's place past the calendar as a finger lets it go (`offset` days from today): the day shown from now on, the
	 * day turned away from kept for its page still in sight.
	 */
	showDay(offset: number): void;
	/** The view button tapped: its menu opens (F11). */
	openViewMenu(): void;
	/** The wheel held while the calendar shows (F32): the sources window opens over it; elsewhere nothing. */
	openSources(): void;
	closeSources(): void;
	/** Refresh now (F276): the window closes and the sources are asked again. */
	refreshSources(): void;
	closeViewMenu(): void;
	/** A mode picked: the menu closes, the mode is kept and the screen redraws in it, in place (F10, F23). */
	pickViewMode(mode: ViewMode): void;
	/** The Subprojects row tapped: the menu closes and the check turns over (F13). */
	toggleSubprojects(): void;
	/** A day arrow (F41): the day before or after the shown one, past the calendar where the days turn; the ribbon turns there as a swipe does, a tap while it turns waiting its turn (F46). */
	turnDay(shift: -1 | 1): void;
	/** The day's title tapped (F42): back to today, in one turn from however far (F45); today's title does nothing. */
	backToToday(): void;
	/** Reads the days `offsets` (other than the shown one) for the pages a finger draws into sight, kept as the days turned away from are. */
	peekDays(offsets: readonly number[]): void;
	/** Takes the pointer for `gesture` unless another holds it; whether it got it. A drag takes it from the ribbon (its long press already proved the ribbon still, dnd-kit's activation constraint), never from a pinch or a resize. */
	claim(gesture: Gesture): boolean;
	release(gesture: Gesture): void;
	lift(id: string): void;
	/** The carried task's level where it would land, as its swipes there set it. */
	setLiftedDepth(depth: number | null): void;
	/** The carried task drawn in another list while carried: the port's preview of it there (dnd-kit's «multiple containers»). */
	carryInto(id: string, to: Destination): void;
	/** What a card let go on the column title of `list` means (F159, the port's): null where the title takes none. */
	titleDrop(list: ShownList, dayOffset: number): Destination | null;
	/** The carried task's place as it stands now (the port readies its preview). */
	aim(id: string, to: Destination): void;
	/** Whether `to` takes the carried task (the port's answer): a place that refuses opens no place. */
	takes(id: string, to: Destination): boolean;
	/** Whether letting the task go at `to` changes anything (the port's answer). */
	changes(id: string, to: Destination): boolean;
	/** The carried task's place back where it was taken: the screen as read, as over a place that refuses it. */
	carryHome(): void;
	/** The carried task let go at `to` (null: cancelled, or let go where nothing takes it). */
	drop(id: string, to: Destination | null): void;
	/**
	 * The lifted section `id` of `list` let go before the header `to.before` (null: the list's end; `to` null: cancelled or
	 * let go where it was): drawn there at once by the port's preview and written (F63).
	 */
	dropSection(list: ListId, id: string, to: { readonly before: string | null } | null): void;
	/**
	 * Opens the menu of the task or event `id`, opened `from` there (a list's card unless said). `reveal`: a tap, not a finger
	 * still held: a card partly out of its list's sight is scrolled into it first (the design's «Полная карточка»). It opens
	 * at once: no double click is waited out (Max, 2026-11-20: the wait felt like lag; double click withdrawn). `at`: what it
	 * stands by; a subtask's menu opened from a menu's stack stands where that menu stood.
	 */
	openMenu(id: string, from?: MenuFrom, reveal?: boolean, at?: Anchor): void;
	closeLayer(): void;
	/**
	 * First step from the menu (F199): the menu closes and in the same tap the task folds, its card's second line the field,
	 * the screen drawn as the port draws it while the field is open.
	 */
	startFirstStep(): void;
	/** First step's field ended (F200): Enter or a tap elsewhere write its text as the first subtask (a blank one writes nothing); Escape writes nothing; the card returns as the file has it. */
	endFirstStep(how: "enter" | "blur" | "escape", text: string): void;
	/** A tap on a list card's counter (F196): the task's subtasks fold away or show again, written through the port. */
	fold(id: string): void;
	/** A tap on a section's header (F62): its menu, Rename and Remove section as the port offers them; No section's offers none and opens nothing. */
	openSectionMenu(list: ListId, id: string, at?: Anchor): void;
	/** Rename in a section's menu: the menu closes and in the same tap the header becomes its name's field. */
	startSectionRename(): void;
	/** Remove section in a section's menu: the menu closes, and once it has faded out the heading goes, its tasks joining No section. */
	removeSection(): void;
	/** The section's name ended by Enter, Escape or a tap elsewhere: what the port says the end writes, written; the field closes. */
	endSectionName(how: SectionNameEnd, text: string): void;
	/** The open menu shows another page. */
	menuPage(page: MenuPage): void;
	/** The open menu asks before it acts (null: the question taken back, the menu as it was). */
	ask(what: Asking | null): void;
	/**
	 * A tap in the menu: it closes first, and once it has faded out (`layerGone`) the port writes what was tapped (F132: the
	 * action happens on the screen under the menu, after it).
	 */
	pick(action: MenuAction): void;
	/** The closed menu has faded out (Floating UI's transition status, told by the layer): what was tapped in it is written now. */
	layerGone(): void;
	/** A tap in the menu that leaves it on its page (a project's check): written, the menu showing the task as it then stands. */
	actHere(action: MenuAction): void;
	/** A tap on the menu's Repeat page: the page shows it at once; the rule is written once, as the menu closes (F120, F202, F203). */
	menuRepeat(change: RepeatChange): void;
	/** A tap on the bar's Repeat panel: the panel shows it, and the field is written with that rule. */
	entryRepeatTap(change: RepeatChange): void;
	/** Remove repeat on the bar's panel: the field writes no rule, the panel closes. */
	removeEntryRepeat(): void;
	/** «New project…»'s name typed in the menu (F220): Enter makes it and gives it to the task, closing the menu; a name of nothing goes back to the projects. */
	nameMenuProject(name: string): void;
	/**
	 * Rename from the menu (F117, F108): the menu closes and in the same tap the card (a list's, a calendar's block) becomes
	 * the field, the new task's field with its bar; a card of a calendar menu's stack becomes it in the menu, which stays.
	 */
	startRename(): void;
	/** Notes from the menu (Decision 124): the task becomes its field as Rename makes it, its notes' line open under the title with the caret in it. */
	startNotes(): void;
	/**
	 * Add subtask from the menu (F124, F108): a list's card opens the new task's field under its last subtask, the menu
	 * closed in the same tap; a calendar's task types it at the end of its stack in the menu, which stays.
	 */
	startSubtask(): void;
	setPlusAt(at: { readonly into: ListId; readonly index: number } | null): void;
	setPlusMinute(minute: number | null): void;
	setZoom(zoom: Zoom): void;
	/** A pinch let go at `hourPx`, the whole day fitting at `wholeDay`: the zoom the core settles it on (`zoomAfterPinch`, through the port). */
	settleZoom(hourPx: number, wholeDay: number): void;
	/** The list's width that puts the divider in the middle of a ribbon `viewWidth` wide (the port's rule). */
	dividerMiddle(viewWidth: number): number;
	/** A still layout's columns' widths at the divider's `share`, in a view `viewWidth` wide (the core's, through the port); null for the ribbon. */
	stillWidths(viewWidth: number, share: number): LayoutWidths | null;
	/**
	 * The divider dragged to stand `wanted` px from the view's left (on the ribbon, the list that wide) at `speed` px/ms:
	 * where the layout's rule (the port's) stands it, the share set to it.
	 */
	dragDivider(wanted: number, viewWidth: number, speed: number): DividerStop;
	followList(follow: boolean): void;
	/** The edge the carried card heads into (`room:edge`; null: none): a new one waits a quarter second before it may scroll. */
	scrollToward(edge: string | null): void;
	/** A minute of the day as the clock writes it (the port's): «14:15». */
	clockOf(minute: number): string;
	/** Selects a task on the calendar (null: none). */
	select(id: string | null): void;
	/** A dot taken: the menu closes and the task is drawn as the port stretches it while the dot is pulled (`resizeTo`). */
	startResize(id: string, edge: Edge): void;
	resizeTo(id: string, edge: Edge, minute: number): void;
	/**
	 * The dot let go at `minute` (null: the pull cancelled, the task put back): what the port says it writes, written;
	 * `least`, the minutes of the shortest length kept. Whether anything was written.
	 */
	endResize(id: string, edge: Edge, minute: number | null, least: number): boolean;
	/** Opens a new task's field at `at`; null closes the field writing nothing (Escape), with the menu it stood in. */
	openEntry(at: Destination | null): void;
	/** Opens a panel of the bar (null: closes it). */
	showEntryPanel(panel: BarPanelKind | null): void;
	/** The menu's block lifted from its task, or standing right over it. */
	liftMenu(lifted: boolean): void;
	/** Escape in the field: a panel open closes, and only it; else the field closes writing nothing (F181). */
	escapeEntry(): void;
	/** The field's text as typed. */
	typeEntry(text: string): void;
	/** A level's tile on the bar: set, or taken off when it was the one set. */
	draftLevel(prefix: string): void;
	/** A label's tile on the flag's panel tapped: the port says what is set then; the panel stays open. */
	draftLabel(name: string): void;
	/** A project's check on the bar's Project page: on beside the others, or off (the core's `toggleProject`). */
	toggleProject(name: string): void;
	/** No project: every project off. */
	clearProjects(): void;
	/**
	 * «New project…»'s name on the bar ended (F220): Enter (`name`) makes it at the tree's top and the field takes it, the
	 * panel closing; Escape (null) or a name of nothing goes back to the projects. The field takes the focus back either way.
	 */
	nameEntryProject(name: string | null): void;
	/** Description on the bar: the line under the title opens, holding what the port says (a renamed task's own description). */
	openDescription(): void;
	/** The description's line typed. */
	typeDescription(text: string): void;
	/** New section on the bar: the field writes a section's name instead of a task, or a task again. */
	toggleSection(): void;
	/**
	 * A place picked on the bar: the field goes to the end of that list or day, the ribbon and the day turning to show it;
	 * a list the screen can't bring into sight (`reach`, the layout's) keeps the field where it stands.
	 */
	entryPlace(choice: PlaceId, date: string | null, reach: readonly ListId[]): void;
	/** The plus tapped while the lists `shown` are on the screen: the field opens at the port's place for new tasks (F174). */
	plusTap(shown: readonly ListId[]): void;
	/** A mouse's double click on a list's free room: a new task's field at the list's end (F67, `docs/plugin/tasks.md`). */
	openAtEnd(list: ShownList): void;
	/** The field one level deeper (1) or shallower (-1), as Tab and Shift+Tab do. */
	indentEntry(by: -1 | 1): void;
	/**
	 * Enter (`next`) or a tap elsewhere: the port says what the text writes and which field opens next (batch typing, a
	 * level out, a new task under a renamed one); a renamed card shows its new name at once (F298).
	 */
	commitEntry(text: string, next: boolean): void;
	/** Another context (a project chosen, or none): the shown day and the days drawn beside it read again in it, drawn in place. */
	setContext(context: ScreenContext): void;
	/** The task `id` on the full screen, over the one shown (a level in), or the first; `notes`: the caret in its notes. */
	openFull(id: string, notes?: boolean): void;
	/** Open full screen in the menu: the menu closes and its task opens full screen (a subtask's goes a level in). */
	openFullFromMenu(): void;
	/** A level up: the task the one shown lies in. */
	fullUp(): void;
	/** Close: back to the main screen from any depth (F247). */
	closeFull(): void;
	/** A subtask's circle on the full screen: done, or open again (F241). */
	tick(id: string): void;
	/** The shown task's notes typed: the port writes them after a pause (F244). */
	typeNotes(text: string): void;
	focusNotes(focused: boolean): void;
	setFullTyping(typing: boolean): void;
	/** Done on the full screen, or Escape in its notes: what was typed in them is written now. */
	saveNotes(): void;
	/** The project under the full screen's title: the screen closes, its node chosen in the projects' tree (F243). */
	showProject(node: string): void;
	/** New section on the Section page: the menu closes and the task waits at its list's end under the section's name field. */
	startNewSection(): void;
	/** The section's name ended: Enter (or a tap elsewhere) with `name` makes the section with the task in it (the core's `toSection`, a blank name writing nothing); null (Escape) puts the card back. */
	endNewSection(name: string | null): void;
	/** The full screen's plus: a new last subtask of the task shown (F245). */
	fullPlus(): void;
	/** Undo, the button or ⌘Z (F267): the port takes its last step back, and the cards move as any change moves them. */
	/** Creates the missing tasks file (F6); the screen reads it once written. */
	createFile(): void;
	/** The core's snap, through the port (E3): the time scale lands every gesture by it. */
	snap(minute: number, hourPx: number, tolerancePx: number): number;
	/** The core's nesting, through the port (E7): the levels a carried card may take between two rows. */
	levels(above: number | null, below: number | null): LevelRange;
	/** The stop that brings `list` into sight from `from` (the layout's `stopShowing` over the core's `funnelPlaceShowing`, through the port). */
	stopShowing(from: Stop, list: ShownList): Stop;
	/** A finger let go at least this fast, px/ms, sends the ribbon one place its way (the core's, through the port). */
	readonly flickSpeed: number;
	undo(): void;
	/** ⌘⇧Z (F268): the step last taken back, done again. */
	redo(): void;
	/** The screen has drawn the read `seq`: what came in it no longer comes in. */
	drawn(seq: number): void;
	/** «⋯» tapped: its menu over the capsule (F261), or the search; null closes either. */
	openSheet(sheet: Sheet | null): void;
	/** The search's field typed (F252): what it finds comes in as the port answers, an older answer never over a newer. */
	searchFor(query: string): void;
	/**
	 * A found task picked (F255): the search closes and the screen goes where the port shows the task, its card ringed and
	 * brought into sight; a project chosen that hides it is let go, a found task of Done brings Done into sight.
	 */
	goToFound(id: string): void;
	/** The screen touched: the found task's ring goes (F256). */
	touched(): void;
	/** An assistant's row of «⋯» tapped: «⋯» closes and the run starts, or stops while it runs (F262, F263). */
	pressMore(id: string): void;
	/** Select tasks on (F135), or off: the picked tasks go (F137). */
	setPicking(on: boolean): void;
	/** The picked tasks let go, and Select tasks ends (F137, F145). */
	clearPicks(): void;
	/** A press beside the cards (F145): the ⌘-picked ones go, Select tasks keeps its picks (the port's `pressedBeside`). */
	pressedBeside(): void;
	/** What the cards of `list` take besides a tap (the port's, F135, F257). */
	listDoes(list: ShownList): ListAbilities;
	/** The menu for every picked task (F137, F139), standing by `at`. */
	openBulk(at?: Anchor): void;
	/**
	 * A list card tapped or clicked, with the keys held (F135–F139), as the port's `tapPick` says: in Select tasks it is
	 * picked or let go; ⌘ picks it, Shift a run; a click on one of several picked opens their menu. Whether the selection
	 * took the tap; else the picks go and the card's own menu opens.
	 */
	tapPick(id: string, list: ShownList, keys: PickKeys, at?: Anchor): boolean;
	/** The picked tasks that go along with `id` carried (the port's, F149): none when it is not picked. */
	carriedWith(id: string): readonly string[];
	/** Starts following the port and the clock; returns the stop. Called by the screen as it mounts. */
	start(): () => void;
}

export type Screen = ScreenState & ScreenActions & ProjectsState & ProjectsActions;
export type ScreenStore = StoreApi<Screen>;

/** How long a carried card stays at a room's edge it headed into before the room scrolls under it (F162: a quarter second). */
const SCROLL_DWELL_MS = 250;
/** Days kept beside the shown one, either way: as many as fast strokes can leave in sight at once. */
const LEFT_KEPT = 4;

/** Gestures during which data that arrives waits (spec, principle 5): what the finger holds stays still under it. */
const HOLDING: readonly (Gesture | null)[] = ["drag", "resize"];

/** One store per mounted screen, over its port (spec, «Screen state»); `zoom`, the calendar's zoom the host kept. */
export function createScreenStore(port: ScreenPort, zoom: Zoom = DESIGN.hourPx, listShare = port.openingShare, opening: ScreenContext = EVERY_TASK, wide = false, treeWidth: number | null = null): ScreenStore {
	/** Writes of the screen's own not yet read back: their reads come together once the last is in. */
	let writing = 0;
	/** The screen as it stood when the carried task was lifted: its place's home, a drop's in-flight write drawn in it. */
	let home: ScreenData | null = null;
	/** The edge a carried card heads into, and the wait before its room may scroll. */
	let scrollEdge: string | null = null;
	let scrollWait = () => undefined as void;
	/** Counts the searches asked: an answer to an older one comes too late to show. */
	let searches = 0;
	/** What was tapped in a closing menu, written once the menu has faded out (`layerGone`). */
	let picked: (() => void) | null = null;
	/** A context chosen while a drag or a resize held the screen still: set as it ends. */
	let waitingContext: ScreenContext | null = null;
	/** The main screen opens in the device's filter; a screen fixed to its project in its own. */
	const context = port.projects(wide)?.context ?? opening;
	port.setContext(context);
	const first = port.read(0);
	return createStore<Screen>()((setRaw, get) => {
		/**
		 * The store's one way to change: the field's bar is worked out again in the same change whenever the field, what the
		 * bar set, the text or the read changes (a task written above the field may let it go a level in), never otherwise;
		 * a field that goes ends in the port.
		 */
		const set = (patch: Partial<Screen>): void => {
			const was = get();
			const entry = "entry" in patch ? (patch.entry ?? null) : was.entry;
			/** A field gone from the screen ends in the port as it goes, whatever took it away; a commit has ended it there already. */
			if (was.entry !== null && entry !== was.entry) port.entryEnded(was.entry);
			const stale = entry !== was.entry || ("draft" in patch && patch.draft !== was.draft) || ("entryText" in patch && patch.entryText !== was.entryText) || (entry !== null && "read" in patch && patch.read !== was.read);
			/** The bar's panel belongs to its field: every new field, or the field moved or closed, stands with none. */
			const layers = entry !== was.entry ? shutLayer(patch.layers ?? was.layers, "panel") : (patch.layers ?? was.layers);
			const full = layerOf(layers, "full");
			const bar = stale ? { bar: entry && port.entryBar(entry, patch.draft ?? was.draft, patch.entryText ?? was.entryText) } : {};
			/** The field on the full screen stands where the port says once the bar has followed it there. */
			const at = stale || full !== layerOf(was.layers, "full") ? { fullAt: entry?.full && full ? port.fullEntry(topOf(full)) : null } : {};
			setRaw({ ...patch, ...(layers === was.layers ? {} : { layers }), ...bar, ...at });
			leftRepeat(layerOf(was.layers, "menu"), layerOf(layers, "menu"));
		};
		/** The open menu, the full screen, the field's panel. */
		const menuNow = () => layerOf(get().layers, "menu");
		const fullNow = () => layerOf(get().layers, "full");
		/** The stack with `layer` opened, shut, or as it now stands (`store/layers.ts`). */
		const opening = (layer: Layer): Partial<Screen> => ({ layers: openLayer(get().layers, layer) });
		const shutting = (kind: Layer["kind"]): Partial<Screen> => ({ layers: shutLayer(get().layers, kind) });
		const restating = (layer: Layer): Partial<Screen> => ({ layers: restateLayer(get().layers, layer) });
		/** The last Repeat page's rule being written: what a tap in the menu writes waits for it. */
		let repeatWritten: Promise<unknown> = Promise.resolve();
		/**
		 * The one exit of a menu's Repeat page (F120): whatever takes the menu away (a close, a tap that leaves it, another
		 * menu over it, a field or the full screen opening), a rule changed there is written once, as it goes; on every picked
		 * task from the bulk menu (`actAll`), which ends Select tasks.
		 */
		const leftRepeat = (was: Menu | null, next: Menu | null) => {
			const repeat = was?.repeat;
			if (!was || was === next || !repeat?.changed || (next !== null && next.repeat !== null)) return;
			const rule = { kind: "repeat", rule: repeat.page.draft.rule } as const;
			repeatWritten = was.many ? port.actAll(was.many, rule, get().dayOffset) : port.act(was.id, rule, was.from, get().dayOffset);
			write(repeatWritten);
			if (was.many) get().clearPicks();
		};
		/** The full screen read again: each level as the file now has it, a level whose task left its place falling back (F248), none left closing it with what stood over it. */
		const fullOver = (s: Screen, layers: readonly Layer[]): Partial<Screen> & { readonly layers: readonly Layer[] } => {
			const full = layerOf(layers, "full");
			if (!full) return { layers };
			const ids = [...full.ids];
			let task: FullTask | null = null;
			while (ids.length > 0 && !(task = port.full(ids[ids.length - 1]))) void port.leaveNotes(ids.pop()!);
			return task ? { layers: restateLayer(layers, { ...full, ids, task }) } : { layers: shutLayer(layers, "full"), fullTyping: false, ...(s.entry?.full || s.entry?.stack ? NO_ENTRY : {}) };
		};
		/** A menu closed, with a field typed in its stack. */
		const closed = (s: Screen, layers: readonly Layer[] = s.layers): Partial<Screen> => ({ layers: shutLayer(layers, "menu"), ...(s.entry?.stack ? NO_ENTRY : {}) });
		/** The open menu over `data`: it shows its task as it now stands (a subtask typed into its stack, F108); a menu whose task is no longer shown closes. */
		const menuOver = (s: Screen, data: ScreenData, layers: readonly Layer[] = s.layers): Partial<Screen> => {
			const layer = layerOf(layers, "menu");
			const full = layerOf(layers, "full");
			if (layer?.model.kind === "section") return data.lists[layer.model.list].rows.some((row) => row.id === layer.id) ? { layers } : closed(s, layers);
			if (!layer || layer.model.kind !== "task" || layer.many) return { layers };
			return layer.id in data.cards || (full !== null && layer.id in full.task.faces) ? { layers: restateLayer(layers, { ...layer, model: port.menu(layer.id, layer.from, s.dayOffset) }) } : closed(s, layers);
		};
		/**
		 * The view as the port now gives it: another context of the core's (another mode, Subprojects turned) is drawn in place
		 * (principle 3, F23); a layout that doesn't swipe stands at the day and its calendar, where the days turn.
		 */
		const viewed = (s: Screen): Partial<Screen> => {
			const projects = port.projects(wide);
			const kept = share(s.projects, projects) === s.projects ? {} : { projects };
			const view = port.view();
			if (share(s.view, view) === s.view) return kept;
			if (view.context === s.view.context) return { view, ...kept };
			return { view, ...kept, contextSeq: s.contextSeq + 1, ...(view.layout.swipe === "pages" ? {} : { stop: "calendar" as const }) };
		};
		/** The divider's rule in the layout drawn: the ribbon's own list beside the calendar, or a still layout's, the core's `layoutWidths`. */
		const dividerWidths = (viewWidth: number) => {
			const { layout } = get().view;
			return layout.swipe === "pages" ? port.listWidths(get().listShare, viewWidth, DESIGN.dividerWidth) : (port.layoutWidths(layout, get().listShare, viewWidth, DESIGN.dividerWidth)?.divider ?? port.listWidths(get().listShare, viewWidth, DESIGN.dividerWidth));
		};
		const shareAt = (at: number, viewWidth: number): number => {
			const { layout } = get().view;
			return (layout.swipe === "pages" ? null : port.layoutShareAt(layout, at, viewWidth, DESIGN.dividerWidth)) ?? port.listShareOf(at, viewWidth, DESIGN.dividerWidth);
		};
		/** The port's data again; held while a drag or a drop's write keeps the screen still (spec, principle 5). */
		const refresh = () => {
			const s = get();
			const projects = port.projects(wide);
			if (HOLDING.includes(s.gesture) || writing > 0) {
				/**
				 * The panel and the tree follow a carry at once: a card held at the edge brings the panel out, held over a row it
				 * opens it (F222, F223), the screen drawn in that project under the card (the one context set while the finger holds, Decision 164).
				 */
				const opened = s.gesture === "drag" && projects && projects.context.node !== s.context.node;
				if (opened) return drawIn(projects.context, true);
				if (!s.pending || share(s.projects, projects) !== s.projects) set({ pending: true, projects });
				return;
			}
			/** The device's filter chose another node: the screen is drawn in it, in place. */
			if (projects && projects.context.node !== s.context.node) return get().setContext(projects.context);
			/** Done left behind (the ribbon went on to Inbox): it is drawn no more, in place, from the next read on (F257). */
			const context = s.context.done && s.stop !== "done" ? { ...s.context, done: false } : s.context;
			if (context !== s.context) port.setContext(context);
			const next = share(s.read, s.firstStep === null ? port.read(s.dayOffset) : port.firstStepView(s.firstStep, s.dayOffset));
			const known = s.read.cards;
			/** A read that changed nothing (a write's read-back after its own change came) keeps what came and went in the last one. */
			const same = next === s.read;
			const came = Object.keys(next.cards).filter((id) => !(id in known));
			const went = Object.keys(known).filter((id) => !(id in next.cards));
			const full = fullOver(s, s.layers);
			const menu = { ...full, ...menuOver(s, next, full.layers) };
			const undo = { canUndo: port.canUndo(), canRedo: port.canRedo(), moreRows: port.moreRows(), busy: port.busy(), ...viewed(s), ...(context === s.context ? {} : { context }) };
			if (same) return set({ shown: share(s.shown, next), pending: false, ...menu, ...undo });
			const picked = s.picked.filter((id) => id in next.cards);
			set({
				read: next,
				shown: share(s.shown, next),
				pending: false,
				readSeq: s.readSeq + 1,
				...(picked.length === s.picked.length ? {} : { picked }),
				fresh: came.length === 0 ? NONE : new Set(came),
				gone: went.length === 0 ? NONE : new Set(went),
				...menu,
				...undo,
			});
		};

		/** The screen drawn in `context`, in place; `held`: under a carried card, which stays carried (its place home, its drop not yet known). */
		const drawIn = (context: ScreenContext, held: boolean) => {
			const s = get();
			port.setContext(context);
			const next = port.read(s.dayOffset);
			const left = Object.fromEntries(Object.keys(s.left).map((day) => [day, ((data) => ({ shown: data, read: data }))(port.read(Number(day)))]));
			if (held) home = next;
			set({ context, contextSeq: s.contextSeq + 1, read: next, shown: next, left, pending: false, readSeq: s.readSeq + 1, fresh: NONE, gone: NONE, selected: null, ...menuOver(s, next), ...viewed(s), canUndo: port.canUndo(), canRedo: port.canRedo() });
		};

		const write = (done: Promise<unknown>) => {
			writing++;
			void done.finally(() => {
				writing--;
				if (writing === 0 && waitingContext) get().setContext(waitingContext);
				else refresh();
			});
		};

		/** The day `dayOffset` shown: the one turned away from kept for its page still in sight, a day already drawn in sight read again over what it drew. */
		const showDay = (dayOffset: number) => {
			const { dayOffset: from, shown, read, left } = get();
			if (dayOffset === from) return;
			const drawn = left[dayOffset];
			const fresh = port.read(dayOffset);
			const next = drawn ? share(drawn.read, fresh) : fresh;
			const kept = Object.entries(left).filter(([day]) => Math.abs(Number(day) - dayOffset) <= LEFT_KEPT);
			set({ left: { ...Object.fromEntries(kept), [from]: { shown, read } }, dayOffset, read: next, shown: drawn ? share(drawn.shown, next) : next, fresh: NONE, gone: NONE });
		};
		/** «New project…» on the bar being written: Enter or a tap away on the field waits for it (`commitEntry`). */
		let naming: Promise<void> | null = null;
		/** Whether the field's bar offers `id` now (the port's answer): Tab, Shift+Tab and ⌥Tab obey the same buttons. */
		const offers = (id: FieldActionId): boolean => !!get().bar?.bar.some((group) => group.actions.some((action) => action.id === id && !action.disabled));
		/** A carried or stretched task let go: drawn at `to` and written there, or back where it was taken (null). */
		const letGo = (id: string, to: Destination | null) => {
			if (to) {
				set({ shown: share(get().shown, port.preview(id, to)) });
				write(port.move(id, to));
			} else get().carryHome();
			home = null;
		};
		/** Undo or Redo through the port, one more write; a step the file changed under is refused with the port's notice. */
		const retrace = (step: "undo" | "redo") => {
			if (!(step === "undo" ? port.canUndo() : port.canRedo())) return;
			write(
				(step === "undo" ? port.undo() : port.redo()).then((outcome: UndoOutcome) => {
					const text = port.undoNotice(step, outcome);
					if (text) set({ notice: { text, seq: (get().notice?.seq ?? 0) + 1 } });
				}),
			);
		};
		/** The menu closes at once, and what was tapped in it is written once it has faded out (F132) and after the Repeat page's rule left there (F120): the screen's reads wait for it. */
		const afterClose = (act: () => Promise<unknown>) => {
			get().layerGone();
			set(shutting("menu"));
			let done: () => void = () => undefined;
			write(new Promise<void>((resolve) => (done = resolve)));
			const after = repeatWritten;
			picked = () => void after.then(act).finally(done);
		};
		/** Select tasks' picks as the port's rules take them, and set back from what they give. */
		const picksOf = (s: Screen): Picks => ({ picking: s.picking, picked: s.picked, anchor: s.pickAnchor });
		const setPicks = (picks: Picks) => {
			const s = get();
			const samePicked = picks.picked.length === s.picked.length && picks.picked.every((id, i) => id === s.picked[i]);
			if (picks.picking !== s.picking || !samePicked || picks.anchor !== s.pickAnchor) set({ picking: picks.picking, picked: picks.picked, pickAnchor: picks.anchor });
		};
		/** The card `id` takes the focus back, as a menu closing gives it back (Decision 58). */
		const focusOn = (id: string) => set({ focusCard: { id, seq: (get().focusCard?.seq ?? 0) + 1 } });

		return {
			...projectsSlice(port, wide, treeWidth, get, set, write),
			shown: first,
			read: first,
			left: {},
			dayOffset: 0,
			stop: "calendar",
			view: port.view(),
			layers: [],
			openViewMenu() {
				set({ ...opening({ kind: "view" }), selected: null });
			},
			openSources() {
				if (get().stop === "calendar") set({ ...opening({ kind: "sources" }), selected: null });
			},
			closeSources() {
				set(shutting("sources"));
			},
			refreshSources() {
				set(shutting("sources"));
				write(port.refreshSources());
			},
			closeViewMenu() {
				set(shutting("view"));
			},
			pickViewMode(mode) {
				set(shutting("view"));
				if (mode !== get().view.chosen) write(port.setViewMode(mode));
			},
			toggleSubprojects() {
				set(shutting("view"));
				write(port.toggleSubprojects());
			},
			gesture: null,
			lifted: null,
			along: [],
			liftedDepth: null,
			pending: false,
			now: port.now(),
			entry: null,
			draft: NO_DRAFT,
			entryText: "",
			bar: null,
			menuLifted: false,
			entrySeq: 0,
			plusAt: null,
			plusMinute: null,
			zoom,
			listShare,
			listFollow: false,
			listBounds: port.listBounds,
			slowSpeed: port.slowSpeed,
			dividerMiddle(viewWidth) {
				return dividerWidths(viewWidth).center;
			},
			stillWidths(viewWidth, share) {
				return port.layoutWidths(get().view.layout, share, viewWidth, DESIGN.dividerWidth);
			},
			dragDivider(wanted, viewWidth, speed) {
				const stop = port.dividerAt(wanted, dividerWidths(viewWidth), speed);
				const next = shareAt(stop.width, viewWidth);
				if (next !== get().listShare) set({ listShare: next });
				return stop;
			},
			followList(follow) {
				if (get().listFollow !== follow) set({ listFollow: follow });
			},
			scrollArmed: false,
			scrollToward(edge) {
				if (edge === scrollEdge) return;
				scrollEdge = edge;
				scrollWait();
				if (get().scrollArmed) set({ scrollArmed: false });
				if (edge !== null) scrollWait = port.wait(SCROLL_DWELL_MS, () => set({ scrollArmed: true }));
			},
			selected: null,
			resizing: null,
			setPlusMinute(plusMinute) {
				if (get().plusMinute !== plusMinute) set({ plusMinute });
			},
			setZoom(next) {
				if (get().zoom !== next) set({ zoom: next });
			},
			settleZoom(hourPx, wholeDay) {
				get().setZoom(port.zoomAfterPinch(hourPx, wholeDay));
			},
			clockOf(minute) {
				return port.clockAt(minute);
			},
			select(id) {
				if (get().selected !== id) set({ selected: id });
			},
			startResize(id, edge) {
				home = get().shown;
				set({ resizing: { id, edge }, ...shutting("menu") });
			},
			resizeTo(id, edge, minute) {
				set({ shown: share(get().shown, port.stretched(id, get().dayOffset, edge, minute)) });
			},
			endResize(id, edge, minute, least) {
				const to = minute === null ? null : port.resized(id, get().dayOffset, edge, minute, least);
				letGo(id, to);
				set({ resizing: null });
				get().release("resize");
				return to !== null;
			},
			setPlusAt(at) {
				const was = get().plusAt;
				if (was === at || (was && at && was.into === at.into && was.index === at.index)) return;
				set({ plusAt: at });
			},
			readSeq: 0,
			fresh: NONE,
			gone: NONE,
			canUndo: port.canUndo(),
			canRedo: port.canRedo(),
			notice: null,
			context,
			contextSeq: 0,
			reveal: null,
			focusCard: null,
			sectionField: null,
			firstStep: null,
			namingSection: null,
			fullAt: null,
			fullTyping: false,
			found: NOTHING_FOUND,
			ringed: null,
			moreRows: port.moreRows(),
			busy: port.busy(),
			picking: port.noPicks.picking,
			picked: port.noPicks.picked,
			pickAnchor: port.noPicks.anchor,

			setStop(stop) {
				set({ stop });
			},
			showDay,
			turnDay(shift) {
				const day = get().dayOffset + shift;
				set({ stop: "calendar" });
				showDay(day);
			},
			backToToday() {
				if (get().dayOffset !== 0) showDay(0);
			},
			peekDays(offsets) {
				const { dayOffset, left } = get();
				const read = offsets
					.filter((day) => day !== dayOffset)
					.map((day): [number, { shown: ScreenData; read: ScreenData }] => {
						const had = left[day];
						const data = had ? share(had.read, port.read(day)) : port.read(day);
						return [day, had && had.read === data && had.shown === data ? had : { shown: data, read: data }];
					});
				if (read.every(([day, kept]) => left[day] === kept)) return;
				set({ left: { ...left, ...Object.fromEntries(read) } });
			},
			claim(gesture) {
				const held = get().gesture;
				/** A drag takes the pointer from the ribbon (its long press proved the ribbon still), never from a pinch, a resize or the divider. */
				if (held !== null && held !== gesture && (gesture !== "drag" || held !== "ribbon")) return false;
				if (held !== gesture) set({ gesture });
				return true;
			},
			release(gesture) {
				if (get().gesture !== gesture) return;
				if (gesture === "drag") get().scrollToward(null);
				set({ gesture: null });
				if (waitingContext) get().setContext(waitingContext);
				else if (get().pending) refresh();
			},
			lift(id) {
				home = get().shown;
				const along = get().carriedWith(id);
				/** A card not picked carried alone lets the ⌘-picks go; Select tasks keeps its picks (F145, the port's `liftedPicks`). */
				setPicks(port.liftedPicks(picksOf(get()), id));
				set({ lifted: id, along, liftedDepth: null, ...shutting("menu"), selected: null });
			},
			setLiftedDepth(liftedDepth) {
				if (get().liftedDepth !== liftedDepth) set({ liftedDepth });
			},
			aim(id, to) {
				port.ready(id, to);
			},
			takes(id, to) {
				const along = get().along;
				return port.takes(id, along.length > 0 ? { ...to, along } : to);
			},
			changes(id, to) {
				return port.changes(id, to);
			},
			carryHome() {
				const back = home ?? get().read;
				if (get().shown !== back) set({ shown: back });
			},
			titleDrop: (list, dayOffset) => port.titleDrop(list, dayOffset),
			carryInto(id, to) {
				set({ shown: share(get().shown, port.preview(id, to)) });
			},
			drop(id, to) {
				const along = get().along;
				letGo(id, to && along.length > 0 ? { ...to, along } : to);
				set({ lifted: null, along: [], liftedDepth: null });
				/** A carry that landed ends Select tasks, however many it carried (the core's `endsSelection`). */
				if (port.endsPicking(to !== null)) get().clearPicks();
				get().release("drag");
			},
			dropSection(list, id, to) {
				const { dayOffset, shown } = get();
				/** The screen's header rows by their own ids, the port's sections by who they are. */
				const sectionOf = (row: string): string | null => {
					const found = shown.lists[list].rows.find((r) => r.id === row);
					return found?.kind === "section" ? found.section : null;
				};
				const section = sectionOf(id);
				const before = to && to.before !== null ? sectionOf(to.before) : null;
				if (to && section !== null && port.sectionMoves(list, dayOffset, section, before)) {
					set({ shown: share(shown, port.previewSection(list, dayOffset, section, before)) });
					write(port.moveSection(list, dayOffset, section, before));
				} else get().carryHome();
				home = null;
				set({ lifted: null, liftedDepth: null });
				get().release("drag");
			},
			openMenu(id, from = "list", reveal = false, at = NO_ANCHOR) {
				if (reveal) set({ reveal: { id, seq: (get().reveal?.seq ?? 0) + 1 } });
				const over = from === "stack" ? menuNow() : null;
				const stack = !over ? null : (over.stack ?? (over.model.kind === "task" ? { of: over.id, ids: over.model.subtasks } : null));
				const model = port.menu(id, from, get().dayOffset);
				set({ ...opening({ kind: "menu", id, from, model, page: "menu", asking: null, asked: null, stack, repeat: null, many: null, at: over ? over.at : at }), ...(from === "list" ? { selected: null } : {}) });
			},
			startRename() {
				const layer = menuNow();
				if (!layer) return;
				const { field, draft, text } = port.rename(layer.id, layer.from, get().dayOffset);
				set({ entry: field, draft, entryText: text, entrySeq: get().entrySeq + 1, ...(field.stack ? restating({ ...layer, asking: null }) : shutting("menu")) });
			},
			startNotes() {
				const layer = menuNow();
				/** On the full screen the notes are its own editor: the task opens there, the caret in them (F119). */
				if (layer && (layer.from === "full" || layer.from === "fullSubtask")) {
					set(closed(get()));
					return get().openFull(layer.id, true);
				}
				get().startRename();
				get().openDescription();
			},
			openFull(id, notes = false) {
				const s = get();
				const was = fullNow();
				const shown = was && topOf(was);
				const ids = shown === id ? was!.ids : [...(was?.ids ?? []), id];
				const task = port.full(id);
				if (!task) return;
				if (shown && shown !== id) void port.leaveNotes(shown);
				const full: Full = { kind: "full", ids, task, notesFocus: (was?.notesFocus ?? 0) + (notes ? 1 : 0) };
				set({ ...opening(full), ...(s.entry ? NO_ENTRY : {}), selected: null });
			},
			openFullFromMenu() {
				const layer = menuNow();
				if (!layer) return;
				set(closed(get()));
				get().openFull(layer.id);
			},
			fullUp() {
				const s = get();
				const full = fullNow();
				if (!full) return;
				const shown = topOf(full);
				if (full.ids.length > 1) {
					void port.leaveNotes(shown);
					const ids = full.ids.slice(0, -1);
					const task = port.full(ids[ids.length - 1]);
					if (task) return set({ ...restating({ ...full, ids, task }), ...(s.entry ? NO_ENTRY : {}) });
				}
				const parent = full.task.parent;
				if (!parent) return;
				const task = port.full(parent.id);
				void port.leaveNotes(shown);
				if (task) set({ ...restating({ ...full, ids: [parent.id], task }), ...(s.entry ? NO_ENTRY : {}) });
			},
			closeFull() {
				const s = get();
				const full = fullNow();
				if (!full) return;
				for (const id of full.ids) void port.leaveNotes(id);
				set({ ...shutting("full"), fullTyping: false, ...(s.entry?.full || s.entry?.stack ? NO_ENTRY : {}) });
			},
			tick(id) {
				write(port.tick(id));
			},
			typeNotes(text) {
				const full = fullNow();
				if (full) port.typeNotes(topOf(full), text);
			},
			focusNotes(focused) {
				const full = fullNow();
				if (full) port.focusNotes(topOf(full), focused);
			},
			saveNotes() {
				const full = fullNow();
				if (full) write(port.leaveNotes(topOf(full)));
			},
			showProject(node) {
				get().closeFull();
				get().pickNode(node);
			},
			setFullTyping(fullTyping) {
				if (get().fullTyping !== fullTyping) set({ fullTyping });
			},
			startNewSection() {
				const layer = menuNow();
				if (!layer) return;
				set({ ...closed(get()), namingSection: layer.id });
			},
			endNewSection(name) {
				const id = get().namingSection;
				if (id === null) return;
				set({ namingSection: null });
				if (name !== null) write(port.act(id, { kind: "section", name }, "list", get().dayOffset));
			},
			fullPlus() {
				const full = fullNow();
				if (!full) return;
				const entry = port.subtaskPlace(topOf(full), get().dayOffset, "full");
				set({ entry, draft: port.entryDraft(entry), entryText: "", entrySeq: get().entrySeq + 1, ...shutting("menu") });
			},
			startSubtask() {
				const layer = menuNow();
				if (!layer) return;
				const entry = port.subtaskPlace(layer.id, get().dayOffset, layer.from);
				set({ entry, draft: port.entryDraft(entry), entryText: "", entrySeq: get().entrySeq + 1, ...(entry.stack ? restating({ ...layer, asking: null }) : shutting("menu")) });
			},
			menuPage(page) {
				const layer = menuNow();
				if (layer && layer.page !== page) set(restating({ ...layer, page, asking: null }));
			},
			ask(asking) {
				const layer = menuNow();
				if (layer && layer.asking !== asking) set(restating({ ...layer, asking, asked: asking === null ? layer.asking : null }));
			},
			pick(action) {
				const layer = menuNow();
				if (!layer) return;
				/** Remove repeat is the page's write itself: the rule changed there goes unwritten. */
				if (action.kind === "repeat" && layer.repeat) set(restating({ ...layer, repeat: { ...layer.repeat, changed: false } }));
				const many = layer.many;
				afterClose(() => (many ? port.actAll(many, action, get().dayOffset) : port.act(layer.id, action, layer.from, get().dayOffset)));
				if (many) get().clearPicks();
			},
			startFirstStep() {
				const layer = menuNow();
				if (layer?.model.kind !== "task") return;
				const { dayOffset } = get();
				const view = share(get().read, port.firstStepView(layer.id, dayOffset));
				set({ ...closed(get()), firstStep: layer.id, read: view, shown: share(get().shown, view), selected: null });
			},
			endFirstStep(how, text) {
				const id = get().firstStep;
				if (id === null) return;
				set({ firstStep: null });
				if (how === "escape") refresh();
				else write(port.firstStep(id, text));
			},
			fold(id) {
				write(port.fold(id));
			},
			openSectionMenu(list, id, at = NO_ANCHOR) {
				const row = get().shown.lists[list].rows.find((r) => r.id === id);
				if (row?.kind !== "section" || !row.menu) return;
				set({ ...opening({ kind: "menu", id, from: "list", model: { kind: "section", list, section: row.section, title: row.title, ...row.menu }, page: "menu", asking: null, asked: null, stack: null, repeat: null, many: null, at }), selected: null });
			},
			startSectionRename() {
				const layer = menuNow();
				if (layer?.model.kind !== "section") return;
				set({ ...shutting("menu"), sectionField: { row: layer.id, list: layer.model.list, section: layer.model.section } });
			},
			removeSection() {
				const layer = menuNow();
				const model = layer?.model;
				if (model?.kind === "section") afterClose(() => port.removeSection(model.list, get().dayOffset, model.section));
			},
			endSectionName(how, text) {
				const field = get().sectionField;
				if (!field) return;
				set({ sectionField: null });
				const name = port.sectionNameEnd(how, text);
				if (name !== null) write(port.renameSection(field.list, get().dayOffset, field.section, name));
			},
			layerGone() {
				const run = picked;
				picked = null;
				run?.();
			},
			actHere(action) {
				const layer = menuNow();
				if (!layer) return;
				/** The menu stays on its page with the task as the file now has it: the core's key is fresh after a write. */
				const follow = (id: string | null) => {
					const now = menuNow();
					if (id !== null && now && now.id === layer.id && id !== layer.id) set(restating({ ...now, id }));
				};
				if (layer.many) {
					/** A label or a project on them all keeps the menu and the picks for the next (F143, F144): the menu drawn for them as they now stand. */
					const many = layer.many;
					return write(
						port.actAll(many, action, get().dayOffset).then((ids) => {
							const kept = ids.flatMap((id) => (id === null ? [] : [id]));
							const now = menuNow();
							if (now?.many === many && kept.length > 0) set(restating({ ...now, many: kept, model: port.bulkMenu(kept, get().dayOffset) }));
						}),
					);
				}
				write(port.act(layer.id, action, layer.from, get().dayOffset).then(follow));
			},
			nameMenuProject(name) {
				if (port.blankProjectName(name)) get().menuPage("projects");
				else get().pick({ kind: "newProject", name });
			},
			closeLayer() {
				if (menuNow()) set(closed(get()));
			},
			menuRepeat(change) {
				const layer = menuNow();
				if (!layer || layer.model.kind !== "task") return;
				const page = port.repeatEdit(layer.repeat?.page ?? layer.model.repeat, change);
				if (page) set(restating({ ...layer, repeat: { page, changed: true } }));
			},
			entryRepeatTap(change) {
				const { layers, draft } = get();
				const panel = layerOf(layers, "panel");
				const page = panel?.repeat && port.repeatEdit(panel.repeat, change);
				if (panel && page) set({ ...restating({ ...panel, repeat: page }), draft: { ...draft, repeat: page.draft.rule } });
			},
			removeEntryRepeat() {
				set({ draft: { ...get().draft, repeat: null }, ...shutting("panel") });
			},
			openEntry(at) {
				const entry = at && port.entryAt({ at, renaming: null, stack: false });
				set({ entry, entrySeq: get().entrySeq + 1, ...shutting("menu"), entryText: "", draft: entry ? port.entryDraft(entry) : NO_DRAFT });
			},
			liftMenu(menuLifted) {
				if (get().menuLifted !== menuLifted) set({ menuLifted });
			},
			showEntryPanel(panel) {
				const { layers, entry, bar } = get();
				if (panel === null) return set(shutting("panel"));
				if (!entry || layerOf(layers, "panel")?.panel === panel) return;
				set(opening({ kind: "panel", panel, repeat: panel === "repeat" ? (bar?.repeat ?? null) : null }));
			},
			escapeEntry() {
				const { layers, entry } = get();
				if (layerOf(layers, "panel")) return set(shutting("panel"));
				get().openEntry(null);
				if (entry?.renaming && !entry.stack) focusOn(entry.renaming);
			},
			typeEntry(entryText) {
				if (get().entryText !== entryText) set({ entryText });
			},
			draftLevel(prefix) {
				const { entry, draft, entryText } = get();
				if (entry) set({ draft: port.entryLevel(entry, draft, entryText, prefix) });
			},
			draftLabel(name) {
				const { entry, draft, entryText } = get();
				if (entry) set({ draft: port.entryLabel(entry, draft, entryText, name) });
			},
			toggleProject(name) {
				const { entry, draft, entryText } = get();
				if (entry) set({ draft: port.entryProject(entry, draft, entryText, name) });
			},
			clearProjects() {
				set({ draft: { ...get().draft, projects: [] } });
			},
			nameEntryProject(name) {
				const back = name === null || port.blankProjectName(name);
				set({ ...(back ? opening({ kind: "panel", panel: "project", repeat: null }) : shutting("panel")), entrySeq: get().entrySeq + 1 });
				if (back) return;
				const made = port.newProject(name).then((project) => {
					const { entry, draft } = get();
					if (project !== null && entry && !draft.projects.includes(project)) set({ draft: { ...draft, projects: [...draft.projects, project] } });
				});
				naming = made;
				void made.finally(() => {
					if (naming === made) naming = null;
				});
				write(made);
			},
			openDescription() {
				const { entry, draft } = get();
				if (entry && draft.descriptionLine === null) set({ draft: { ...draft, descriptionLine: port.entryDescription(entry) } });
			},
			typeDescription(description) {
				const draft = get().draft;
				if (draft.descriptionLine !== null && draft.descriptionLine !== description) set({ draft: { ...draft, descriptionLine: description } });
			},
			toggleSection() {
				const draft = get().draft;
				if (!offers("newSection")) return;
				set({ draft: { ...draft, section: !draft.section }, ...shutting("panel") });
			},
			entryPlace(choice, date, reach) {
				const { entry, stop } = get();
				if (!entry) return;
				const to = port.entryPlace(entry, choice, date, reach);
				if (to.at.dayOffset !== get().dayOffset) get().showDay(to.at.dayOffset);
				const where = to.at.list;
				/** Another day than today stands past the calendar, where the ribbon turns the days (Decision 127); a list out of sight, the stop that shows it. */
				const next = to.at.dayOffset !== 0 || get().view.layout.swipe !== "pages" ? "calendar" : get().stopShowing(stop, where);
				/** The field opens again at its new place, with what was typed (a new field brought into sight, F193). */
				set({ entry: to, entrySeq: get().entrySeq + 1, ...(next === stop ? {} : { stop: next }) });
			},
			plusTap(shown) {
				get().openEntry(port.newTaskPlace(get().dayOffset, shown));
			},
			openAtEnd(list) {
				const at = port.listEnd(list, get().dayOffset);
				if (at) get().openEntry(at);
			},
			indentEntry(by) {
				const { entry, draft, entryText } = get();
				const shifted = entry && port.entryShift(entry, draft, entryText, by);
				if (shifted) set({ entry: shifted });
			},
			commitEntry(text, next) {
				const { entry, draft, shown } = get();
				if (!entry) return;
				/** A new project still being made for this field: the task is written once the field has it, by the field as it then stands. */
				if (naming) {
					void naming.then(() => {
						if (get().entry === entry) get().commitEntry(text, next);
					});
					return;
				}
				const done = port.commit(entry, text, draft, next);
				const face = done.face;
				set({
					entry: done.next,
					draft: done.draft,
					entryText: "",
					entrySeq: get().entrySeq + 1,
					...shutting("panel"),
					/** The new name on every card at once, until the write is read back (F298). */
					...(face ? { shown: { ...shown, cards: { ...shown.cards, [face.id]: face } } } : {}),
					/** A field in a menu's stack ends with the menu. */
					...(entry.stack && !done.next ? shutting("menu") : {}),
				});
				if (done.write) write(done.write);
				if (next && entry.renaming && !entry.stack && !done.next) focusOn(entry.renaming);
			},
			setContext(context) {
				const s = get();
				/** What the finger holds stays still under it (principle 5): another context waits for the drag or the resize, and its write, to end. */
				if (HOLDING.includes(s.gesture) || writing > 0) return void (waitingContext = context);
				waitingContext = null;
				if (s.context.node === context.node && !!s.context.done === !!context.done) return void (s.pending && refresh());
				drawIn(context, false);
			},
			createFile() {
				void port.createFile();
			},
			openSheet(sheet) {
				const layers = get().layers;
				if (sheet === null) return set({ layers: shutLayer(shutLayer(layers, "more"), "search") });
				if (layerOf(layers, sheet)) return;
				set({ ...opening({ kind: sheet }), ...(sheet === "search" ? { found: NOTHING_FOUND } : {}) });
			},
			searchFor(query) {
				const asked = ++searches;
				if (query === "") return set({ found: NOTHING_FOUND });
				void port.search(query).then((groups) => {
					if (asked === searches && layerOf(get().layers, "search")) set({ found: { query, groups } });
				});
			},
			goToFound(id) {
				searches++;
				set({ ...shutting("search"), found: NOTHING_FOUND });
				write(
					port.reveal(id).then((at) => {
						if (!at) return;
						if (at.full) return get().openFull(id);
						get().setContext(at.context);
						get().showDay(at.day ?? 0);
						get().setStop(at.day === null ? get().stopShowing(get().stop, at.list) : "calendar");
						set({ ringed: id, reveal: { id, seq: (get().reveal?.seq ?? 0) + 1 } });
					}),
				);
			},
			touched() {
				if (get().ringed !== null) set({ ringed: null });
			},
			pressMore(id) {
				set(shutting("more"));
				port.pressMore(id);
			},
			setPicking(on) {
				setPicks(port.setPicking(picksOf(get()), on));
				if (on) set(shutting("more"));
			},
			clearPicks() {
				setPicks(port.noPicks);
			},
			pressedBeside() {
				setPicks(port.pressedBeside(picksOf(get())));
			},
			listDoes(list) {
				return port.listDoes(list);
			},
			openBulk(at = NO_ANCHOR) {
				const { picked, dayOffset } = get();
				if (picked.length === 0) return;
				set(opening({ kind: "menu", id: picked[0], from: "list", model: port.bulkMenu(picked, dayOffset), page: "menu", asking: null, asked: null, stack: null, repeat: null, many: picked, at }));
			},
			tapPick(id, list, keys, at = NO_ANCHOR) {
				const cards = get().shown.lists[list].rows.flatMap((row) => (row.kind === "task" ? [row.id] : []));
				const tap = port.tapPick(picksOf(get()), id, list, cards, keys);
				setPicks(tap.picks);
				if (tap.opens === "bulk") get().openBulk(at);
				return tap.took;
			},
			carriedWith(id) {
				return port.carriedWith(id, get().picked);
			},
			snap: (minute, hourPx, tolerancePx) => port.snap(minute, hourPx, tolerancePx),
			levels: (above, below) => port.levels(above, below),
			stopShowing: (from, list) => stopShowing(from, list, get().view.layout, (shown, at) => port.placeShowing(shown, at)),
			flickSpeed: port.flickSpeed,
			undo() {
				retrace("undo");
			},
			redo() {
				retrace("redo");
			},
			drawn(seq) {
				const s = get();
				if (seq === s.readSeq && s.fresh !== NONE) set({ fresh: NONE });
			},
			start() {
				const off = port.subscribe(refresh);
				const offToday = port.onDayStartMoved(() => get().backToToday());
				/** Each minute the clock moves and the screen reads again: what rides the now line moves with it, what is over fades. */
				const tick = () => {
					set({ now: port.now() });
					refresh();
				};
				tick();
				const offMinute = port.onMinute(tick);
				return () => {
					const live = get().entry;
					if (live) port.entryEnded(live);
					off();
					offToday();
					offMinute();
					scrollWait();
					scrollEdge = null;
					get().layerGone();
				};
			},
		};
	});
}
