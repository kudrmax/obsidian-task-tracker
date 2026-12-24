import type { EntryBarGroup, FunnelModel, FunnelPlace, FunnelSpot, PickKeys, Picks, PickTap, FieldActionId, ListWidths, MenuActionGroup, LayoutColumnId, LayoutWidths, MenuStatusId, RepeatChange, RepeatDraft, RepeatKind, RepeatRule, RepeatUnit, StripColumn, TaskMenuActionId, TextPart, UndoOutcome, ViewChoice, ViewLayout, ViewMode, Weekday, WheelKey, Zoom } from "../../../core/application/contracts";

/**
 * The task actions are the core's (`core/application/taskActions.ts`, task actions spec): the ids, the groups and the
 * offered actions a surface lays out. The port answers with them; the engine keeps only each action's look and handler,
 * an exhaustive `Record` over the surface's ids. Types only: the engine runs no code of the core.
 */
export type { EntryBarGroup, FunnelModel, FunnelPlace, FunnelSpot, PickKeys, Picks, FieldActionId, MenuActionGroup, LayoutColumnId, LayoutWidths, MenuStatusId, RepeatChange, StripColumn, TaskMenuActionId, TextPart, UndoOutcome, ViewChoice, ViewLayout, ViewMode, Weekday, WheelKey };

/**
 * The screen's one port (docs/superpowers/specs/2026-11-18-ui-engine.md, «The owners», «Data and writes»): what the screen
 * draws, in the engine's own types; a subscription to its changes; the writes. Product rules sit behind it: where a drop
 * lands, what a menu offers, what a new task becomes. The engine asks and draws the answer. The stand serves it with
 * made-up tasks (`MockPort`); part 2 serves it over the core. It grows step by step with the engine.
 */

/** A list of the funnel: Inbox, Backlog under it, Soon, the shown day's. */
export type FunnelList = "inbox" | "backlog" | "soon" | "soonFar" | "soonNear" | "day";

/** A list the screen shows: the funnel's, or By project's (F229), the chosen node's tasks in parts; empty in other modes. */
export type ListId = FunnelList | "projects";

/** Where a card of By project stands in the funnel (F232): the stage's mark on its right; a dated Soon task shows its date instead (`due`). */
export type StageMark = "inbox" | "backlog" | "soon" | "soonFar" | "now" | "done";
/** Every list drawn: Done too, left of Inbox, while the search keeps it in sight (F257); its cards are tapped, never carried or typed into. */
export type ShownList = ListId | "done";

/** A card as it is drawn. */
export interface CardFace {
	readonly id: string;
	readonly title: string;
	/** The colours it is drawn in (a preset's name or `#RRGGBB`): its labels', the first tinting it; none without labels. */
	readonly colors: readonly string[];
	readonly inProgress: boolean;
	/** Of its subtasks, done out of all; null without any. */
	readonly count: { readonly done: number; readonly total: number } | null;
	readonly description: boolean;
	/** The corner: a due date's day over its month; null when none shows. */
	readonly due: { readonly day: string; readonly month: string } | null;
	/** It repeats: the repeat's mark beside the date's day, or alone in the corner where no date shows (F70). */
	readonly repeats: boolean;
	/** Its project's folder on its right (F71–F74): the project's name and node; null where the screen shows none (the core's `ProjectRef.mark`). */
	readonly project: { readonly name: string; readonly node: string } | null;
	/**
	 * A folded task's next open step (F79, F94): in a list drawn under the task's own title, which goes small over it; on the
	 * calendar it names the block alone. Null: no step shows, the task's own title is its name everywhere.
	 */
	readonly step: string | null;
	/** The line the card's title draws (the step's where it shows one, else the title), each link by its word (F77, the core's `textParts`). */
	readonly parts: readonly TextPart[];
	/** Its subtasks are folded away under its card: a card peeks out under it in a list (F81). */
	readonly folded: boolean;
	/** By project's mark of its stage, in the date's place (F232), and the list's name it is read out by; null elsewhere. */
	readonly stage: { readonly mark: StageMark; readonly name: string } | null;
}

/** A row of a list, top to bottom: a task's card at its depth (0 a task, 1 its subtask…), or a section's header. */
export type Row = { readonly kind: "task"; readonly id: string; readonly depth: number } | SectionRow;

/**
 * A section's header (the core's `ListGroup`): its name (No section's word for the tasks outside any), how many tasks it
 * holds, and what a tap on it offers; null for No section, whose tap does nothing. Any header may be lifted (F63).
 */
export interface SectionRow {
	readonly kind: "section";
	/**
	 * The header's row on the screen: one of its own in each list and day that draws it (No section heads a group in every
	 * list, a Soon section in Soon and on every later day), so its row, its sortable item and its motion are its own.
	 */
	readonly id: string;
	/** Who the section is (the core's `ListGroup.id`): what a destination, a menu and a move name it by. */
	readonly section: string;
	/** The list it heads: Done draws none. */
	readonly list: ListId;
	readonly title: string;
	readonly tasks: number;
	/** No section of the file (the tasks outside any, Decide later): its name in the quieter ink. */
	readonly ungrouped: boolean;
	/** Always the list's last, and nothing is put in it (Decide later): what is let go there goes above it. */
	readonly closed: boolean;
	readonly menu: { readonly rename: boolean; readonly remove: boolean } | null;
	/** A long press lifts it to move it among its list's sections (the core's `ListGroup.reorder`); never a part of By project. */
	readonly reorder: boolean;
	/** By project: the No tasks plate under an empty part's header (F233), its words; null for none. A tap on it types a new task there. */
	readonly plate: string | null;
}

export interface ListData {
	readonly title: string;
	readonly rows: readonly Row[];
	/** The No tasks plate drawn while the list draws nothing but a `closed` section (F64): its words under a filter; null for none. A tap on it types a new task at the list's end. */
	readonly plate: string | null;
}

/**
 * A timed task on the shown day's calendar, in minutes from the day's start. The port says where it stands; the calendar
 * lays the stack out (its time scale and the card's height).
 */
export interface Block {
	readonly id: string;
	/** Where it is drawn: its start, or the present minute while it rides the now line (open, today, its time passed). */
	readonly start: number;
	/** Its length; null: none, drawn a card's height. */
	readonly length: number | null;
	/** Its start and end as the clock writes them: «14:15»; no end without a length. */
	readonly clock: string;
	readonly endClock: string | null;
	/** What its corner writes: the start as hours over minutes (in a stack), the length as a number over its unit (shorter than a card). */
	readonly startParts: readonly [string, string];
	readonly lengthParts: readonly [string, string] | null;
}

/** How an event is painted in one theme: its ground, its bar and its title (CSS colours). */
interface EventInk {
	readonly bg: string;
	readonly bar: string;
	readonly text: string;
}

/** An event's paint in each theme, from its calendar's colour by the plugin's rule: the screen shows the theme's own. */
export interface EventPaint {
	readonly dark: EventInk;
	readonly light: EventInk;
}

/** A calendar's event on the shown day: read-only, in its calendar's colour; one already over is faded (`past`). */
export interface DayEvent {
	readonly id: string;
	readonly title: string;
	/** Minutes from the day's start, cut at the day's edges. */
	readonly start: number;
	readonly end: number;
	readonly past: boolean;
	readonly paint: EventPaint;
}

/** An all-day event, a row over the calendar. */
export interface AllDayEvent {
	readonly id: string;
	readonly title: string;
	readonly past: boolean;
	readonly paint: EventPaint;
}

/** A selected task's dot: the top one moves its start, the bottom one its end. */
export type Edge = "start" | "end";

export interface DayData {
	/** Today, Tomorrow, Yesterday or a date. */
	readonly title: string;
	readonly isToday: boolean;
	readonly blocks: readonly Block[];
	readonly events: readonly DayEvent[];
	readonly allDay: readonly AllDayEvent[];
	/** Each hour line's label, from the day's start to the same hour closing it: «05», «06», …, «04», «05». */
	readonly hours: readonly string[];
	/** The hour another day opens at, in minutes from the day's start (the «Scroll to hour» setting). */
	readonly opensAt: number;
	/** The dot on the wheel's calendar icon (F33, the core's `CalendarAlert`): a calendar in use gone old, or broken too; none while all is fresh. */
	readonly alert: "none" | "old" | "broken";
	/** The calendar sources window for the day (F273–F275): each source's row and the dot's words, ready from the core. */
	readonly sources: DaySources;
}

/**
 * A calendar's file in the sources window (the core's `SourceStatus`): which source it is (its icon), its tone (`plain`;
 * `old` its time orange; `broken` its line red too; `spare` not in use, all grey), and its words: the name, the line under
 * it, the time on the right and what its mark says (empty with none).
 */
export interface SourceRow {
	readonly source: "google" | "iphone" | "work";
	readonly tone: "plain" | "old" | "broken" | "spare";
	readonly name: string;
	readonly sub: string;
	readonly time: string;
	readonly alert: string;
}

/** The sources window's rows: those the day takes calendars from, then the spare ones under `notInUse`; `alert` the dot's words (empty with no dot). */
export interface DaySources {
	readonly inUse: readonly SourceRow[];
	readonly spare: readonly SourceRow[];
	readonly notInUse: string;
	readonly alert: string;
}

export interface Now {
	readonly minute: number;
	readonly label: string;
}

/** What the screen shows for a day `offset` days from today. */
export interface ScreenData {
	readonly lists: Readonly<Record<ShownList, ListData>>;
	readonly cards: Readonly<Record<string, CardFace>>;
	readonly day: DayData;
	/** No tasks file (F6): what the screen says instead of its lists, and the button that creates the file; null while there is one. */
	readonly missing: MissingFile | null;
}

/** The levels a place allows, shallowest and deepest. */
export interface LevelRange {
	readonly min: number;
	readonly max: number;
}

/** The words the screen shows without a tasks file: where it was looked for, and the button's. */
interface MissingFile {
	readonly text: string;
	readonly create: string;
}

/**
 * Where a task goes: into `list` before the task `before` (null: the list's end); the day list is that of `dayOffset`.
 * `depth`, when given, is the level it takes there (0 a task, 1 a subtask of the task above…); without it, the level of
 * the task it goes before.
 */
export interface Destination {
	readonly list: ListId;
	readonly before: string | null;
	readonly dayOffset: number;
	readonly depth?: number;
	/** When given, the section it goes into: a section's id, or null for the list's tasks outside any section. */
	readonly section?: string | null;
	/**
	 * A field's place among its list's drawn rows, as the port gives it: the row it stands before (a card's id, or a
	 * section header's row id), null at the list's end. The same place the core writes the task to.
	 */
	readonly row?: string | null;
	/** A drop on the list's column title (F159; the port's `titleDrop`): into the list, at the end of its part without a section, its projects kept. */
	readonly title?: true;
	/** When given, the task goes onto the calendar of the day `dayOffset`, starting at this minute from the day's start (`list` is "day"). */
	readonly at?: number;
	/** With `at`: the end it takes (null: no length); absent, a task keeps its length (none when it had no time). */
	readonly end?: number | null;
	/** When given, a new task goes as the last subtask of this task, wherever it stands (Add subtask on a calendar's task). */
	readonly under?: string;
	/** The other picked tasks carried with this one (F149): they go there too, in one write. */
	readonly along?: readonly string[];
	/** A new task written at the end of this list (the day's of `dayOffset`), which the screen as laid out can't show: its field stays where it stands. */
	readonly away?: { readonly list: ListId; readonly dayOffset: number };
}

/** A place the new task's bar offers: the lists, and a day picked on the month. */
export type PlaceId = "inbox" | "backlog" | "soon" | "soonFar" | "soonNear" | "now" | "date";

/**
 * What the bar has set for the task being typed: its labels, its projects (several, as the menu's), the description's
 * line under the title (null while it is closed), and whether the field writes a new section's name instead of a task.
 */
export interface EntryDraft {
	/** The labels chosen on the flag's panel. */
	readonly labels: readonly string[];
	/** The projects chosen on the bar; null while the bar offers none (a subtask's field): the field keeps its own, should it become a task's (its task gone elsewhere, #201). */
	readonly projects: readonly string[] | null;
	/** The description's line under the title: what is typed in it while it is open, null while it is closed. */
	readonly descriptionLine: string | null;
	readonly section: boolean;
	/** The rule the task is written with (the bar's Repeat), none without one. */
	readonly repeat: RepeatRule | null;
	/**
	 * A folded card's step renamed on its card (issue #99): its small line is a field too, the task the step lies in, typed
	 * (`text`) and written with the step's; `prefix`, the folded task's title drawn plain before it. Null or left out: none.
	 */
	readonly overLine?: { readonly prefix: string | null; readonly text: string } | null;
}

/**
 * The field a task is typed in (the plugin's one `QuickEntry` field): where its text is written, and the task whose
 * title it edits; a new task and a rename are the same field.
 */
export interface EntryField {
	/** Where the typed task goes: a list's slot, a minute of the calendar, the end of a calendar task's stack (`under`). */
	readonly at: Destination;
	/** The task renamed; null for a new one. */
	readonly renaming: string | null;
	/** The field stands in an open menu's stack (a calendar task's new subtask, or a card of the stack renamed), not on the screen. */
	readonly stack: boolean;
	/**
	 * The field stands on the full screen (F245, F246): a new last subtask of the task `at.under`, or the task `renaming`
	 * renamed in its title or its card there; the full screen draws it where the port says (`fullEntry`).
	 */
	readonly full?: boolean;
	/** The list whose card the rename stands on when it is one no new task is typed in (Done, issue #196), whatever list `at` names. */
	readonly drawnIn?: ShownList;
}

/** The field shifted a level, and what is set in it there. */
export interface EntryShift {
	readonly field: EntryField;
	readonly draft: EntryDraft;
}

/** Where the full screen draws its field (the core's `StackEntry`): in the title (the task shown renamed), or among its rows at `index`, a card renamed in its place or a new subtask at its depth. */
export type FullEntryAt = { readonly kind: "title" } | { readonly kind: "row" | "new"; readonly index: number; readonly depth: number };

/** A subtask's row on the full screen, every one at every depth, done and given up too (the core's `FullTree.rows`). */
export interface FullRow {
	readonly id: string;
	readonly depth: number;
	/** Its status, drawn: done fills its circle. */
	readonly status: "todo" | "inProgress" | "done" | "cancelled";
	/** Still to do: a closed one's title is struck. */
	readonly open: boolean;
}

/** A task above the one shown with a description: its id, its title, its description (markdown). Max, issue #100. */
export interface ParentNotes {
	readonly id: string;
	readonly title: string;
	readonly description: string;
}

/**
 * A task on the full screen (F239–F249; the design's «Задача на весь экран»): its title, the task it lies in (a level up),
 * its first project (a subtask's its parent's), every subtask unfolded, the faces of the task and of every row, and its
 * notes as the editor holds them (`seq`: a change made elsewhere replaces what the editor shows, a new `seq`).
 */
export interface FullTask {
	readonly id: string;
	readonly title: string;
	/** The title as drawn, each link by its word in the accent (F77, the core's `textParts`). */
	readonly titleParts: readonly TextPart[];
	readonly parent: { readonly id: string; readonly title: string } | null;
	/** Its project under the title: its name, and its node of the projects' tree a tap chooses (F243); null without one. */
	readonly project: { readonly name: string; readonly node: string } | null;
	readonly rows: readonly FullRow[];
	readonly faces: Readonly<Record<string, CardFace>>;
	readonly notes: { readonly text: string; readonly seq: number };
	/** Where the task stands (the core's `ScreenReader.placeOf`): another place than it was opened at, and the screen leaves it (F248, #197). */
	readonly stands: string;
	/** The tasks above it with a description, its parent first: their notes under its own (Max, issue #100). */
	readonly above: readonly ParentNotes[];
}

/** A rename's field as it opens: where it stands, what its bar starts with (the task's labels and project), its text. */
export interface RenameStart {
	readonly field: EntryField;
	readonly draft: EntryDraft;
	readonly text: string;
}

/** What Enter or a tap elsewhere does with the field's text (the plugin's `QuickEntry.enter` and `blur`): the port decides. */
export interface EntryCommit {
	/** The write; null when nothing is written (an empty text, a name unchanged). */
	readonly write: Promise<unknown> | null;
	/** The renamed card as it will read, shown on every card at once until the write is read back (F298); null for none. */
	readonly face: CardFace | null;
	/** The field open next (batch typing, a level out, a new task under a renamed one); null: typing ends. */
	readonly next: EntryField | null;
	/** What the next field's bar starts with. */
	readonly draft: EntryDraft;
}

/** The words of the Repeat page (the core's `REPEAT_WORDS`): its kinds, «Every», its units, the weekdays short and whole, Monday first, and Remove repeat. */
interface RepeatWords {
	readonly kinds: Readonly<Record<RepeatKind, string>>;
	readonly every: string;
	readonly units: Readonly<Record<RepeatUnit, string>>;
	readonly weekdays: readonly { readonly short: string; readonly name: string }[];
	readonly remove: string;
}

/**
 * The Repeat page (F202–F204; the design's «Повторы», variant А), the menu's and the bar's alike: the core's draft of the
 * rule (what is offered, what is chosen, whether − may go down, whether Remove repeat shows), a monthly schedule's day in
 * words («On the 5th»), the page's words. A tap is the core's `editRepeat` through the port (`repeatEdit`).
 */
export interface RepeatPage {
	readonly draft: RepeatDraft;
	readonly monthDay: string;
	readonly words: RepeatWords;
}

/**
 * The bar of a task being typed (F184–F189, the core's `EntryState`), as the port answers for the field where it stands
 * and what is set and typed: its buttons group by group as the table of task actions places them (`bar`, each with
 * `disabled` and `lit`), and what their panels offer.
 */
export interface EntryBar {
	readonly bar: readonly EntryBarGroup[];
	/** The flag's labels: `name` the tag's own (what a tap writes), `title` as the screen shows it (the core's `labelTitle`, #135), each on while the task is written with it; `tint` the colour of the flag and the field. */
	readonly labels: readonly { readonly name: string; readonly title: string; readonly color: string; readonly on: boolean }[];
	readonly tint: string | null;
	/** The Project page: the tree, each project checked while the field has it, folders not to be chosen. */
	readonly project: ProjectPage;
	/** What the place button shows, and the places its panel offers. */
	readonly where: { readonly id: PlaceId; readonly title: string } | null;
	/** `title` null: Date, whose word is the bar's own look. */
	readonly places: readonly { readonly id: PlaceId; readonly title: string | null; readonly on: boolean }[];
	/** The month page of Date: today, the day the field stands on, and the first day it can be put on (`YYYY-MM-DD`). */
	readonly date: { readonly today: string; readonly picked: string | null; readonly first: string };
	/** The Repeat panel as it opens: the field's rule, a new one drawn from the day of the field's place (F204). */
	readonly repeat: RepeatPage;
}

/** A project of a Project page (the bar's and the menu's), the tree in its order (the core's `MenuProjectOption`): how deep, whether the task has it, whether it can't be picked (a folder it hasn't). */
interface ProjectChoice {
	readonly name: string;
	readonly depth: number;
	readonly on: boolean;
	readonly disabled: boolean;
}

/** A Project page as the core's `MenuProject` offers it: the choices, whether No project is checked, the words of No project and «New project…». */
export interface ProjectPage {
	readonly options: readonly ProjectChoice[];
	readonly none: boolean;
	readonly noneLabel: string;
	readonly newLabel: string;
}

/** Where a task's menu is opened from: a list's card, a calendar's block, a card of a block's stack in its menu (F107), the full screen's task («⋯») or a subtask's card there. */
export type MenuFrom = "list" | "calendar" | "stack" | "full" | "fullSubtask";

/** How a timed task reminds on the iPhone. */
export type ReminderKind = "live" | "notification" | "alarm" | "none";
/** A list tile of Pick a date's page: where a tap sends the task (the core's `sendTo`). */
export type ListPlaceId = Exclude<PlaceId, "date">;

/**
 * A task's menu as the port offers it (the core's `TaskMenuModel`): `layout`, the task actions group by group as the table
 * places them (statuses, labels, the copy, When, Edit, the rows, Delete), and what its pages show. The screen
 * draws it and sends back what was tapped (`MenuAction`).
 */
export interface TaskMenuModel {
	readonly kind: "task";
	/** The task's title, the menu's own. */
	readonly title: string;
	/**
	 * The title of the task the status tiles and Delete write, as their questions name it: a folded card's shown step (the
	 * core's `statusTasks`, Max in issue #71: a folded card is the step he looks at), any other the task's own.
	 */
	readonly statusTitle: string;
	/** The task Open full screen opens: a folded card's shown step, any other the task's own; null in the bulk menu. */
	readonly shown: string | null;
	/** Subtask types on the card's step line, in First step's field, and writes `stepSubtask`: a folded card's menu (the core's `subtaskOnStep`). */
	readonly subtaskOnStep: boolean;
	readonly layout: readonly MenuActionGroup<TaskMenuActionId>[];
	/** The label tiles (the `label` action's group): a label's name, its colour, whether the task has it. */
	/** The labels' tiles: `name` the tag's own (what a tap writes), `title` as the screen shows it (the core's `labelTitle`). */
	readonly labels: readonly { readonly name: string; readonly title: string; readonly color: string; readonly on: boolean }[];
	/**
	 * Pick a date's page: today, the task's due day (shown picked), the first day that can be picked (the days before it
	 * drawn disabled), and whether Remove due date is offered. Days are `YYYY-MM-DD`.
	 */
	readonly date: { readonly today: string; readonly picked: string | null; readonly first: string; readonly removable: boolean };
	/** Pick a date's list tiles above the month (the core's `places`), each on while the task goes there; none for a subtask. */
	readonly places: readonly { readonly id: ListPlaceId; readonly title: string; readonly on: boolean }[];
	/** The Decide later page: its tile's title, and the first day that can be picked (`YYYY-MM-DD`); null where it isn't offered. */
	readonly decideLater: { readonly automatic: string; readonly first: string } | null;
	/** The Project page (F122, F123): the tree, each project checked while the task has it, folders not to be chosen. */
	readonly project: ProjectPage;
	/** The Reminder page's kinds, the task's own checked. */
	readonly reminders: readonly { readonly kind: ReminderKind; readonly checked: boolean }[];
	/**
	 * The Section page (F121; the core's `MenuSections`), where the task's column shows its list's sections: each section
	 * the list offers (empty ones and the presets too) with its name, `name` null for the tasks outside any (named
	 * `label`), a check on the one the task stands in; `create`, whether New section ends it. Null where it isn't offered.
	 */
	readonly sections: { readonly options: readonly { readonly name: string | null; readonly label: string; readonly checked: boolean }[]; readonly create: boolean } | null;
	/** The Repeat page as it opens: the task's rule, a new one drawn from the task's day (the core's `repeatOf`, F204). */
	readonly repeat: RepeatPage;
	/** The start of the task's description, over its copy (markdown); null without one. */
	readonly peek: string | null;
	/** The task whose notes the copy shows (a folded card's shown step, else the task): a tap on them opens it full screen (F129). */
	readonly peekTask: string | null;
	/** The tasks above the one the menu shows, top first (the core's `parents`): a path over the copy, a tap opening one full screen (Max, issue #89). */
	readonly parents: readonly { readonly id: string; readonly title: string }[];
	/** The tasks above the one the copy's notes are of that have a description, the nearest first (the core's `parentNotes`): their notes under its own, each signed (Max, issue #100). */
	readonly parentNotes: readonly ParentNotes[];
	/** A calendar's task: its open subtasks, standing between its copy and the panel (F107); none elsewhere. */
	readonly subtasks: readonly string[];
	/** The menu for several picked tasks: Delete's words, «Delete N tasks» (F140); absent, Delete. */
	readonly deleteLabel?: string;
	/** The assistant's rows for these tasks (Rephrase), last before Delete, or Stop while its run on them waits; none where no model is served. */
	readonly assistant?: readonly MoreRow[];
	/** The hand-offs to Claude (Discuss in Claude, issue #86): each a row after the assistant's, its page's rows; absent where none is offered. */
	readonly handoffs?: readonly MenuHandoff[];
}

/** A row of a hand-off's page: `open` opens the link, `copy` copies the prompt (the core's `MenuHandoffRow`). */
export interface MenuHandoffRow {
	readonly id: "open" | "copy";
	readonly label: string;
	readonly icon: string;
}

/** A hand-off to Claude as the core offers it (the core's `MenuHandoff`): its id, the row's and the back row's words, the page's rows, and what they open or copy. */
export interface MenuHandoff {
	readonly id: string;
	readonly label: string;
	readonly icon: string;
	readonly prompt: string;
	readonly link: string | null;
	readonly rows: readonly MenuHandoffRow[];
	readonly copied: string;
}

/** An event's menu: its one row, Open in Calendar. */
interface EventMenuModel {
	readonly kind: "event";
	readonly title: string;
}

/** A section header's menu (F62; the design's «Меню заголовка»): Rename and Remove section, as the core offers them. */
interface SectionMenuModel {
	readonly kind: "section";
	readonly list: ListId;
	/** Who the section is (`SectionRow.section`). */
	readonly section: string;
	readonly title: string;
	readonly rename: boolean;
	readonly remove: boolean;
}

export type MenuModel = TaskMenuModel | EventMenuModel | SectionMenuModel;

/** What ends a section's name typed in place: Enter, Escape, or a tap elsewhere. */
export type SectionNameEnd = "enter" | "escape" | "blur";

/** What a tap in a menu writes; the port says what it means for the task. */
export type MenuAction =
	| { readonly kind: "status"; readonly id: MenuStatusId }
	| { readonly kind: "label"; readonly name: string }
	/** A day: Today's or Tomorrow's tile (the day the layout gives it), or one picked on the month (`YYYY-MM-DD`); null: Remove due date. */
	| { readonly kind: "date"; readonly date: string | null }
	/** A list tile of Pick a date's page: the task goes there as it is (the core's `sendTo`). */
	| { readonly kind: "sendTo"; readonly list: ListPlaceId }
	| { readonly kind: "reminder"; readonly reminder: ReminderKind }
	/** A section of the Section page, or a new one's name as typed (the core's `toSection`: null outside any section, a blank name writing nothing). */
	| { readonly kind: "section"; readonly name: string | null }
	/**
	 * The Repeat page's rule as the menu closes (null: Remove repeat): written once, unless it is the task's own again (the
	 * core's `RepeatPage`, F120).
	 */
	| { readonly kind: "repeat"; readonly rule: RepeatRule | null }
	/** Put off until a day of the Decide later page (`YYYY-MM-DD`), or by its tile (null): the core picks the day. */
	| { readonly kind: "decideLater"; readonly date: string | null }
	/** A project of the Project page: on beside the task's others, or off (the core's `toggleProject`); null: No project, all off. */
	| { readonly kind: "project"; readonly name: string | null }
	/** «New project…» named `name` (F220): made at the tree's top unless the tree has it, and the task gets it (the core's `newProject`). */
	| { readonly kind: "newProject"; readonly name: string }
	| { readonly kind: "delete" }
	/** A row that leaves the screen for another tab or app: Open in Obsidian (the tasks file at the task's line), Open in Calendar (an event's). */
	| { readonly kind: "row"; readonly id: "openInObsidian" | "calendar" }
	/** A task's AI row (AI first step): the host asks the model about the task, and its answer is written as the row's own write is. */
	| { readonly kind: "assistant"; readonly id: "aiFirstStep" };

/**
 * What the screen is drawn in besides the day: the node of the projects' tree it is filtered by (null: every task), and
 * the project a new task typed under it starts with, both as the port names them (`ProjectsData.context`). Another node
 * is a change of context, drawn in place (spec, principle 3; F23); the view mode is one too (Decision 148).
 */
export interface ScreenContext {
	readonly node: string | null;
	readonly project: string | null;
	/** Done is drawn left of Inbox: the search brought the screen there (F257). Absent: it is not. */
	readonly done?: boolean;
}

/** A piece of a found task's words; `match`, a piece the search found (drawn picked out). */
export interface FoundPart {
	readonly text: string;
	readonly match: boolean;
}

/**
 * A task the search found (the core's `SearchHit`, F252–F254): its card's face; its title in pieces (none when the
 * title has no match); the line under it where the search found the query, its project's name or its notes; where it
 * stands among the projects while the screen is drawn in one («Дружба», «iPhone»), null otherwise.
 */
export interface Found {
	readonly id: string;
	readonly face: CardFace;
	readonly title: readonly FoundPart[];
	readonly line: { readonly kind: "project" | "notes"; readonly parts: readonly FoundPart[] } | null;
	readonly path: readonly string[] | null;
}

/** The tasks the search found in one list, under the list's name, the best first. */
export interface FoundGroup {
	readonly title: string;
	readonly hits: readonly Found[];
}

/**
 * Where a found task shows once the screen goes to it (the core's `reveal`, F255): its list (Backlog's under Inbox, a
 * subtask's where its task stands), the day of a task on a day, and the context it shows in: a project chosen that hides
 * it is let go.
 */
export interface Revealed {
	readonly list: ShownList;
	/** The day it stands on, in days from today: shown beside its calendar; null for a list of no day. */
	readonly day: number | null;
	readonly context: ScreenContext;
	/** No place of this screen shows it (Done outside Two columns' ribbon, F258): it opens on the full screen instead. */
	readonly full: boolean;
}

/**
 * The field for what the model missed under an answer (F312): its words, the write of its text into the task the model
 * chose (resolving to the line to show when it failed, null once written), and the same button pressed again.
 */
export interface AnswerField {
	readonly placeholder: string;
	readonly save: string;
	readonly saveAndAsk: string;
	write(text: string): Promise<string | null>;
	again(): void;
}

/** What an assistant's run came to, ready to draw (the core's `AssistantOutcome` but Stop, which shows nothing). */
export type Answer =
	| { readonly kind: "task"; readonly title: string; readonly face: CardFace; readonly notice: string | null; readonly note: string; readonly field: AnswerField | null }
	| { readonly kind: "failed"; readonly title: string; readonly words: string }
	/** An answer told in words alone, its writes done (Rephrase's renames): drawn as a failure is, but not as one. */
	| { readonly kind: "note"; readonly title: string; readonly words: string };

/** What a list's cards take besides a tap: picked (Select tasks, ⌘-click), carried, a new task typed among them. */
export interface ListAbilities {
	readonly pick: boolean;
	readonly carry: boolean;
	readonly type: boolean;
	/** A card let go on its title goes into the list (Decision 190): its title is a drop target. */
	readonly titleDrop: boolean;
}

/**
 * A row of «⋯» the assistant offers (the core's `AssistantOffer`, F261–F263): Best task or Find by topic, or Stop while its
 * run waits, its icon a spinning ring then. `asks`: a tap opens the search's field first, empty with this placeholder, and
 * Enter runs the row with what is typed; null: a tap runs it.
 */
export interface MoreRow {
	readonly id: string;
	readonly label: string;
	readonly icon: string;
	readonly running: boolean;
	readonly asks: string | null;
}

/** Every task: no node chosen. */
export const EVERY_TASK: ScreenContext = { node: null, project: null };

/**
 * A row of the projects' tree (the core's `ProjectsRow`, F210–F215): All, a project at its depth (a tile at the top, a
 * line of text deeper), No project, Done. What it shows and what a tap, a held card or a long press may do there, as the
 * port says.
 */
export interface TreeRow {
	readonly node: string;
	readonly kind: "all" | "project" | "none" | "done";
	readonly title: string;
	readonly depth: number;
	readonly tile: boolean;
	/** Its name grey: nothing open under it. */
	readonly muted: boolean;
	readonly selected: boolean;
	readonly hasBranch: boolean;
	readonly folded: boolean;
	/** A carried card may be let go on it. */
	readonly takesTask: boolean;
	/** A long press lifts it, to reorder or nest it. */
	readonly lifts: boolean;
	/** A card held over it a moment chooses it (`carryAt`), or unfolds its branch. */
	readonly opensOnHold: boolean;
	readonly unfoldsOnHold: boolean;
}

/** The projects' panel (the core's `ProjectsPanel`): its rows, shown or not, docked beside the lists (a wide screen) or over them with a dim. */
interface ProjectsPanelData {
	readonly rows: readonly TreeRow[];
	readonly open: boolean;
	readonly docked: boolean;
	/** A tap on the dim around it closes it. */
	readonly dimCloses: boolean;
}

/** The project menu (the core's `ProjectMenu`, F216–F219): Rename, Folder, the note, Delete project, with its words. */
export interface ProjectMenuData {
	readonly name: string;
	readonly renameLabel: string;
	/** The note attached: its name the row shows, its link; null without one. */
	readonly note: { readonly name: string; readonly link: string } | null;
	readonly attachLabel: string;
	readonly detachLabel: string;
	readonly folder: { readonly label: string; readonly on: boolean; readonly disabled: boolean; readonly reason: string | null };
	readonly remove: { readonly label: string; readonly title: string; readonly message: string; readonly confirm: string; readonly cancel: string };
}

/** The filter over the tasks (the core's `ProjectFilter`): the node's name, big; the cross that clears it; the chosen project's menu. */
interface FilterData {
	readonly node: string;
	readonly title: string;
	readonly clearable: boolean;
	readonly menu: ProjectMenuData | null;
}

/**
 * The projects as the main screen shows them (F205–F214): the panel, the filter over the tasks, whether the top row stands
 * over the columns (the folder button with the filter's name; else the button stands in the columns' titles' row), and the
 * context the screen is drawn in. Null for a screen fixed to its project (a note's block).
 */
export interface ProjectsData {
	readonly panel: ProjectsPanelData;
	readonly filter: FilterData | null;
	readonly topRow: boolean;
	readonly context: ScreenContext;
}

/** Where a project lifted in the tree, or the plus, lands at a gap of its rows: the depth its line is drawn at; null where nothing lands. */
export interface TreeLanding {
	readonly depth: number;
	/** A lifted project let go there stands elsewhere than it stands (the core's `ProjectsLanding.moves`). */
	readonly moves: boolean;
}

/** What a carry over the tree ends with (the core's `CarryEnd`): let go nowhere or cancelled, dropped in a list, the plus let go in the tree. */
export type CarryEnd = "nowhere" | "dropped" | "naming";

/** The port's answers that hold no screen's state: the views read them through `useRules`, the store as any part of the port. */
export interface ScreenRules {
	/** Whether letting the task go at `to` changes anything: false where it stands already (a card let go where it was lifted, a block at its own minute), and nothing is written. */
	changes(id: string, to: Destination): boolean;
	/** A minute from the day's start as the clock writes it: «14:15» (the day starts at the port's hour). */
	clockAt(minute: number): string;
	/** What a card let go on the column title of `list` (the day's of `dayOffset`) means (F159, the core's `titleDrops`); null for a list whose title takes no card (Done, By project). */
	titleDrop(list: ShownList, dayOffset: number): Destination | null;
	/** The minute a gesture lands on: `minute` snapped to the step the hour's height `hourPx` allows a finger moving `tolerancePx` (the core's snap, E3). */
	snap(minute: number, hourPx: number, tolerancePx: number): number;
	/** The levels a card may take between a card at level `above` and one at level `below` (null: none, or a section's header): the core's nesting (E7). */
	levels(above: number | null, below: number | null): LevelRange;
	/** Where the subtree of the row at `at` ends among rows at `levels` (null: a section's header, which ends any subtree and whose own is its section's cards): the index past its subtasks and theirs, the rows a carried card takes with it (the core's `subtreeEnd`). */
	subtreeEnd(levels: readonly (number | null)[], at: number): number;
	/** What the cards of `list` take besides a tap (F135, F257): picked for actions on several tasks (the core's `canPick`), carried, a task typed in; Done's none of them. */
	listDoes(list: ShownList): ListAbilities;
	/** The funnel's place that brings `list` into sight from `at` (the core's `funnelPlaceShowing`): `at` while it shows it, else the nearest that does. */
	placeShowing(list: FunnelList, at: FunnelSpot): FunnelPlace;
	/** A finger let go at least this fast, px/ms, sends the ribbon one place its way (the core's `SWIPE_FLICK_SPEED`). */
	readonly flickSpeed: number;
	/** The zoom a pinch let go at `hourPx` settles on, the whole day fitting at `wholeDayPx` (the core's `zoomAfterPinch`). */
	zoomAfterPinch(hourPx: number, wholeDayPx: number): Zoom;
}

/** The screen's data and its change: the view and the day read in the screen's context, the clock, Undo, the file and the sources. */
export interface ScreenReads {
	/**
	 * The view this screen draws, as the core gives it (`ViewChoice`, F10–F14): the mode drawn and its layout (columns,
	 * swipe, divider, rows' stack), the button's modes and icon, the wheel, the plates, the context. In the screen's own
	 * context: the main screen's, or a note's block's. A change fires `subscribe`.
	 */
	view(): ViewChoice;
	/**
	 * The funnel as the settings stand (`TaskService.funnel`, Soon whole or split): the ribbon's strip and stops, the
	 * wheel's icons and their names. A change of the setting fires `subscribe`.
	 */
	funnel(): FunnelModel;
	/** A mode picked in the view button's menu: kept on the device, every filter alike (F10, F15); a note's block keeps its own. */
	setViewMode(mode: ViewMode): Promise<void>;
	/** The menu's Subprojects row tapped: the chosen project's subprojects shown or not (F13, F14). */
	toggleSubprojects(): Promise<void>;
	/**
	 * The context the screen is drawn in from now on: what every read draws, and what a drop, a menu and a new task go by.
	 * The store's context is the one owner; it tells the port each time it changes, and a read never changes it.
	 */
	setContext(context: ScreenContext): void;
	/** The screen for the day `dayOffset` days from today, in the screen's context (`setContext`). */
	read(dayOffset: number): ScreenData;
	/** Fires after the data changed: a write, an edit from outside. Returns the unsubscribe. The screen reads again each minute too: what rides the now line and what is past changes with the clock. */
	subscribe(listener: () => void): () => void;
	/** Fires when the day starts at another hour (the settings' Day starts at): the screen opens today afresh (F50). Returns the unsubscribe. */
	onDayStartMoved(listener: () => void): () => void;
	/** `listener` when a write took something from a task unasked («Repeat removed»), with the words to show once. Returns the stop. */
	onNotice(listener: (text: string) => void): () => void;
	/** The present minute from today's start and the clock's time as the now line writes it: «14:20». */
	now(): Now;
	/** `listener` at the start of every minute by the port's clock (the core's `onMinute`): the store's one minute tick. Returns the stop. */
	onMinute(listener: () => void): () => void;
	/** `run` once, `ms` from now, by the core's timers (`wait`): a gesture's wait at an edge, a carry told again. Returns the cancel. */
	wait(ms: number, run: () => void): () => void;
	/** Creates the tasks file with its five empty sections (F6); the screen reads it once written. */
	createFile(): Promise<void>;
	/** The sources window's Refresh now (F276): Google asked again and the phone's calendars refreshed; resolves once the day's events are read anew. */
	refreshSources(): Promise<void>;
	/**
	 * The screen's own steps taken back and done again, as the core's `UndoService` keeps them (F267–F270): one action one
	 * step, an edit from outside none. Whether there is one to take back (Undo is dim without one) or to do again; a change
	 * of either fires `subscribe`.
	 */
	canUndo(): boolean;
	canRedo(): boolean;
	/** Takes the screen's last step back; resolves once written and read back: done, nothing to take back, or refused because the file changed under it. */
	undo(): Promise<UndoOutcome>;
	redo(): Promise<UndoOutcome>;
	/** What the notice says after `step` came out as `outcome` («Can’t undo: the tasks file changed»); null: no notice. */
	undoNotice(step: "undo" | "redo", outcome: UndoOutcome): string | null;
}

/** Where the columns stand: the divider's rule, the list's and a still layout's widths, the tree's bounds (the core's). */
export interface LayoutPort {
	/** A still layout's columns' widths at the divider's `share` in a view `viewWidth` wide (the core's `layoutWidths`); null for the ribbon. */
	layoutWidths(layout: ViewLayout, share: number, viewWidth: number, dividerWidth: number): LayoutWidths | null;
	/** The share a still layout's divider let go at `at` saves (the core's `layoutShareAt`). */
	layoutShareAt(layout: ViewLayout, at: number, viewWidth: number, dividerWidth: number): number | null;
	/** Slower than this, px/ms, a finger is careful (the core's `CAREFUL_SPEED`): the wheel turns freely. */
	readonly slowSpeed: number;
	/** The day list's width beside the calendar (the core's `listWidth`, core audit pair E8): its bounds on a phone, the width `share` draws in a window `viewWidth` wide. */
	readonly listBounds: { readonly min: number; readonly max: number };
	listWidths(share: number, viewWidth: number, dividerWidth: number): ListWidths;
	listShareOf(width: number, viewWidth: number, dividerWidth: number): number;
	/** The share a device that kept none opens with (the core's `DEFAULT_LIST_SHARE`). */
	readonly openingShare: number;
	/** The wheel's place the screen opens at, the one this device kept (the core's `firstPlace`); asked before the first read. */
	openingSpot(): FunnelSpot;
	/** The wheel's place the ribbon stands at now, kept on the device for the next opening (the core's `setFunnelPlace`). */
	keepSpot(spot: FunnelSpot): void;
	/** The projects tree's bounds and middle beside the lists (the core's `treeWidths`): what its divider moves within. */
	treeWidths(viewWidth: number, dividerWidth: number): ListWidths;
	/** The list's width where the divider dragged to make it `wanted` wide stands: under the finger, within the bounds. */
	dividerAt(wanted: number, widths: ListWidths): number;
}

/** A carried card, a stretched block and a lifted section: the place previewed, refused or taken, and the one write at the drop. */
export interface DragPort {
	/**
	 * The screen as it will stand once `move(id, to)` is written: drawn while the task is carried and at the drop, before
	 * the write's read-back. Writes made and not yet read back are in it already.
	 */
	preview(id: string, to: Destination): ScreenData;
	/** The carried task's place as it stands now, told as it changes: a port whose previews take a read of the file readies that one, so the drop draws it at once (By project's). */
	ready(id: string, to: Destination): void;
	/** Whether `to` takes the task: a place that refuses opens no place for it, and the card's place stays where it was. */
	takes(id: string, to: Destination): boolean;
	/**
	 * The screen while the `edge` dot of the calendar's task `id` is held at `minute` (from the shown day's start): the
	 * task drawn stretched as far as the rules let it (the end no earlier than the start; the start no later than the end,
	 * and on a task without a length no later than its start, which becomes its end).
	 */
	stretched(id: string, dayOffset: number, edge: Edge, minute: number): ScreenData;
	/**
	 * Where the task goes once its `edge` dot is let go at `minute`; null when nothing changes. Stretched no longer than
	 * `least` minutes it keeps no length; the bottom dot changes only how long it lasts (a task riding the now line keeps its
	 * start in the file).
	 */
	resized(id: string, dayOffset: number, edge: Edge, minute: number, least: number): Destination | null;
	/** Writes a task to `to`; resolves once written and read back. */
	move(id: string, to: Destination): Promise<void>;
	/**
	 * Whether letting the lifted section go before the header `before` (null: the list's end) moves it (the core's
	 * `groupPlaceOf`): not at its own place.
	 */
	sectionMoves(list: ListId, dayOffset: number, section: string, before: string | null): boolean;
	/** The section moved before the header `before` (null: the list's end), its tasks with it (the core's `moveGroup`). */
	moveSection(list: ListId, dayOffset: number, section: string, before: string | null): Promise<void>;
	/** The screen as it will stand once `moveSection` is written: drawn at the drop, before the write's read-back. */
	previewSection(list: ListId, dayOffset: number, section: string, before: string | null): ScreenData;
}

/** The quick entry (the field a task is typed in): where it opens, what its bar offers, what Enter writes. */
export interface EntryPort {
	/** Where a tap on the plus puts a new task's field, on the screen showing the day `dayOffset` days from today and the lists `shown` (F174); null where it opens none (By project's Done and a folder's own part, F237). */
	newTaskPlace(dayOffset: number, shown: readonly ListId[]): Destination | null;
	/** The end of `list` (the day's of `dayOffset`), in its last section, at the top level: where a double click on its free room opens a new task's field; null for a list no task is typed into (Done). */
	listEnd(list: ShownList, dayOffset: number): Destination | null;
	/** Where a new task's field open at `at` goes on as the screen turns to its lists (a done project comes back with the task just written, #179); null where it stays. */
	typedOnAt(at: Destination): Destination | null;
	/** Where a double click on the free room above section `section`'s header opens a new task's field: the end of the part drawn above it, above the first the list's tasks outside any section; null where none opens. */
	aboveSection(list: ShownList, dayOffset: number, section: string): Destination | null;
	/** Where Add subtask opens the field of a new last subtask of `id` opened `from` there: in its list under its last subtask, a level deeper (F124); a calendar task's in its menu's stack (F108). */
	subtaskPlace(id: string, dayOffset: number, from: MenuFrom): EntryField;
	/** The field shifted a level in (1) or out (-1) as the rules let it (its depth fitted between its neighbours), with what is set and typed, and what stays set there (a subtask takes no repeat); null where it can't go. */
	entryShift(field: EntryField, draft: EntryDraft, text: string, by: 1 | -1): EntryShift | null;
	/** The field opened at `field`'s place as the core opens it: the place fitted, and where it stands among the drawn rows (`Destination.row`). */
	entryAt(field: EntryField): EntryField;
	/** What a new task's field at `field` starts with set: in a project's screen its project, in a list's part that part's (the core's quick entry). */
	entryDraft(field: EntryField): EntryDraft;
	/** The bar of `field`, with what is set (`draft`) and typed (`text`). */
	entryBar(field: EntryField, draft: EntryDraft, text: string): EntryBar;
	/** What is set once the flag's label `name` is tapped: on when the task is not written with it, else off (the core's quick entry). */
	entryLabel(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft;
	/** What is set once the bar's Project page's `name` is tapped: on beside the others, or off (the core's quick entry). */
	entryProject(field: EntryField, draft: EntryDraft, text: string, name: string): EntryDraft;
	/**
	 * Where the field goes for a place picked on the bar (`date` with Date): the end of that list or day, when it is one of
	 * the lists the screen can bring into sight (`reach`); else the field stays and the task is written there.
	 */
	entryPlace(field: EntryField, choice: PlaceId, date: string | null, reach: readonly ListId[]): EntryField;
	/** The text the description's line opens with (Description on the bar): a renamed task's own description, else empty. */
	entryDescription(field: EntryField): string;
	/** Rename of the task `id` from its menu opened `from` there (F117): the field in the card's place, the bar set as the task is. */
	rename(id: string, from: MenuFrom, dayOffset: number): RenameStart;
	/** Enter (`next`) or a tap elsewhere on `field` holding `text`: what is written and which field opens next. */
	commit(field: EntryField, text: string, draft: EntryDraft, next: boolean): EntryCommit;
	/**
	 * The field `field` is gone from the screen without `commit` ending it (Escape, another field or a menu over it, the
	 * screen stopping): what the port held for it ends with it, so the next field starts from the file.
	 */
	entryEnded(field: EntryField): void;
	/** Whether a project's name as typed names nothing (the core's `isBlankProjectName`): «New project…» then makes none and goes back to the projects. */
	blankProjectName(name: string): boolean;
	/**
	 * «New project…» on the bar (F220): the project named `name` made at the tree's top unless the tree has it (any case),
	 * no task given it yet (the core's `newProject(name, [])`); resolves to the project the field may take, null for none
	 * (a name of nothing, a folder's).
	 */
	newProject(name: string): Promise<string | null>;
}

/** A task's and a section's menu: the model, what a tap writes, the Repeat page, First step, folding, sections. */
export interface MenuPort {
	/** The Repeat page after a tap on it (the core's `editRepeat`); null when the tap changes nothing or would make a rule the file can't take. */
	repeatEdit(page: RepeatPage, change: RepeatChange): RepeatPage | null;
	/** What the menu of the task or event `id` offers, opened `from` there on the screen of the day `dayOffset` days from today. */
	menu(id: string, from: MenuFrom, dayOffset: number): MenuModel;
	/**
	 * Writes what was tapped in the menu of `id` opened `from` there on the day `dayOffset` (a status tile of a folded block writes its step);
	 * resolves once written and read back, to the task's id as the file now has it (the core's key is fresh after a
	 * write, so a menu left open on its page goes on with it), null once it is gone.
	 */
	act(id: string, action: MenuAction, from: MenuFrom, dayOffset: number): Promise<string | null>;
	/**
	 * The screen while First step's field is open on the task `id` (F199, the core's `firstStepScreen`): the task folded,
	 * its subtasks gone under its card, its card two lines, where the step will stand small over an empty step (`under`:
	 * Subtask's field, on the step the card shows).
	 */
	firstStepView(id: string, dayOffset: number, under?: boolean): ScreenData;
	/** First step's text written as the task's first subtask, the task folded on it (the core's `firstStep`; a blank text writes nothing). */
	firstStep(id: string, text: string): Promise<void>;
	/** Subtask's text on a folded card written as the last subtask of the step it shows, the card still folded (the core's `stepSubtask`). */
	stepSubtask(id: string, text: string): Promise<void>;
	/** A tap on a list card's counter (F196): the task's subtasks fold away under its card, or show again (the core's `toggleCollapsed`). */
	fold(id: string): Promise<void>;
	/** What a section's name typed in place ends with (the core's `sectionNameEnd`): the name to write, null for none (the old name stays). */
	sectionNameEnd(how: SectionNameEnd, text: string): string | null;
	/** Renames the section `section` of `list` (the day's of `dayOffset`) as typed (the core's `renameGroup`); resolves once written and read back. */
	renameSection(list: ListId, dayOffset: number, section: string, name: string): Promise<void>;
	/** Removes the section's heading, its tasks joining No section (the core's `removeGroup`). */
	removeSection(list: ListId, dayOffset: number, section: string): Promise<void>;
	/** The menu for the tasks `ids` picked at once (the core's `bulkMenu`, F140–F144), opened over the screen of the day `dayOffset`. */
	bulkMenu(ids: readonly string[], dayOffset: number): TaskMenuModel;
	/** Writes what was tapped in the bulk menu on every picked task, in one write; resolves to their ids as the file now has them (null for one gone). */
	actAll(ids: readonly string[], action: MenuAction, dayOffset: number): Promise<readonly (string | null)[]>;
	/** A tap on an assistant's row of the menu of `ids` (one task's opened from `from`, or the picked tasks' when `many`) over the day `dayOffset`: its run starts on the tasks the menu shows (a folded card's step), or stops while it runs; its answer comes as the host shows it. */
	pressAssistant(id: string, ids: readonly string[], many: boolean, from: MenuFrom, dayOffset: number): void;
	/** A row of a hand-off's page: the host opens `handoff.link` (`open`) or copies `handoff.prompt` and says `handoff.copied` (`copy`). */
	handoff(handoff: MenuHandoff, row: MenuHandoffRow["id"]): void;
}

/** The full-screen task: its levels, its notes, its subtasks' circles. */
export interface FullPort {
	/** The task `id` on the full screen, as the file now has it; null once it is gone from its place (F248). */
	full(id: string): FullTask | null;
	/** Where the full screen of `id` draws the open field (`EntryField.full`); null where it draws none. */
	fullEntry(id: string): FullEntryAt | null;
	/** The circle of a subtask on the full screen: done, or open again (F241). Resolves once written and read back. */
	tick(id: string): Promise<void>;
	/** The full screen's notes of `id` typed: written by the port after a pause in typing (F244). */
	typeNotes(id: string, text: string): void;
	/** The notes' editor took or lost the focus: a change made elsewhere replaces its text only while it has none. */
	focusNotes(id: string, focused: boolean): void;
	/** The full screen leaves `id` (Done, another level, Close): what waits is written now. */
	leaveNotes(id: string): Promise<void>;
}

/** Select tasks: the picks as the core's rules take them, and the picked tasks carried along. */
export interface PicksPort {
	/** Whether a carry that ended so ends Select tasks (the core's `endsSelection`): one that landed does, whatever it carried. */
	endsPicking(landed: boolean): boolean;
	/** The picked tasks that go along when `lifted` is carried (the core's `carried`, F149): the others, but those under another picked one; none when `lifted` is not picked. */
	carriedWith(lifted: string, picked: readonly string[]): readonly string[];
	/** Nothing picked, Select tasks off (the core's `NO_PICKS`): a screen's picks as it opens. */
	readonly noPicks: Picks;
	/**
	 * A card of `list` tapped or clicked with `keys` (the core's `tapPick`, F135, F138, F145); `cards`, its list's cards in
	 * order: the picks after it, whether the selection took the tap, and what opens (the picked tasks' menu, the card's own).
	 */
	tapPick(picks: Picks, id: string, list: ShownList, cards: readonly string[], keys: PickKeys): PickTap;
	/** Select tasks turned on, keeping the ⌘-picks, or off, every pick let go (the core's `setPicking`). */
	setPicking(picks: Picks, on: boolean): Picks;
	/** A press beside the cards (the core's `pressedBeside`, F145): the ⌘-picks go, Select tasks keeps its picks. */
	pressedBeside(picks: Picks): Picks;
	/** The picks once the card `id` is lifted (the core's `liftedPicks`): one not picked, outside Select tasks, lets the ⌘-picks go. */
	liftedPicks(picks: Picks, id: string): Picks;
}

/** The search, a found task brought into sight, and «⋯»'s assistant. */
export interface FindPort {
	/** The tasks whose words hold `query`, grouped by list (the core's `search`, F252–F254); an empty query finds nothing. */
	search(query: string): Promise<readonly FoundGroup[]>;
	/** The found task `id` shown (the core's `reveal`, F255): its tasks unfold over it, and where the screen goes to show it. Null once it is gone. */
	reveal(id: string): Promise<Revealed | null>;
	/** «⋯»'s rows the assistant offers now (F261); none where no model is served (F266). */
	moreRows(): readonly MoreRow[];
	/** Something «⋯» started still runs: its dots are a spinning ring (F262). A change of it or of the rows fires `subscribe`. */
	busy(): boolean;
	/** A tap on an assistant's row of «⋯»: its run starts, or stops while it runs (F263); its answer comes as the host shows it. `input`: what was typed in the field the row asks for. */
	pressMore(id: string, input?: string): void;
	/** Whether Enter in the field the row `id` asks for runs it with `text` (the core's `acceptsInput`). */
	acceptsInput(id: string, text: string): boolean;
}

/** The projects' panel, the filter and the tree: choosing, renaming, moving, a card carried onto a project. */
export interface ProjectsPort {
	/** The projects' panel, the filter and the context on a `wide` screen, as this device keeps them; null for a screen fixed to its project. A change fires `subscribe`. */
	projects(wide: boolean): ProjectsData | null;
	/** A row of the tree tapped (F213): a node not chosen is chosen; the chosen one folds or unfolds its branch; on a narrow screen a pick closes the panel. */
	pickNode(node: string, wide: boolean): Promise<void>;
	/** The cross beside the filter's name (F208): what the name names taken off, the topic while one is on, else the node. */
	clearFilter(): Promise<void>;
	/** The folder button (F205): the panel shown or hidden, kept on the device. */
	setPanel(open: boolean): Promise<void>;
	/** The project menu's Rename (F216): whether the name was taken (a blank one, the same, another project's are not). */
	renameProject(from: string, to: string): Promise<boolean>;
	/** The project menu's Folder (F217). */
	setProjectFolder(name: string, folder: boolean): Promise<void>;
	/** The project menu's note (F218): attached by its link, or taken off (null). */
	setProjectNote(name: string, link: string | null): Promise<void>;
	/** The project menu's Delete project (F219): its tasks keep everything but it. */
	deleteProject(name: string): Promise<void>;
	/** Where a project lifted in the tree (`lifted`; null: the plus) let go at gap `gap` of the rows (before row `gap`), `shift` px sideways, lands; null where it can't. */
	treeLanding(gap: number, shift: number, lifted: string | null): TreeLanding | null;
	/** The project of `node` lifted in the tree and let go at gap `gap`, `shift` px sideways (F215): reordered, nested or taken out a level. */
	moveProject(node: string, gap: number, shift: number): Promise<void>;
	/** The plus let go in the tree at gap `gap`, `shift` px sideways (F226), its name typed: the project made there and chosen; whether it was (a blank name, one the tree has make none). */
	createProject(name: string, gap: number, shift: number): Promise<boolean>;
	/** Cards (or the plus, `plus`) lifted for a carry that may reach the tree (F221–F226): the port keeps what is carried and the filter it was lifted under. */
	startCarry(ids: readonly string[], plus: boolean, wide: boolean): Promise<void>;
	/** The carrying finger at the narrow screen's left edge (`edge`) or over the row `node`, now by the port's clock: resolves to how long, ms, until it should be told again (null: nothing waits). */
	carryAt(edge: boolean, node: string | null): Promise<number | null>;
	/** The carried cards let go on the row `node` (F221): each gives up the project it was shown under for the row's. */
	carryOnNode(node: string): Promise<void>;
	/** The carry ends otherwise: nowhere (the lift's filter back), dropped in a list, or the plus let go in the tree. */
	endCarry(how: CarryEnd): Promise<void>;
}

/** The screen's port (spec, «Data and writes»): its parts by owner, one implementation (`CorePort`, `MockPort`). */
export interface ScreenPort extends ScreenRules, ScreenReads, LayoutPort, DragPort, EntryPort, MenuPort, FullPort, PicksPort, FindPort, ProjectsPort {}
