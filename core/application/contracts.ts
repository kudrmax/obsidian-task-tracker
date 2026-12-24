import type { GroupName, LocalDate, ReminderKind, SectionKey, Slot, TaskStatus } from "../domain/Task";
import type { RepeatRule } from "../domain/Repeat";
import type { DescriptionEdit } from "../domain/description";
import type { EndList, GroupedList, GroupPlace } from "../domain/Lists";
import type { Placement, TaskDraft } from "../domain/Placement";
import type { LabelColor, LabelLevel } from "../domain/Label";
import type { PresetColor, PriorityColor } from "../domain/Color";
import type { DayColumn, DayRelation, TaskScreen } from "../domain/Days";
import type { DueLabel } from "./dayLabels";
import type { DayBoundary } from "../domain/DayBoundary";
import type { SectionChoice, SectionOffer } from "./sections";
import type { ListPlace } from "./nesting";
import type { ListView } from "./sections";
import type { ZoomLevel } from "./timelineZoom";
import type { TreePlace } from "../domain/ProjectTree";

export type { GroupName, LocalDate, ReminderKind, SectionKey, TaskStatus };
/** Where a project goes in the tree: among `parent`'s subprojects (null: the top level), right before `before` or last. */
export type { TreePlace };
/** Whether two slots are the same time: the same day, start and end. */
export { sameSlot } from "../domain/Task";
export type { RepeatRule, RepeatUnit, Weekday } from "../domain/Repeat";
/** Whether two rules are the same but for where they are anchored: the UI asks, never compares rules itself. */
export { sameRule } from "../domain/Repeat";
/** The parts a rule is worded with («every 3 weeks», «on the 5th», a weekly schedule's days): the UI composes its summary from them. */
export type { RepeatParts } from "../domain/Repeat";
/**
 * The repeat panel's rules: `repeatDraft(day, rule)` is what it offers and shows for a rule (a new one from `day`, a task's
 * `repeatDay` or the quick entry's), `editRepeat(draft, change)` the draft after a tap, or null when the tap changes nothing.
 */
export { editRepeat, repeatDraft, type RepeatChange, type RepeatDraft, type RepeatKind } from "../domain/RepeatDraft";
/** Where a day begins: the UI places slots, events and now on the timeline by it. */
export { DayBoundary } from "../domain/DayBoundary";
/** Minutes from the start of the shown day to a card's start and end; a null end for a task without a duration. */
export type { Span as DaySpan } from "../domain/DayBoundary";
import type { Span as DaySpan } from "../domain/DayBoundary";
import type { ResizeEdge, StretchSpan } from "./TimelineSpans";
export type { ResizeEdge, StretchSpan } from "./TimelineSpans";
/** A task's id from its key: what the UI tells tasks apart by. */
export { keyId } from "./taskKeys";
/** The level a card in a gap among cards with levels takes: the nesting rules of the file. */
export { fitLevel, type GapPlace, type Header, type LevelCard, type ListCard, type ListPlace } from "./nesting";
/** What a drop in a gap means, and none when it changes nothing; which section a gap is in; where a lifted section goes; the levels between two cards; where a card's subtree ends. */
export { gapAt, groupPlaceOf, levelsBetween, placeOfDrop, sameGap, subtreeEnd } from "./nesting";
/** Typing tasks in place: every rule of the quick entry, the frontend drawing its state and turning gestures into its calls. */
export { QuickEntrySession, type EntryAt, type EntryBarAction, type EntryBarGroup, type EntryDrawing, type EntryProject, type EntrySpot, type EntryState, type ListEntry as EntryInList, type PendingText, type PlaceChoice, type PlaceMove, type QuickEntryTasks, type QuickEntryView, type StackAt, type StackEntry, type WriteLine } from "./QuickEntrySession";
/** Where the screen stands, the lists each place shows, and the place a list is shown from. */
export { SWIPE_FLICK_SPEED, swipeLanding, type EntryList } from "./screenPlaces";
/** The funnel's places as the wheel and a swipe walk them, without Projects: the tree is a panel whose node filters them. */
/** The rows view's list heights from measured lists: one that scrolls ends under a whole card and the fade (`stackedLists(lists, room, fade)`). */
export { type StackedList, stackedLists } from "./stackedRows";
/** How each view mode stands (`ViewChoice.layout`), its columns' widths and the share a divider let go saves. */
export { type LayoutColumn, type LayoutColumnId, type LayoutList, type LayoutStack, type LayoutWidth, type LayoutWidths, layoutShareAt, layoutWidths, type ViewLayout } from "./viewLayout";
import type { ViewLayout } from "./viewLayout";
/** Whether a carry's end ends Select Tasks (`endsSelection(end)`): one that landed does, whatever path it took. */
export { endsSelection } from "./projectsCarry";
export { funnelPlaceShowing, stepFunnel, type FunnelAt, type FunnelPlace, type FunnelSpot } from "./screenPlaces";
/** The funnel Soon whole or split: the ribbon's strip and stops, the wheel's icons, every list's name (`TaskService.funnel`). */
export type { FunnelModel, FunnelStop, StripColumn, WheelIcon, WheelKey } from "./funnelModel";
import type { FunnelModel } from "./funnelModel";
/** The lists a field can stand in for a mode and a place. */
export { viewEntryLists } from "./viewModes";
/** The Projects screen's list as the quick entry reads it: a list the field stands in, like a funnel's column. */
export { projectsEntryLook, type EntryListLook, type EntryPart } from "./projectsEntry";
/**
 * The copy of a pressed card that shows its whole title: `wholeWidth(card, room)` how wide it grows (null: the card shows
 * its title whole and is lifted itself), `grownStart(start, size, grown, room, margin)` where it starts on one axis.
 */
export { grownStart, type GrownWidth, type TitleFit, type WholeRoom, wholeWidth } from "./wholeCard";
import type { EntryList as EntryListOf, FunnelAt as FunnelAtOf, FunnelPlace as FunnelPlaceOf, FunnelSpot as FunnelSpotOf } from "./screenPlaces";
/** What Enter, Escape and a tap elsewhere mean for a section's name typed in place. */
export { sectionNameEnd, type SectionNameEvent } from "./SectionNameEntry";
/** What each list of a screen does (`ScreenList`: a funnel column, Done, By project's), and where its cards open their menu from. */
export { foundDrawsDone, screenCardFrom, screenListColumn, screenListDoes, type ScreenList, type ScreenListDoes, searchShowsPaths } from "./screenLists";
/** The screen's own words: a missing tasks file, a menu of picked tasks. */
export { missingFileWords, type MissingFileWords, pickedWords, type PickedWords } from "./screenWords";
/** What a task menu's repeat page writes: a rule changed there as the menu closes, unless it is the task's own again; Remove at once. */
export { RepeatPage } from "./RepeatPage";
/** When the full screen's description editor writes, and when a change made elsewhere replaces what it shows. */
export { DESCRIPTION_PAUSE_MS, DescriptionDraft } from "./DescriptionDraft";
/** A list in its sections, and whether it shows their headers. */
export type { ListGroup, ListGroupKind, ListRow, ListView } from "./sections";
/** What the corner of a card shows on a column's day: the due date unless it is that day, and the repeat icon. */
export { cardDue, type CardDue } from "./cardDue";
/** Where in its list's sections a task, or several, can go from a menu, by the sections offered with the screen. */
export type { SectionChoice, SectionOffer } from "./sections";
/** A task's text cut into text and links, each link by its word. */
export { textParts, type TextPart } from "../domain/TaskText";
import type { LabelPaint, ScreenBehaviour, SectionNames } from "../settings";
export type { LabelPaint, ScreenBehaviour, SectionNames } from "../settings";
/** The list column's width beside the calendar: drawn, its bounds, its middle, and the share a divider let go saves. */
export { CAREFUL_SPEED, DEFAULT_LIST_SHARE, dividerAt, LIST_WIDTHS, listShareOf, type ListWidths, listWidths, treeWidths } from "./listWidth";
export type { Clock } from "./ports";

/** A label, and the colours it may be drawn in, in the order the settings offer them. */
export { CLEAR_COLOR, type LabelColor, type LabelLevel, labelTitle, prefixedTitle } from "../domain/Label";
export { isPresetColor, PRIORITY_COLORS, type PresetColor, type PriorityColor, usableColor } from "../domain/Color";
export type { DayColumn, DayRelation, EndList, GroupedList, GroupPlace, Placement, TaskDraft, TaskScreen };
/** How a label's colour paints a card, and a calendar's an event, in either theme: every frontend draws the same shades. */
export { bgAlphaFor, eventColors, type EventColors, eventHex, inkOf, pastEventPaint, type PriorityShades, shadesOf, type Theme } from "./paints";
/** A day as the screens name it (`Today`, `Tue, 3 Nov`), and a due date as a card's corner writes it. */
export { dayTitle, type DueLabel, dueLabel } from "./dayLabels";
/** How deep each event of a day lies over the others on the timeline. */
export { type EventLevel, eventLevels, type EventSpan } from "./eventLevels";
/** The timeline's zoom: its levels, the grid of lines and labels at an hour's height. */
export { DEFAULT_ZOOM_HOUR, formatZoomLevels, type Grid, type GridMark, gridAt, gridMarks, type GridMeasures, labelHidesNearNow, levelsFor, type Zoom, zoomAfterPinch, type ZoomLevel, zoomShown } from "./timelineZoom";
/** Where a finger carrying a card stands in a list, and the branch lines a row or an open gap draws: every frontend drops and draws alike. */
export { type Branch, branchOf, carriedMiddle, gapBranch, levelAt, type ListSpan, type PlacedCard, type PlacedHead, placeAt } from "./listDrop";
/** The stack of task cards on the timeline: tasks never share the width, each on its time or one gap under the card before. */
export { durationParts, type LevelledSpan, overlayLeft, stackCorner, timeParts, type StackBox, type StackCard, stackTasks, type TaskSpan, type TimelineInsets } from "./timelineStack";

/**
 * How the UI names a task between a read and an action: its section, its index among the tasks of that section, the
 * path down to it when it is a subtask, and its raw line as read. A service rejects the action with StaleTaskError when
 * the line at that place no longer matches `raw`.
 */
export interface TaskKey {
	readonly section: SectionKey;
	/** A subtask's is that of the task it belongs to. */
	readonly index: number;
	/** Indexes among the subtasks, from the task down to this one; empty for a task. */
	readonly path: readonly number[];
	readonly raw: string;
	/**
	 * Its task's id (`TaskItem.id`), on every key the core gives: an action finds the task by it wherever writes since
	 * moved it, as long as the task is there. A key without one is found by its place and line.
	 */
	readonly id?: string;
}

/**
 * Where to create a task: a place in a list, a place in the day column on `date` (its list and day are the column's,
 * see `dayColumn`), a place among subtasks, a slot on the calendar, or a place of the Projects screen's list.
 */
export type NewTaskPlace =
	| { readonly kind: "list"; readonly list: GroupedList; readonly group: GroupName; readonly before: TaskKey | null; readonly date?: LocalDate }
	| { readonly kind: "day"; readonly date: LocalDate; readonly group: GroupName; readonly before: TaskKey | null }
	| { readonly kind: "subtask"; readonly parent: TaskKey; readonly before: TaskKey | null }
	| { readonly kind: "slot"; readonly slot: Slot }
	| ProjectsPlace;

/**
 * A new task typed in the Projects screen's list, in part `group` (`ProjectsSection.group`) before card `before` (null:
 * the part's end), as the screen stands when it is written: in the list that part writes into (`ProjectsSection.newTask`;
 * `placement`, a place chosen in the entry's bar, instead), next to the nearest card of that list above it in the part,
 * else right before the nearest one below, else at that list's end. Its project is `createInPlace`'s own argument.
 */
export interface ProjectsPlace {
	readonly kind: "projects";
	readonly group: GroupName;
	readonly before: TaskKey | null;
	readonly placement?: Placement;
	/** The node whose list it is (`projectsScreen(node)`, by project); left out, the device's Projects screen's. */
	readonly node?: ProjectsNodeId;
}

/** Where a section is written from the quick-entry field: a top-level place in a column that shows sections. */
export type SectionPlace = Extract<NewTaskPlace, { readonly kind: "list" } | { readonly kind: "day" }>;

/** A group of a list where it stands in the file: a section (`name`) or No section (null). */
export interface ListSection {
	/**
	 * Who the section is, as `TaskItem.id` is who a task is: the same through a rename, a move and every write to its
	 * tasks; a section made gets a new one. No section's is `NO_SECTION_ID`. What a view keys its header by.
	 */
	readonly id: string;
	readonly name: GroupName;
	/** A section with no task under its heading: a column of its list shows its heading and the No tasks plate. */
	readonly empty: boolean;
}

/** Of a task's own subtasks: how many are done out of those not given up. */
export interface SubtaskProgress {
	readonly done: number;
	readonly total: number;
}

/** A project as the screens show it: a name of the `## Projects` tree, where it stands, and the note attached to it. */
export interface ProjectRef {
	/** Its name: what a menu, the tree and a tooltip show, and what every project call takes. */
	readonly name: string;
	/** The names from the top of the tree down to it, itself last: search's «Дружба › iPhone». */
	readonly path: readonly string[];
	/** The link of the note attached to it (the text inside `[[…]]` on its tree line); null without one. */
	readonly note: string | null;
	/** A note is attached: the project menu's Note row opens it. */
	readonly canOpenNote: boolean;
	/** The card shows the folder mark: everywhere but on the Projects screen, where the tree says the project. */
	readonly mark: boolean;
	/**
	 * A folder (`🗃️` on its tree line): it only holds subprojects, so nothing gives a task it (the Project page's option
	 * disabled, the tree's row and its own part taking no card, no plus naming it). A task given it by hand shows under it.
	 */
	readonly folder: boolean;
}

/** A note that had the project tag: what the `Projects` port gives the one move to projects. */
export interface ProjectNote {
	readonly name: string;
	readonly path: string;
	/** The shortest link text Obsidian would write to it. */
	readonly link: string;
}

export interface TaskItem {
	/**
	 * Who the task is for the life of the service: the same through every write the service makes to it (whatever changes
	 * in its line, wherever it moves), through a re-read of the file and an edit elsewhere that leaves its line in place,
	 * and through undo. A task made gets a new one; a task removed takes its away. What a view keys its card by; `key` is
	 * the task as read, what an action names.
	 */
	readonly id: string;
	readonly key: TaskKey;
	readonly text: string;
	/** `text` with each link's word in its place: for where a link can't be shown, such as a question about the task. */
	readonly title: string;
	/**
	 * `title` as the screen shows it, its labels' prefixes before it (`prefixedTitle`): the full screen's title, the menu's.
	 * Never to edit: a rename starts from `text`. The phone's door gives `title` itself.
	 */
	readonly shownTitle: string;
	readonly status: TaskStatus;
	readonly dueDate: LocalDate | null;
	readonly slot: Slot | null;
	/** How long its slot lasts in minutes; null without a slot or without a duration. */
	readonly durationMin: number | null;
	/** How the phone reminds of the task at its slot's start; a task without a slot keeps the default. */
	readonly reminder: ReminderKind;
	/** The rule after the task's repeat marker; null for a task that does not repeat. */
	readonly repeat: RepeatRule | null;
	/** Not done and not given up: todo or in progress. */
	readonly open: boolean;
	/** The day it was done or given up, as its line says; null while open, or closed before the plugin wrote the day. */
	readonly closedOn: LocalDate | null;
	/** The task itself may be given a rule: an open whole task; a closed one repeats no more, a subtask only with its task (`whole`). */
	readonly repeatable: boolean;
	/** Put off by Decide later: the interval its line keeps, in days; null for a task that is not. Its day draws it in the Decide later section. */
	readonly decideLater: number | null;
	/**
	 * What a repeat set on this task is set on: the top-most task it belongs to (itself, for one under none), its rule, the
	 * day a new rule on it is drawn from, and whether it may repeat. What the Repeat row and page read, a subtask's too.
	 */
	readonly whole: { readonly repeat: RepeatRule | null; readonly repeatDay: LocalDate; readonly repeatable: boolean };
	/** The labels the task is tagged with, in the settings' order. */
	readonly labels: readonly LabelLevel[];
	/** The colours its card is drawn in: its labels' in the settings' order, at most `MOST_CARD_COLORS`; the first tints it. None without labels. */
	readonly colors: readonly PriorityColor[];
	/** The section of its list it sits in; null outside any. */
	readonly group: GroupName;
	/** Its first project, a subtask's its parent's; null for none. */
	readonly project: ProjectRef | null;
	/** All its projects, in its line's order, a subtask's its parent's. */
	readonly projects: readonly ProjectRef[];
	/** The list the task is in, its task's for a subtask. */
	readonly list: SectionKey;
	/** It sits under another task. */
	readonly isSubtask: boolean;
	/** The day the task stands on: its slot's, today for Now, else its due date. */
	readonly day: LocalDate | null;
	/** The day a new rule on the task is drawn from (`repeatDraft`): the day `setRepeat` anchors it at, else today. */
	readonly repeatDay: LocalDate;
	/**
	 * What may be done to it: put off (not a closed task or subtask), its due date taken off (one it has, not today's), a reminder (a task
	 * on a time), stopped (a task that repeats and may), a description added (one without any), its subtasks folded away (one with an open subtask).
	 */
	readonly can: {
		readonly postpone: boolean;
		readonly removeDue: boolean;
		readonly remind: boolean;
		readonly stop: boolean;
		readonly addDescription: boolean;
		readonly fold: boolean;
		/** Its time stretched by the dots on its edges: a task on the timeline. */
		readonly resize: boolean;
		/** Put into a project, or taken out: a task; a subtask's is its parent's (its menu shows it, disabled; a drop on the tree takes none). */
		readonly setProject: boolean;
		/** Given a first step (`TaskService.firstStep`): an open task or subtask, at any depth. */
		readonly firstStep: boolean;
		/** Moved as a whole, to a list, a day or a section (the agents' `move` and `section`): a task out of Done; a subtask stands under its task. */
		readonly move: boolean;
		/**
		 * Sent to a list (Inbox, Backlog, Soon or a Soon part) as it is (the agents' `move` to a list): a task that moves and
		 * stands on no time; a task on the timeline has its time taken off first (`clearSlot`), so a list never silently drops it.
		 */
		readonly toList: boolean;
		/** A point, a context line or the work trace added to its description (`editDescription`'s kinds but `own`): an open task or subtask. */
		readonly annotate: boolean;
		/** Put off by Decide later, with its whole task: the top-most task it belongs to is open and does not repeat. */
		readonly decideLater: boolean;
	};

	/** How a list's card draws it and what the card's taps open: a folded task with an open subtask shows its next step. */
	readonly card: TaskCard;
	/** How the timeline's block draws it and whose menu a tap opens: a folded task's next step. */
	readonly block: TaskBlock;
	/**
	 * The card First step's field is drawn as, from the menu's tap until the field closes: a folded card whose `over` says
	 * where the step will stand («first in „Task“», the task's title with its labels' prefixes; issue #101) and whose
	 * step line (`text`, `title`, empty) is the field. `step` is null: the field writes `TaskService.firstStep(key, text)`,
	 * not a status.
	 */
	readonly firstStepCard: TaskCard;
	/**
	 * The same card for Subtask on a folded card (`TaskMenuModel.subtaskOnStep`, writing `stepSubtask`): its `over`
	 * names the step the subtask goes in («first in „Step“»: the step has no open subtask, or it would not be the step).
	 * Null for a task that shows no step.
	 */
	readonly stepSubtaskCard: TaskCard | null;
	/**
	 * A folded task's next step (`card.step`, `block.step`), drawn on that task's card and block: the folded task's key and
	 * its slot, where a rename of the step stands when the step has no card of its own, and its own title, plain (the
	 * card's small line starts with it). Null for any other task.
	 */
	readonly drawnOn: { readonly key: TaskKey; readonly slot: Slot | null; readonly title: string } | null;

	/** The open subtasks right under this one, in file order, each with its own. */
	readonly subtasks: readonly TaskItem[];
	/** Every subtask right under this one, done and given up ones too, in file order, each with all its own. */
	readonly allSubtasks: readonly TaskItem[];
	/** Null without subtasks. */
	readonly progress: SubtaskProgress | null;
	/** Its open subtasks are folded away: a list draws its card without them. Only a task with an open subtask is. */
	readonly collapsed: boolean;
	/** The text of the task a subtask belongs to; null for a task. */
	readonly parentText: string | null;
	/** The key of the task a subtask belongs to, its line as read; null for a task. */
	readonly parentKey: TaskKey | null;
	/** Its nested lines without a checkbox as Markdown, its first level unindented; null without any. */
	readonly description: string | null;
}

/**
 * How a card of a list draws a task, every list and a day's list alike, and what its taps open. A folded task with an
 * open subtask (at any depth) is a card of two lines: `over` (the task's own title, small, in the caption colour) and its
 * next step's title. A tap anywhere opens the task's own menu, whose status tiles write the step (`TaskMenuModel.statusTasks`):
 * Done closes the step and the next one takes its place. The card keeps the task's own marks
 * (its counter, project, date, repeat, description and labels), its pick and its drag. Any other card is one
 * line, the task's own title, a tap opening its own menu.
 */
export interface TaskCard {
	/**
	 * The title drawn, with its links (`textParts`): the step's for a two-line card, else the task's own `text`, that task's
	 * labels' prefixes before it (`prefixedTitle`). Never to edit: a rename starts from the task's own `text`.
	 */
	readonly text: string;
	/** `text` with each link's word in its place. */
	readonly title: string;
	/**
	 * The small line over the title: the task the step lies in, plain — the folded task's title, or «Task › Parent» for a
	 * step deeper down (Max, issue #89); null for a card of one line. The folded task's labels' prefixes stand before the step.
	 */
	readonly over: string | null;
	/** The step the menu's status tiles write; null: the task's own. */
	readonly step: TaskItem | null;
	/** The card's dot of a task in progress: the status of the task drawn, a folded card's shown step's (Max, issue #71). */
	readonly inProgress: boolean;
	/** The card's description mark: the task drawn has a description, a folded card's shown step (Max, issue #71). */
	readonly hasDescription: boolean;
	/**
	 * The card's colours: its own task's (`TaskItem.colors`); a folded card's are its task's labels and its shown step's
	 * together, in the settings' order (Max, issue #71).
	 */
	readonly colors: readonly PriorityColor[];
}

/**
 * How a block of the timeline draws a task: a folded task's next step (there is no room for the task's own line), which
 * the status tiles of the task's menu write, the task's open subtasks in the stack above it as for any task; else the task's own title.
 */
export interface TaskBlock {
	/** As `TaskCard.text`: the drawn task's labels' prefixes before its text. */
	readonly text: string;
	readonly title: string;
	/** The step the menu's status tiles write; null: the task's own. */
	readonly step: TaskItem | null;
}

/** Where a new subtask stands among the rows of the full screen: the row it takes, and its depth. */
export interface FullPlace {
	readonly index: number;
	readonly level: number;
}

/** A subtask of the full screen's tree: at its depth (0 right under the task), and where a new last subtask of its own goes. */
export interface FullRow {
	readonly item: TaskItem;
	readonly level: number;
	readonly newSubtask: FullPlace;
}

/** A task as the full screen shows it: every subtask at every depth, done and given-up ones too, none folded away. */
export interface FullTree {
	readonly task: TaskItem;
	/** The subtasks for the list: each holds all its own in `subtasks` and is not collapsed, so the list draws them all. */
	readonly subtasks: readonly TaskItem[];
	/** The same subtasks in the order the list draws them. */
	readonly rows: readonly FullRow[];
	/** Where a new last subtask of the task itself goes: after every row, at the first depth. */
	readonly newSubtask: FullPlace;
	/**
	 * The line under the title: the task's first project, a subtask's its parent's; null for none, and no line. A tap opens
	 * the Projects screen on it (`selectProjectNode(projectNodeOf(name))`).
	 */
	readonly project: ProjectRef | null;
}

/** A piece of a found task's text; `match` marks a piece the search found. */
export interface FoundPart {
	readonly text: string;
	readonly match: boolean;
}

/**
 * A task the search found: its title in pieces (empty when the title has none), and a line of the description's words
 * from a little before the first found piece (null when it has none).
 */
export interface SearchHit {
	readonly item: TaskItem;
	readonly title: readonly FoundPart[];
	/** The task's project's name in pieces, when the search found the query there; null otherwise. */
	readonly project: readonly FoundPart[] | null;
	/** Where the task stands among the projects: its first project's path in the tree («Дружба», «iPhone»); null for none. */
	readonly projectPath: readonly string[] | null;
	readonly description: readonly FoundPart[] | null;
}

/** The tasks the search found in one list, the best first; the groups stand Inbox, Backlog, Soon, Now, Done, none for a list with nothing found. */
export interface SearchGroup {
	readonly list: SectionKey;
	readonly hits: readonly SearchHit[];
}

/** Whose sections a column shows: Inbox's, Backlog's, Soon's, Now's for today, Soon's for a later day with that day as `date`. */
export interface ColumnSections {
	readonly list: GroupedList;
	/** The later day the column shows; null for one of no day or for today. */
	readonly date: LocalDate | null;
}

/**
 * A column's list as it draws, the one read the Obsidian screen, the iPhone app and the agents' program take it from:
 * whose sections it shows (`columnSections`; null for one that shows none) and its groups in `listView`'s order, the
 * list's empty sections in it.
 */
export interface ColumnList extends ListView {
	readonly sections: ColumnSections | null;
}

/** The lists a column's list is read from: a screen's (`screen(date, filter)`), filtered as it was read. */
export type ColumnSource = Pick<ScreenView, "day" | "soon" | "soonFar" | "soonNear" | "inbox" | "backlog" | "sections">;

/** Where Max sees a task: Inbox, Backlog, Soon (no date), today, a later or past day with its date, or Done. */
export type { TaskPlace } from "./taskPlaces";
import type { TaskPlace } from "./taskPlaces";

/** A task's line in the file as it stands, untidied: its section, its line from 0, and the line. */
export interface StoredLine {
	readonly section: SectionKey;
	readonly line: number;
	readonly raw: string;
}

/** An open task and where Max sees it. */
export interface PlacedTask {
	readonly item: TaskItem;
	readonly place: TaskPlace;
}

/** A project's node by its name as the core matches names: null for a name the tree lacks, then the closest names, best first. */
export interface ProjectNodeMatch {
	readonly node: ProjectsNodeId | null;
	readonly candidates: readonly string[];
}

export interface DayView {
	readonly date: LocalDate;
	/** Left column, in file order: see spec §5. */
	readonly list: readonly TaskItem[];
	/** Tasks slotted on this date, by their time, ties in file order: the timeline. */
	readonly slotted: readonly TaskItem[];
}

/** The task a call names is no longer at its place in the file, as read: the frontend says so and reads the tasks anew. */
export class StaleTaskError extends Error {
	readonly code = "staleTask";
	constructor() {
		super("stale task");
		this.name = "StaleTaskError";
	}
}

/** No tasks file at `path`: the frontend says so, or offers to create it. */
export class TasksFileMissingError extends Error {
	readonly code = "tasksFileMissing";
	constructor(readonly path: string) {
		super(`tasks file missing: ${path}`);
		this.name = "TasksFileMissingError";
	}
}

/** One change `applyAll` makes to a task: each kind does what the single call of that name does. */
export type TaskChange =
	| { readonly kind: "status"; readonly status: TaskStatus }
	| { readonly kind: "labels"; readonly labels: readonly string[] }
	| { readonly kind: "dueDate"; readonly date: LocalDate | null }
	| { readonly kind: "postpone"; readonly date: LocalDate }
	| { readonly kind: "remove" }
	| { readonly kind: "stop" }
	| { readonly kind: "moveBefore"; readonly before: TaskKey | null; readonly date: LocalDate }
	| { readonly kind: "moveToList"; readonly date: LocalDate }
	| { readonly kind: "moveToSoon"; readonly date: LocalDate }
	| { readonly kind: "moveToEnd"; readonly section: EndList }
	| { readonly kind: "moveToGroup"; readonly list: GroupedList; readonly group: GroupName; readonly before: TaskKey | null; readonly date?: LocalDate }
	/** The task's projects become this one alone (its name), null for none; a subtask keeps its parent's. */
	| { readonly kind: "project"; readonly project: string | null }
	/**
	 * The task moved among its own list's tasks into `group` right before `before` (else that section's end), nothing on
	 * its line changed: a drop that leaves a task in its own stage.
	 */
	| { readonly kind: "reorder"; readonly group: GroupName; readonly before: TaskKey | null }
	/** The project `from` gives way to `to` in `from`'s place in the line's order (null `to`: `from` taken off; null `from`: `to` added last), the others kept, as a drop on the tree's row; a subtask's names its top task. */
	| { readonly kind: "swapProject"; readonly from: string | null; readonly to: string | null }
	| { readonly kind: "createGroup"; readonly list: GroupedList; readonly name: string; readonly date?: LocalDate }
	| { readonly kind: "nest"; readonly parent: TaskKey; readonly before: TaskKey | null }
	/** The task sent to a place as it is, its marks kept (Pick a date's list tiles); a subtask stays. */
	| { readonly kind: "place"; readonly placement: Placement }
	/** The rule the task repeats by, set as `setRepeat` sets it; null takes it off. */
	| { readonly kind: "repeat"; readonly rule: RepeatRule | null };

export interface TaskStep {
	readonly key: TaskKey;
	readonly change: TaskChange;
}

/**
 * The lists a card is dragged from or dropped on: the day list beside the calendar, Soon, and Inbox over Backlog; with
 * Soon split (`FunnelModel.split`), Soon's far and near parts in place of Soon.
 */
export type DropColumn = "day" | "soon" | "soonFar" | "soonNear" | "inbox" | "backlog";

/** Soon's two parts, This month (far) and This week (near): lists only while Soon is split (`FunnelModel.split`). */
export type SoonPart = "soonFar" | "soonNear";
/** A value for each list that holds sections: Soon's parts' only while Soon is split, so a whole Soon's answer is as it was. */
export type PerList<T> = Readonly<Record<Exclude<GroupedList, SoonPart>, T>> & Readonly<Partial<Record<SoonPart, T>>>;
/** A value for each funnel column: Soon's parts' only while Soon is split. */
export type PerColumn<T> = Readonly<Record<Exclude<DropColumn, SoonPart>, T>> & Readonly<Partial<Record<SoonPart, T>>>;
/** A value for each list of the file: Soon's parts' only while Soon is split. */
export type PerSection<T> = Readonly<Record<Exclude<SectionKey, SoonPart>, T>> & Readonly<Partial<Record<SoonPart, T>>>;
/** Where a task that exists is dragged from. */
export type DropFrom = DropColumn | "timeline";
/** Where a drag begins: a task's place, or "new" for the plus that carries a task not yet written. */
export type DropOrigin = DropFrom | "new";

/** Where a task is let go, as the gesture found it. */
export type DropTo =
	/** On the timeline at `start`, minutes from the start of the shown day, snapped to its grid: `TaskService.dropSpan` is where it lands. */
	| { readonly kind: "time"; readonly start: number }
	| { readonly kind: "clearSlot" }
	/** A gap of a list that shows no sections: right before `before`, or at the end (null). */
	| { readonly kind: "list"; readonly column: DropColumn; readonly before: TaskKey | null }
	/**
	 * A gap of a list that shows sections: right before `before`, or at the end of `group`; `date`, the later day of the
	 * column.
	 */
	| { readonly kind: "group"; readonly list: GroupedList; readonly date: LocalDate | null; readonly group: GroupName; readonly before: TaskKey | null }
	| { readonly kind: "nest"; readonly parent: TaskKey; readonly before: TaskKey | null }
	/**
	 * A column's title (`ScreenView.titleDrops`): into `list` (of the later day `date`), each task to the end of the part
	 * without a section, its projects kept.
	 */
	| { readonly kind: "title"; readonly list: GroupedList; readonly date: LocalDate | null }
	/**
	 * A gap of a list column as the gesture found it: what it means there (`ListPlace`), or null for the column's end where
	 * it places nothing in a gap (`placesInGap`). The service reads it as one of the three above by whose sections the
	 * column shows on the drop's day (`columnSections`): a frontend never picks between them.
	 */
	| { readonly kind: "place"; readonly column: DropColumn; readonly place: ListPlace | null };

/** The column a task's card is dragged from (`DroppedTask.from`), by where its task stands; none for a closed one. */
export { originOf } from "./projectsLift";

/** A task let go, and where it was dragged from. */
export interface DroppedTask {
	readonly key: TaskKey;
	readonly from: DropFrom;
}

/** A task a write made: its key as the file stands right after the write, and its id (`TaskItem.id`). */
export interface CreatedTask {
	readonly key: TaskKey;
	readonly id: string;
}

/** A column of the screen a task can stand in after a drop. */
export type LandingColumn = "day" | "soon" | "soonFar" | "soonNear" | "inbox" | "backlog" | "done";

/** A slotted task of the day's timeline after a drop: its id and its minutes from the start of the day as shown. */
export interface LandingSpan {
	readonly id: string;
	readonly span: DaySpan;
}

/**
 * Where a dropped task stands once the drop is written, on the screen of the day it was dropped on (`TaskService.landing`).
 * `id` is the task's (`TaskItem.id`), `item` the task as the screen will read it (null for `away`).
 * - `timeline`: a block of the day's timeline, at `span` (minutes from the start of the day, as `shownSpan` gives them);
 *   `ridesNow`: its own start has passed today, so it rides the now line. `slotted`: every block of the day after the
 *   drop in the screen's order, for the frontend's stack (`stackTasks`) to say where the card sits among them.
 * - `list`: a card of `column`, in section `group`, `index` among the cards of that section there.
 * - `subtask`: under the task `parent` (its id), `index` among its open subtasks.
 * - `away`: not on this screen (another day, out of this project's view).
 */
export type DropLanding =
	| { readonly kind: "timeline"; readonly id: string; readonly item: TaskItem; readonly span: DaySpan; readonly ridesNow: boolean; readonly slotted: readonly LandingSpan[] }
	| { readonly kind: "list"; readonly id: string; readonly item: TaskItem; readonly column: LandingColumn; readonly group: GroupName; readonly index: number }
	| { readonly kind: "subtask"; readonly id: string; readonly item: TaskItem; readonly parent: string; readonly index: number }
	| { readonly kind: "away"; readonly id: string; readonly item: null };

/**
 * A drop before it is written (`TaskService.dropPreview`): where each task lands, the whole screen the drop leaves (its
 * tasks with the ids the next read gives them), and the file's text that screen is read from.
 */
export interface DropPreview {
	readonly landings: readonly DropLanding[];
	readonly screen: ScreenView;
	readonly tasks: string;
}

/** Whether a target takes the tasks carried from these places, and whether a list shows where in it a task goes or puts it at its end. */
export { placesInGap } from "./drops";

/**
 * The file as one read saw it, answering at once while a finger moves (`TaskService.reader`): every answer is the one the
 * service gives over that read, under the reader's filter, and none reads the file again. Without a tasks file, the
 * screen that says so and no task.
 */
/** A task above another with its description (`ScreenReader.notesAbove`). */
export interface TaskNotesAbove {
	readonly id: string;
	readonly title: string;
	readonly description: string;
}

export interface ScreenReader {
	/** `TaskService.screen(date, filter)`. */
	screen(date: LocalDate): ScreenView;
	/** `TaskService.columnView` over `screen(date)`. */
	columnView(column: DropColumn, date: LocalDate): ColumnList;
	/** The task, or a subtask at any depth, whose `TaskItem.id` is `id`, as the screen draws it; null for none. */
	item(id: string): TaskItem | null;
	/** `TaskService.dropPreview(tasks, to, day, filter)`. */
	dropPreview(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate): DropPreview;
	/** The screen of `day` once the section `group` of `list` is moved to `place` (`TaskService.moveGroup`), writing nothing. */
	groupPreview(list: GroupedList, group: GroupName, place: GroupPlace, day: LocalDate): ScreenView;
	/** `TaskService.takes(origins, to)`. */
	takes(origins: readonly DropOrigin[], to: DropTo): boolean;
	/** `TaskService.menu` of the task `id`, opened `from` a place of the screen of `day`; null for no such task. */
	menu(id: string, from: MenuFrom, day: LocalDate): TaskMenuModel<TaskMenuActionId> | null;
	/**
	 * The tasks above the task `id` that have a description, its parent first, each by id, title as the screen shows it and
	 * description: drawn under its own notes, each signed with its title, in its menu's copy and on its full screen (Max,
	 * issue #100). None for no such task or one of no parent.
	 */
	notesAbove(id: string): readonly TaskNotesAbove[];
	/**
	 * Where the task `id` stands, as one word to compare: open or closed, its list, and the day and Decide later of the
	 * whole task it belongs to. A full screen opened on it closes once the word changes: the task was done, given up, put
	 * off or moved (F248, issue #197). Nothing else changes it: a name, a label, a note, a project, In progress, a new day
	 * a task of today is carried over to. Null for no such task.
	 */
	placeOf(id: string): string | null;
	/** `TaskService.stretch` of the task `id`; null for no such task or one off the timeline. */
	stretch(id: string, day: LocalDate, edge: ResizeEdge, minute: number): StretchSpan | null;
	/** `TaskService.resizedSlot` of the task `id`; null for no such task, one off the timeline, or a time that stays. */
	resizedSlot(id: string, day: LocalDate, edge: ResizeEdge, minute: number, minDurationMin: number): Slot | null;
	/** A reader over the same read under another project filter, at once: no read of the file; itself for its own filter. */
	within(filter: ProjectsNodeId | null): ScreenReader;
	/**
	 * The view a screen in this reader's filter draws, on a `wide` screen or not: the main screen's (`funnelView`'s choice,
	 * but under this filter, never the device's chosen node), or, for the block of the note at `notePath`, that block's
	 * (`projectNoteView`'s). The device's mode and Subprojects as kept now.
	 */
	view(wide: boolean, notePath: string | null): ViewChoice;
}

/** A quick move of a task menu: Today, Tomorrow, or Pick a date, which asks for the day. */
export type QuickMoveId = "today" | "tomorrow" | "pick";

export interface QuickMove {
	readonly id: QuickMoveId;
	/** The day it puts the tasks off to; null for Pick a date. */
	readonly date: LocalDate | null;
}

/** A label's tile: on when every task has it. */
export interface MenuLabel {
	readonly label: LabelLevel;
	readonly on: boolean;
}

/** A section a menu's Section page offers; `checked` on the one every task stands in. */
export interface MenuSectionOption {
	/** Null: the tasks outside any section, named `SectionChoice.ungrouped`. */
	readonly name: GroupName;
	readonly checked: boolean;
}

/** Where in their list's sections the tasks can go. */
export interface MenuSections {
	readonly choice: SectionChoice;
	/** The page's rows: the list's sections in `choice.names`' order, then the tasks outside any. */
	readonly options: readonly MenuSectionOption[];
	/** The page ends in New section, which asks for a name: one task's menu only. */
	readonly create: boolean;
}

/**
 * Where a task's menu was opened: a card of a list column (`DropColumn`), of the timeline, of Done, a subtask in the stack
 * under a timeline card's menu, the task the whole screen shows (`full`), or a subtask's card on it (`fullSubtask`).
 */
export type MenuFrom = DropColumn | "timeline" | "done" | "stack" | "full" | "fullSubtask";
/** Whether Select tasks picks a card drawn at a `MenuFrom`: a list column's alone. */
export { canPick } from "./menus";
/** The `MenuFrom` of a task's card in its list column: Now's in the day's list, Done's in Done. */
export { listCardMenuFrom } from "./menus";
/** Select tasks' picks (`Picks`) and what a tap, ⌘-click, Shift-click, a press beside the cards and a lift do to them; any card may be lifted. */
export { liftedPicks, NO_PICKS, type PickKeys, type Picks, type PickTap, pressedBeside, setPicking, tapPick } from "./picks";

/** A picked task of the bulk menu and the column its card stands in. */
export interface PickedTask {
	readonly item: TaskItem;
	readonly from: MenuFrom;
}

/** The screen a menu opens over: today, the day it shows, and the sections its menus offer (`ScreenView.offer`). */
export interface MenuScreen {
	readonly today: LocalDate;
	readonly day: LocalDate;
	readonly offer: SectionOffer;
	/**
	 * The projects the Project page offers: the screen's `projectTree`, so a menu reads no tasks file. Left out: the tree
	 * of the file the service read last (the door: of `tasks`, when it is handed in).
	 */
	readonly projects?: readonly ProjectRef[];
}

/** A status tile: Done, In progress or Stop progress (todo again, when every task is in progress), Won't do, Stop. */
export type MenuStatusId = "done" | "inProgress" | "stopProgress" | "wontDo" | "stop";

export interface MenuStatus {
	readonly id: MenuStatusId;
	/** The menu asks first, in place of the group, and writes once it is confirmed. */
	readonly confirm: boolean;
}

/** A row of the Reminder page: a kind, in the order the menu offers them; `checked` on the task's own. */
export interface MenuReminder {
	readonly kind: ReminderKind;
	readonly checked: boolean;
}

/** A row of a hand-off's page: `open` opens `MenuHandoff.link`, `copy` puts `MenuHandoff.prompt` on the clipboard. */
export interface MenuHandoffRow {
	readonly id: "open" | "copy";
	readonly label: string;
	readonly icon: string;
}

/**
 * A hand-off of the menu's tasks to Claude Code (`CLAUDE_HANDOFFS`; Discuss in Claude, issue #86): a row of the
 * assistant's group, last before Delete, whose page is `rows`. It runs no model: Open in Claude opens `link` (a new Claude Code session in the vault, `prompt` in its composer), Copy prompt
 * copies `prompt` and shows `copied`; either closes the menu.
 */
export interface MenuHandoff {
	/** The hand-off's id in `CLAUDE_HANDOFFS`: its page's. */
	readonly id: string;
	/** «Discuss in Claude»: the row and its page's back row. */
	readonly label: string;
	readonly icon: string;
	/** The prompt for the menu's tasks (the hand-off's command, then each task), at most `PROMPT_LIMIT` characters. */
	readonly prompt: string;
	/** `claude://code/new?folder=…&q=…`; null where the vault has no folder, and then `rows` has only Copy prompt. */
	readonly link: string | null;
	/** Open in Claude (with a `link`), then Copy prompt. */
	readonly rows: readonly MenuHandoffRow[];
	/** The notice after Copy prompt: «Prompt copied». */
	readonly copied: string;
}

/** A row of the edit group. Project is in every menu, one task's and the bulk menu's, right after Section or where it would stand. */
export type MenuEditId = "rename" | "reminder" | "description" | "repeat" | "section" | "project" | "subtask" | "firstStep";
/** A task menu's groups: the statuses, the labels, the moves, the edit rows, Open full screen and Open in Obsidian, Delete. */
export type MenuGroupId = "statuses" | "labels" | "moves" | "edits" | "opens" | "remove";

/**
 * A project the Project page offers, the whole tree in its order: `depth` its indent, `checked` while every task has it.
 * A pick writes `toggleProject(keys, project.name)`: on for all, or off for all when all had it.
 */
export interface MenuProjectOption {
	readonly project: ProjectRef;
	readonly checked: boolean;
	readonly depth: number;
	/** It can't be picked: a folder a pick would give to a task (shown so its subprojects are found under it). Checked, it may be taken off. */
	readonly disabled: boolean;
}

/** The Repeat row of one task's menu: its value on the right, or the weekdays lit among the week's letters. */
export type { RepeatRow } from "./repeatWords";
import type { RepeatRow } from "./repeatWords";
/** The words for a rule (`repeatSentence`, `onTheDay`) and the repeat page's own (`REPEAT_WORDS`). */
export { onTheDay, REPEAT_WORDS, repeatSentence } from "./repeatWords";

/**
 * The Project page, several checks: every project of the tree in its order (a pick toggles it, `toggleProject`), No
 * project (takes every project off, `setProject(keys, null)`), and «New project…».
 */
export interface MenuProject {
	/** The first project the tasks share, a subtask's its parent's; null when they share none. */
	readonly current: ProjectRef | null;
	/** The tree's projects in its order, done ones too, each with its indent and its check. */
	readonly options: readonly MenuProjectOption[];
	/** No project: checked when no task has one. */
	readonly none: boolean;
	/** The No project option's label: «No project». */
	readonly noneLabel: string;
	/** What the row shows beside «Project»: the one project they share, «Дружба +1» for more, «No project» for none, nothing when they differ. */
	readonly value: string;
	/** The row can't be pressed: only subtasks, whose projects are their parent's. */
	readonly disabled: boolean;
	/** «New project…»: it asks the name, then `TaskService.newProject(name, keys)` makes it at the tree's top and checks it. */
	readonly newLabel: string;
}

/**
 * The menu of one task, or of several picked at once, as `TaskService.menu` and `bulkMenu` read it: what its groups offer,
 * what is on, what can't be pressed, and what asks first. A status tile writes `pickStatus`, a label `toggleLabel`, a move `postpone` (`postponeAll`), Remove due date `removeDue`, Delete `remove` (`removeAll`). A tap
 * on a label keeps the menu open, drawn again for the tasks as they then stand, and the bulk menu its picked tasks; any
 * other pick closes it and lets the picked tasks go.
 */
/**
 * The task actions (`core/application/taskActions.ts`): one table, one row per action, one cell per surface (`Surface`),
 * each a place or the reason it is absent. A frontend keeps only the look and the handler of each action, as an exhaustive
 * `Record` over the ids its surface offers (`TaskMenuActionId`, `BulkActionId`, `FieldActionId`).
 */
export type { ActionOn, ActionWrites, BulkActionId, FieldActionId, FieldGroup, FullScreenActionId, FullScreenGroup, OfferedAction, Surface, TaskActionId, TaskMenuActionId, TaskMenuGroup } from "./taskActions";
import type { ActionWrites, BulkActionId, OfferedAction, TaskActionId, TaskMenuActionId, TaskMenuGroup } from "./taskActions";
import type { PlaceChoice } from "./placeChoices";

/** An action of a menu as it is offered now: a status tile with the status it writes (`pickStatus`), Today or Tomorrow with its day (`postpone`). */
export interface MenuAction<Id extends TaskActionId = TaskActionId> extends OfferedAction<Id> {
	readonly status: MenuStatusId | null;
	readonly date: LocalDate | null;
	/** The tasks it writes: `shown`, the menu's `statusTasks` (a folded card's shown step); `whole`, the menu's own tasks. */
	readonly writes: ActionWrites;
}

/**
 * A group of the menu, top to bottom (Max, 2026-11-20): the statuses; the labels; `copy`, where the task's
 * copy stands (one task's menu only, no actions); `when`, a strip of tiles (Tomorrow or Today, Pick a date, Repeat,
 * Reminder); `edit`, a strip of smaller tiles (Rename, Description, Project, Section, Subtask); `rows` (First step, Open
 * full screen, Open in Obsidian); `remove` (Delete).
 */
export interface MenuActionGroup<Id extends TaskActionId = TaskActionId> {
	readonly group: TaskMenuGroup;
	readonly actions: readonly MenuAction<Id>[];
}

/** Open full screen and Open in Obsidian, the rows that leave the menu for the task elsewhere. */
export type MenuOpenId = Extract<TaskActionId, "openFull" | "openInObsidian">;

/** What the bulk menu's or one task's Repeat page starts from: the rule the tasks share, a step's its whole task's (none when they differ), and the day a new one is drawn from. */
export interface MenuRepeatOf {
	readonly repeat: RepeatRule | null;
	readonly repeatDay: LocalDate;
}

/** The Decide later page: a tile that lets the core pick the day (`TaskService.decideLater` with null), over the calendar of the days it may be put off to. */
export interface MenuDecideLater {
	/** The tile's title. */
	readonly automatic: string;
	/** The first day that may be picked: tomorrow; those before it are greyed. */
	readonly firstDay: LocalDate;
}

/** What a task's menu or the bulk menu offers, every row of it; `Id`, the actions its surface may offer. */
export interface TaskMenuModel<Id extends TaskActionId = TaskActionId> {
	/** The task actions, group by group, as the table places them: the menu every frontend draws. */
	readonly layout: readonly MenuActionGroup<Id>[];
	/** The order the older menu draws its groups in, top to bottom; a group with nothing to offer is skipped. */
	readonly groups: readonly MenuGroupId[];
	/** The older menu's opens group: Open full screen (not for the task the full screen shows), then Open in Obsidian; none in the bulk menu. */
	readonly opens: readonly MenuOpenId[];
	/** Pick a date's page: the lists above the calendar, the field's place panel's own (`ENTRY_PLACES`); a tap sends the tasks there (`TaskService.sendTo`). None for subtasks. */
	readonly places: readonly PlaceChoice[];
	/** What the Repeat page starts from; its rule is written by `setRepeat` for one task, `setRepeatAll` for the picked ones. */
	readonly repeatOf: MenuRepeatOf;
	/** The Decide later page; null where the menu does not offer it. */
	readonly decideLater: MenuDecideLater | null;
	/** Done, the progress tile, Won't do, in this order; Stop last on one task that may be stopped. A task done or given up has them all too. */
	readonly statuses: readonly MenuStatus[];
	/**
	 * The tasks every action of `writes: "shown"` writes and its question names (a status tile `pickStatus` with their
	 * keys, Rename, Notes, Delete, the opens), one per task of the menu: a folded card's shown step (`card.step` in a list,
	 * `block.step` on the timeline), else the task itself. An action of `writes: "whole"` is for the menu's own tasks, a
	 * folded one with all its subtasks (Max, issue #71).
	 */
	readonly statusTasks: readonly TaskItem[];
	/**
	 * The task whose description stands by one task's menu, a tap on it opening that task on the whole screen: the task
	 * the status tiles write (a folded card's shown step, else the task itself), when it has a description. Null without
	 * one, in the bulk menu, and in the menu of the task the full screen shows (its «⋯»: the notes stand on the screen).
	 */
	readonly peek: TaskItem | null;
	/**
	 * The tasks above the one the status tiles write (`statusTasks[0]`), from the top task down to its parent, each by id
	 * and plain title: drawn as a path over one task's menu, a tap on one opening that task (Max, issue #89: to its parent
	 * without unfolding). None for a task of no parent and in the bulk menu.
	 */
	readonly parents: readonly { readonly id: string; readonly title: string }[];
	/** Those of `parents` that have a description, the nearest first: drawn under the shown task's own notes (`ScreenReader.notesAbove`). */
	readonly parentNotes: readonly TaskNotesAbove[];
	/** In the settings' order. */
	readonly labels: { readonly tiles: readonly MenuLabel[] };
	/** Today, Tomorrow, Pick a date: a move is offered when one of the tasks doesn't stand on its day already; none for tasks put off nowhere. */
	readonly moves: readonly QuickMove[];
	/** Pick a date offers Remove due date: one of the tasks has a due date that can be taken off. */
	readonly removeDue: boolean;
	/** The due date they all have, which Pick a date shows picked; null when they differ or have none. */
	readonly dueDate: LocalDate | null;
	/** Only where the cards stand in columns that show their list's sections, and the tasks can go among one list's sections. */
	readonly sections: MenuSections | null;
	/**
	 * The Project row, in every menu, one task's and the bulk menu's alike: drawn in the edit group right after Section
	 * (where Section would stand when it is not offered), its page these options.
	 */
	readonly project: MenuProject;
	/**
	 * One task's: Rename; Reminder (a task on a time); Add description (one without any); Repeat (one that may repeat, never a step);
	 * Section (with `sections`); Project, always; Add subtask, except for a subtask of a timeline card's stack; First step
	 * (`firstStep`, right after Add subtask) on an open task (`can.firstStep`) opened from a list column or the timeline,
	 * a folded card's for the whole task, never the step it shows (none from a stack, Done or the full screen). The bulk
	 * menu's: Repeat (while one of the tasks may repeat), Section (with `sections`), then Project. Read from `layout`. The result rows (`result.rows`) stand right after Project.
	 */
	readonly edits: readonly MenuEditId[];
	/**
	 * Subtask types on the card's step line, in First step's field (`firstStepScreen`), and writes `stepSubtask`: one
	 * task's menu of a folded card in a list (its `statusTasks` the shown step; Max, issue #71). Else Subtask types under
	 * the task; on the timeline in the menu's stack, which shows the task's open subtasks folded or not.
	 */
	readonly subtaskOnStep: boolean;
	/** The Reminder page's rows, Off last; none without the Reminder row. */
	readonly reminders: readonly MenuReminder[];
	/** The Repeat row's value, the rule of `repeatOf` worded: empty with none. */
	readonly repeat: RepeatRow;
	/** Delete, offered on every task (null: not offered); it asks first in one task's menu, the bulk menu's Delete N tasks writes at once. */
	readonly remove: { readonly confirm: boolean } | null;
	/** The hand-offs to Claude (Discuss in Claude), drawn after the assistant's rows: while one of the menu's tasks is open, on the phone with Copy prompt only (issue #103); none where not offered (the phone's door). */
	readonly handoffs: readonly MenuHandoff[];
}

/** The tasks the screen shows for a day: its column and timeline, the other lists, their sections and what the menus offer. */
export interface ScreenView {
	readonly day: DayView;
	/** Soon's tasks without a date; empty while Soon is split. */
	readonly soon: readonly TaskItem[];
	/** Soon split: its far part's tasks without a date (This month); left out while Soon is whole. */
	readonly soonFar?: readonly TaskItem[];
	/** Soon split: its near part's tasks without a date (This week); left out while Soon is whole. */
	readonly soonNear?: readonly TaskItem[];
	readonly inbox: readonly TaskItem[];
	readonly backlog: readonly TaskItem[];
	readonly done: readonly TaskItem[];
	readonly sections: PerList<readonly ListSection[]>;
	readonly offer: SectionOffer;
	/** No tasks file: every list is empty, and the frontend offers to create the file. */
	readonly missing: boolean;
	/** The day's events, their sources and the switch's dot are shown: not while the tasks file is missing. */
	readonly calendars: boolean;
	/** The tree's projects in its order, the tasks' own in it: what a menu opened over this screen offers (`MenuScreen.projects`). */
	readonly projectTree: readonly ProjectRef[];
	/** What a drop on each column's title means, handed back to `TaskService.drop` as it is; the title lights up under a drag as a section header does. */
	readonly titleDrops: Readonly<Record<DropColumn, DropTo>>;
}


/**
 * A node of the Projects screen's tree: `all`, `none` (No project), `done`, or a project, `project:` and its name
 * (`projectNodeOf`). What a row, a tap and a drop name.
 */
export type ProjectsNodeId = string;
/** The node of a project, by its name: what `selectProjectNode` takes from a search hit's path or a card's folder mark. */
export { projectNodeOf } from "./projectsScreen";

/** A project's state, computed from its tasks and its subprojects', never set by hand. */
export type ProjectStatus = "active" | "waiting" | "done";

/**
 * What a device keeps of the projects' panel and the funnel's view, never synced: the node chosen (the funnel's filter),
 * the folded branches, the panel open, and the view modes, each view's own.
 */
export interface ProjectsScreenState {
	/** The node chosen in the tree, which filters the funnel (`funnelView().filter`); none: no filter (the old Projects screen shows All). */
	readonly selected?: ProjectsNodeId;
	/** The projects' panel is open (`setProjectsPanel`). */
	readonly panelOpen?: boolean;
	/** The screen's view mode (`setViewMode`), one for every filter and none: a pick or a clear never changes it. */
	readonly view?: ViewMode;
	/** The view mode last picked in a project note's block (`setNoteViewMode`). */
	readonly noteView?: ViewMode;
	/** A chosen project shows its subprojects' tasks too (`toggleSubprojects`); left out: on. The screen, a note's block and by project alike. */
	readonly subprojects?: boolean;
	/** The carry to a project under way (`startCarry`): what the core keeps between the finger's reports. */
	readonly carry?: CarryState;
	/** A new project's name is typed in the panel (`endCarry("naming")` until `endProjectName`): the panel stays out. */
	readonly naming?: boolean;
	/** The funnel's place the screen last stood at (`setFunnelPlace`). */
	readonly place?: FunnelPlaceOf;
	/** The project nodes whose branches are folded. */
	readonly folded?: readonly ProjectsNodeId[];
	/** Done's branch, the done projects, is shown: folded until tapped open. */
	readonly doneOpen?: boolean;
	/** The topic filter (`setTopicFilter`): on top of the node chosen, until the cross. */
	readonly topic?: TopicFilterState;
}

/**
 * The topic filter as the device keeps it, plain data: Max's words, and the tasks found for them. The screen shows only the
 * trees holding a found task, each whole; with a node chosen, only those of its tasks. The service follows the tasks by
 * their ids while it runs; a service made anew finds them again by their lines, and drops the ones no line names.
 */
export interface TopicFilterState {
	/** The topic as Max typed it: the header's title. */
	readonly text: string;
	/** Counts the topics set on this device: the filter's context (`ProjectFilter.node`) changes with each. */
	readonly run: number;
	readonly found: readonly TopicTask[];
}

/** A task of the topic: its id (`TaskItem.id`) while the service runs, and its line as the file last had it. */
export interface TopicTask {
	readonly id: string;
	readonly line: string;
}

/**
 * A row of the tree, top to bottom: All; the projects active or waiting, each before its subprojects (a folded branch's
 * left out); No project; Done, then, open, the done projects with theirs. A row at depth 0 is a tile, a deeper one a line
 * of text indented by its depth.
 */
export interface ProjectsRow {
	readonly node: ProjectsNodeId;
	readonly kind: "all" | "project" | "none" | "done";
	/** «All», the project's name, «No project», «Done». */
	readonly title: string;
	readonly depth: number;
	/** Drawn as a tile (depth 0), else as a line of text. */
	readonly tile: boolean;
	/** The project waits: its open tasks only in Inbox and Backlog, or none yet. */
	readonly waiting: boolean;
	/** Its name is drawn grey, no open task under it: a waiting project, a done one, No project with no open task without a project, and Done. */
	readonly muted: boolean;
	readonly status: ProjectStatus | null;
	/** Filled light: the chosen node. */
	readonly selected: boolean;
	/** It has a branch (a tap on the chosen row folds or unfolds it). */
	readonly hasBranch: boolean;
	/** Its branch is folded: a tile shows a layer peeking out, a line an ellipsis. */
	readonly folded: boolean;
	readonly project: ProjectRef | null;
	/** A dragged card may be let go on it: a project that is no folder, and No project. */
	readonly acceptsTask: boolean;
	/** A long press lifts it to reorder or nest: an active or waiting project. */
	readonly canLift: boolean;
	/** A held card over it unfolds its branch after a pause: a folded branch. */
	readonly unfoldsOnHover: boolean;
	/**
	 * A held card over it chooses it after the same pause (`TaskService.carryAt`), so its tasks show and the card
	 * can be let go among them: a row that takes a task (`acceptsTask`) whose list takes drops (`ProjectsView.reorders`),
	 * not the chosen one. A live project and No project; never All, Done or a done project.
	 */
	readonly opensOnHover: boolean;
}

/** What the right side of a card on the Projects screen shows in By project: the stage's symbol, or the task's date. */
export type ProjectsStage =
	| { readonly kind: "today" | "soon" | "soonFar" | "soonNear" | "inbox" | "backlog" | "done" }
	| { readonly kind: "date"; readonly date: LocalDate; readonly label: DueLabel };

/** A card of the Projects screen's tasks: the task, and what its card shows besides the task's own card. */
export interface ProjectsCard {
	/** Who the drawn card is: unique on the screen (a task of two parts is two cards), what a view keys it by. */
	readonly id: string;
	readonly item: TaskItem;
	/** The stage's mark on the right. */
	readonly stage: ProjectsStage | null;
	/** The project it is shown under: what a drop of it on the tree replaces; null for none. */
	readonly from: string | null;
	/** What `dropOnProject` takes for this very card: its task and the project it is shown under. */
	readonly drop: ProjectsDrop;
	/** What its menu is opened from (`menu(item, from, screen)`): its list's column. */
	readonly menuFrom: MenuFrom;
	/** It may be dropped on the tree: an open task (a closed one, under Done, can't be moved). */
	readonly canDrop: boolean;
}

/** A card let go on the tree: its task, and the project it was shown under (`ProjectsCard.drop`). */
export interface ProjectsDrop {
	readonly key: TaskKey;
	readonly from: string | null;
	/**
	 * The task as its card was lifted, filled by the core on every card and row (`ProjectsCard.drop`, `ProjectsListRow.drop`):
	 * a frontend passes it back as given. It judges a drop in a list that shows no card of the task (lifted on another node,
	 * then a held card opened this one); without it such a drop is stale.
	 */
	readonly lifted?: ProjectsLifted;
}

/** A carried task as its card was lifted: who it is (`TaskItem.id`), its list (`TaskItem.list`), the funnel's column it is dragged from (null: a closed task's, from none). */
export interface ProjectsLifted {
	readonly id: string;
	readonly list: SectionKey;
	readonly origin: DropFrom | null;
}

/** A new task the plus writes where it is let go on the tasks: the place (`createInPlace`'s) and its project (its sixth argument). */
export interface ProjectsNewTask {
	readonly place: NewTaskPlace;
	readonly project: string | null;
}

/**
 * A row of a part of the Projects screen's tasks, as a list column draws its rows (`ListGroup.rows`): each task, then its
 * open subtasks a level deeper unless they are folded away (a folded task's card shows its next step). Branch lines as
 * the lists draw them (`branchOf` over the rows' levels).
 */
export interface ProjectsListRow {
	/** Unique on the screen: a task of two parts is two rows, and so are its subtasks. */
	readonly id: string;
	readonly item: TaskItem;
	/** 0 for a task, one more for each task above a subtask. */
	readonly level: number;
	/** The part's card for a task (level 0); null for a subtask. */
	readonly card: ProjectsCard | null;
	/** What `dropInProjects` takes for this row: its task, and the project its card is shown under (a subtask: its task's card's). */
	readonly drop: ProjectsDrop;
}

/** A part of the chosen node's tasks: By project a subproject's (the node's own first, untitled), By stage a stage's. */
export interface ProjectsSection {
	readonly key: string;
	/**
	 * What the list's drop machinery knows the part by (`ListCard.group`, `PlacedHead.group`, `ListPlace.group`): null for
	 * the untitled part (the node's own, No project's), else `key`.
	 */
	readonly group: GroupName;
	/** It draws a header (`title`): every part but the untitled one. */
	readonly header: boolean;
	/**
	 * Its header's `PlacedHead.opens`, passed through as it is: a header opens its part unless the untitled part stands above
	 * it. So under the own part's last card the gap is the own part's, and above the first header of an empty own part a
	 * card goes into the own part; with no untitled part (By stage, All), the list's top is the first part's.
	 */
	readonly opens: boolean;
	/**
	 * A card may be dropped in it (`projectsTakes` is false everywhere else): every part but a folder's own, which shows
	 * only the tasks given the folder by hand.
	 */
	readonly takes: boolean;
	/** No card in it: shown so a card can be dropped there (a stage By stage, a subproject By project). */
	readonly empty: boolean;
	/** The No tasks plate under it: an empty part with a header, or the only part. The node's own part, empty, draws nothing. */
	readonly plate: boolean;
	/** The rows the list draws, cards and their open subtasks: what a list column's rows are (`ProjectsListRow`). */
	readonly rows: readonly ProjectsListRow[];
	/** The header: the subproject's name or the stage's (Today, Soon, Inbox, Backlog, Done); null for the node's own tasks. */
	readonly title: string | null;
	/** By project: the subproject's path below the chosen node; empty for the node's own and in By stage. */
	readonly path: readonly string[];
	/** By project: how deep the subproject is below the chosen node (1 for its own subprojects); 0 otherwise. */
	readonly depth: number;
	readonly cards: readonly ProjectsCard[];
	/** What the plus let go in this part writes; null where it writes nothing (Done, a folder's own part, a folder's stages). */
	readonly newTask: ProjectsNewTask | null;
}

/** The project menu, a tap on the chosen project's name over its tasks: Rename, Note, Folder and Delete project. */
export interface ProjectMenu {
	readonly project: ProjectRef;
	/** «Rename», which asks the name and writes `renameProject`. */
	readonly renameLabel: string;
	/** «Note». Without a note: `attachLabel` (the plugin's search of notes, then `setProjectNote`); with one, its name, a tap opening it. */
	readonly noteLabel: string;
	/** The attached note: its link, and its name the row shows; null without one. */
	readonly note: { readonly link: string; readonly name: string } | null;
	/** «Attach note…»: offered where the host can search its vault's notes (the plugin). */
	readonly attachLabel: string;
	/** «Detach»: takes the link off, `setProjectNote(name, null)`; the file stays. */
	readonly detachLabel: string;
	/** «Folder», a switch: a tap writes `setProjectFolder(name, !on)`. */
	readonly folder: ProjectFolderSwitch;
	/** «Delete project», destructive, asked first with these words; a confirm writes `deleteProject(name)`. */
	readonly delete: ProjectDelete;
}

/** Folder in the project menu: on for a folder; off it may be turned on only while the project has no task of its own. */
export interface ProjectFolderSwitch {
	/** «Folder». */
	readonly label: string;
	readonly on: boolean;
	/** It can't be turned on: the project has tasks of its own (open or done; its subprojects' don't count). Never while on. */
	readonly disabled: boolean;
	/** Why it is disabled, shown with the row: «Has tasks of its own»; null while it isn't. */
	readonly reason: string | null;
}

/** Delete project in the project menu: its row, and the question asked before it writes, which says the tasks stay. */
export interface ProjectDelete {
	/** «Delete project». */
	readonly label: string;
	/** «Delete “Name”?» */
	readonly title: string;
	/** «Its tasks stay; they just lose this project.» */
	readonly message: string;
	readonly confirm: string;
	readonly cancel: string;
	/** Drawn as a destructive action. */
	readonly destructive: true;
}

/** The Projects screen: the tree on the left, the chosen node's tasks on the right. */
export interface ProjectsView {
	readonly rows: readonly ProjectsRow[];
	readonly selected: ProjectsNodeId;
	/** The header over the tasks: the chosen node's name. */
	readonly title: string;
	/** The chosen project's menu (its title tapped); null for All, No project and Done. */
	readonly menu: ProjectMenu | null;
	/** The chosen node's tasks, in parts; an empty part is left out (an empty folder's own part always). */
	readonly sections: readonly ProjectsSection[];
	/** What the plus let go on the tasks outside any part writes; null for Done, a done project and a folder. */
	readonly newTask: ProjectsNewTask | null;
	/** The words over an empty list of tasks: «No tasks». */
	readonly emptyLabel: string;
	/** No tasks file: the tree holds only All, No project and Done. */
	readonly missing: boolean;
	/**
	 * The task list is a list cards are dropped in (`dropInProjects`), as a list column is: every node but Done and a done
	 * project, whose closed tasks stay.
	 */
	readonly reorders: boolean;
}

/**
 * Where a card dropped in the Projects list stands once the drop is written, on the Projects screen it leaves
 * (`TaskService.projectsDropPreview`): `card`, a card (`ProjectsCard.id`) of part `section`, `index` among that part's
 * cards (the part it was dropped in when the task shows in two); `subtask`, under the task `parent` (its id), `index` among
 * its open subtasks; `away`, not on the screen.
 */
export type ProjectsDropLanding =
	| { readonly kind: "card"; readonly id: string; readonly item: TaskItem; readonly card: string; readonly section: string; readonly index: number }
	| { readonly kind: "subtask"; readonly id: string; readonly item: TaskItem; readonly parent: string; readonly index: number }
	| { readonly kind: "away"; readonly id: string; readonly item: null };

/** A drop in the Projects list before it is written: where each card lands, the Projects screen it leaves (ids as the next read gives them), and the file's text. */
export interface ProjectsDropPreview {
	readonly landings: readonly ProjectsDropLanding[];
	readonly view: ProjectsView;
	readonly tasks: string;
}

/**
 * How the funnel's tasks are laid out: `twoColumns` the ribbon the wheel walks (Inbox, Soon, Today, the calendar);
 * `allColumns` Inbox over Backlog, Soon, the day's list and the timeline side by side (a wide screen only); `rows` Inbox,
 * Backlog, Soon and the day's list stacked (`ViewChoice.rows`), the timeline beside them; `byProject` the chosen node's
 * tasks in its subprojects' parts (`projectsScreen(node)`).
 */
/** The view a found task is shown in: the screen's filter (null: none), its width, a note's block or the main screen. */
export interface FoundAsk {
	readonly node: ProjectsNodeId | null;
	readonly wide: boolean;
	readonly note: boolean;
}

/** Where a found task is shown (`TaskService.foundAt`). */
export type FoundPlace = { readonly kind: "full" } | { readonly kind: "screen"; readonly screen: TaskScreen; readonly clearsFilter: boolean };

export type ViewMode = "twoColumns" | "allColumns" | "rows" | "byProject";

/** A row of the view button's menu: the mode, its words, its icon (a Lucide name), and the check on the current one. */
export interface ViewModeOption {
	readonly mode: ViewMode;
	readonly label: string;
	readonly icon: string;
	readonly checked: boolean;
}

/** The view a screen draws and the button that changes it. */
export interface ViewChoice {
	/** What is drawn: the mode chosen; under Done and a done project by project (their done list) whatever is chosen. */
	readonly mode: ViewMode;
	/** The mode the button shows and checks (`setViewMode`'s), every mode under every filter: a filter never changes it. */
	readonly chosen: ViewMode;
	/** The button's menu, in order; a pick writes `setViewMode` (in a note, `setNoteViewMode`). */
	readonly modes: readonly ViewModeOption[];
	/** The button's icon: the chosen mode's. */
	readonly icon: string;
	/** The wheel shows (two columns), the button beside it; without it the button stands alone in the wheel's place. */
	readonly wheel: boolean;
	/**
	 * The screen is the ribbon the wheel walks (two columns, never a note's block): a swipe turns it, a field moved to a
	 * list turns it to that list's place (`funnelPlaceShowing`), and Done stands left of Inbox. Elsewhere none of these:
	 * the screen does not swipe or turn, and a done find opens on its own page.
	 */
	readonly ribbon: boolean;
	/** The read the mode draws from: `screen(date, filter)`, or by project `projectsScreen(filter.node)` beside it. */
	readonly source: "screen" | "projectsScreen";
	/** The rows mode's lists, top to bottom (`ROW_LISTS`); none in another mode. */
	readonly rows: readonly DropColumn[];
	/** The words in an empty list, with a filter or without: «No tasks». */
	readonly emptyLabel: string;
	/**
	 * Each funnel list's No tasks plate, drawn while the list draws no card: its words (`emptyLabel`) under a filter and in
	 * rows, null (no plate) in two and all columns without a filter.
	 */
	readonly plates: PerColumn<string | null>;
	/** How the mode stands: its columns, whether it swipes, its divider and its rows' stack (`viewLayout`). */
	readonly layout: ViewLayout;
	/**
	 * The filter and the mode this view is read in (`viewContext`): a read whose context differs from the one drawn is
	 * another context, drawn still in place; the same context changed animates what moved.
	 */
	readonly context: string;
	/**
	 * The menu's Subprojects row, its own group under the modes, the check in the accent when on: shown while the chosen
	 * node is a project with subprojects as the panel draws its branch (a live project's not done; never a folder), null otherwise. A tap writes `toggleSubprojects`.
	 */
	readonly subprojects: SubprojectsOption | null;
}

/** The view menu's Subprojects row: its words and its check (on: the chosen project's whole branch shows; off: its own tasks alone). */
export interface SubprojectsOption {
	readonly label: string;
	readonly checked: boolean;
}

/** The node the funnel is filtered by, and what is drawn over its tasks. */
export interface ProjectFilter {
	/**
	 * What `screen`, `drop`, `dropPreview`, `landing`, `createInPlace`, `projectsScreen` and the quick entry (`EntryLook.filter`)
	 * take as their filter: the node chosen, or with a topic on the topic's context over it, which those calls read as both.
	 */
	readonly node: ProjectsNodeId;
	/** The node's name, big over the tasks: the project's, «All», «No project», «Done»; with a topic on, the topic. */
	readonly title: string;
	/** The project's menu, the title tapped (`ProjectsView.menu`); null for All, No project, Done and a topic. */
	readonly menu: ProjectMenu | null;
	/** The cross beside the title clears what the title names (`clearFilter`): the main screen's; never a note's. */
	readonly clearable: boolean;
	/** The project a task typed under the filter is given (the quick entry starts with it); null for All, No project, Done, a folder and a done project. */
	readonly project: string | null;
	/** The words in an empty list: «No tasks». */
	readonly emptyLabel: string;
}

/** The projects' tree as a panel beside or over the funnel. */
export interface ProjectsPanel {
	/** The tree's rows (`ProjectsRow`), the filter's row `selected`; none selected without a filter. A tap writes `pickProjectNode`. */
	readonly rows: readonly ProjectsRow[];
	/** Drawn, for any reason (`reason`); the projects button shows lit while it is. */
	readonly open: boolean;
	/** Why it shows: the button (`setProjectsPanel`), a carry held at the edge (`carryAt`), a new project's name typed in it; null: closed. */
	readonly reason: PanelReason | null;
	/** A wide screen docks it beside the lists until the button closes it; a narrow one lays it over them and a pick closes it. */
	readonly docked: boolean;
	/** A tap on the dim around it closes it (`setProjectsPanel(false)`): it lies over the lists and the button opened it; a carry's or a name's panel goes with them. */
	readonly dimCloses: boolean;
	/** No tasks file: All, No project and Done alone. */
	readonly missing: boolean;
}

/**
 * What the plus does: a tap types in place (`inPlace`: the quick entry at the by project list's plus part) or opens a new
 * task (`newTask`: the frontend's own New Task, its sheet or field); held, it is let go in the funnel's lists (`funnel`),
 * the node's by project list alone (`projects`) or no list (null), and in the tree (`tree`, a new project) while the
 * panel shows.
 */
export interface PlusChoice {
	readonly tap: "inPlace" | "newTask";
	readonly list: "funnel" | "projects" | null;
	readonly tree: boolean;
}

/** Why the projects' panel shows. */
export type PanelReason = "button" | "carry" | "naming";

/** What a carry to a project carries (`startCarry`): funnel cards by their keys, a by project list's cards by their drops, or the plus. */
export interface CarryStart {
	readonly keys: readonly TaskKey[];
	/** The by project list's cards as read (`ProjectsCard.drop`): let go on a row they go by `dropOnProject`. */
	readonly cards?: readonly ProjectsDrop[];
	/** The plus: the edge brings the panel out, a row only unfolds, and it is let go at a gap (`endCarry("naming")`). */
	readonly plus?: boolean;
}

/** Where the carrying finger is, as the frontend's hit test found it: at the narrow screen's left edge, over a panel row's node. */
export interface CarryPoint {
	readonly edge: boolean;
	readonly node: ProjectsNodeId | null;
}

/** How long, ms, until the finger, staying where it is, should be told again (`carryAt`); null: nothing waits. */
export interface CarryWait {
	readonly wait: number | null;
}

/** How a carry ends: let go nowhere or cancelled (the lift's filter put back), dropped somewhere, the plus let go in the tree (its name asked). */
export type CarryEnd = "nowhere" | "dropped" | "naming";

/** The carry the core keeps on the device between the finger's reports. */
export interface CarryState extends CarryStart {
	/** The filter at the lift: what the cards were shown by, and what a let go nowhere puts back. */
	readonly under: ProjectsNodeId | null;
	readonly wide: boolean;
	/** Since when, by the host's clock, the finger waits at the edge. */
	readonly edgeSince?: number;
	/** The row the finger waits over, since when, and whether its pause has acted. */
	readonly over?: { readonly node: ProjectsNodeId; readonly since: number; readonly done: boolean };
	/** The carry brought the panel out. */
	readonly revealed?: boolean;
}

/** The funnel's view as this device shows it (`TaskService.funnelView`), or a project note's block (`projectNoteView`). */
export interface FunnelView {
	/** The filter; null for none. The note's block: its project. */
	readonly filter: ProjectFilter | null;
	readonly view: ViewChoice;
	/** The tree's panel; null in a note's block, which shows no tree. */
	readonly panel: ProjectsPanel | null;
	readonly plus: PlusChoice;
	/** The top row (the projects button, the filter's name, the view's titles) stands over the lists: only with a filter or in a mode without column titles (all but two columns), on every screen; else the projects button stands in the column titles' row. Never in a note's block. */
	readonly topRow: boolean;
	/** A search opened over it shows each find's project path: a filter is chosen. */
	readonly searchPaths: boolean;
	/** The funnel's place the screen stands at (`setFunnelPlace`; Today when none was kept). */
	readonly place: FunnelPlaceOf;
}

/** Where a project lifted in the tree, or the plus, lands at a gap: the place the call takes, and the depth the gap is drawn at. */
export interface ProjectsLanding {
	readonly place: TreePlace;
	readonly depth: number;
	/** The lifted project would stand elsewhere than it stands (always for the plus): a let-go there moves it. */
	readonly moves: boolean;
}
/**
 * The tree's gaps: `projectsLevels(rows, gap, lifted)` the depths a gap may take (`gap` before row `gap`, `rows.length`
 * after the last), `projectsGap(rows, gap, depth, lifted)` the place a drop there at that depth means (the depth kept
 * within those), null where nothing lands.
 */
export { projectsGap, projectsLevels } from "./projectsScreen";
/**
 * Where a project lifted in the tree, or the plus, lands: `projectsDrop(rows, gap, shift, lifted?)`, `shift` the finger's
 * sideways way since the lift, px (pt), a step per `PROJECTS_INDENT`, from the lifted project's own depth (the plus: the
 * row above's), kept within the gap's depths.
 */
export { projectsDrop } from "./projectsScreen";
/**
 * Whether the Projects list takes these cards at a place (`projectsTakes(view, cards, place)`, each card its row's
 * `drop`, `place` from `placeOfDrop`): false where a card would change stage into a column that refuses it, as the
 * funnel's columns refuse it (`acceptsDrop`: Inbox and Backlog no dated or timed task, Soon no timed one). A frontend
 * shows no drop line there and lets go of nothing, as over a list that does not take the card.
 */
export { projectsTakes } from "./projectsDrop";
/** Where the plus let go in the Projects list stands (`projectsPlusPlace(view, place)`): snapped to where its card lands; null where it may not. */
export { projectsPlusPlace } from "./projectsDrop";
/** How long a held card waits over a row before it unfolds or opens (`carryAt`), ms; the indent of a tree's step, px (pt). */
export { PROJECTS_HOVER_MS, PROJECTS_INDENT } from "./projectsScreen";

/**
 * Everything the UI does with tasks. Every mutating call reads the file afresh, applies one operation, writes once,
 * then runs the normalization rules. Rejects with StaleTaskError when `key.raw` no longer matches.
 */
/** A call that takes the last task out of a section takes the section away; a section left empty any other way stays. */
/** The marks a task being typed is written with, and what may still be chosen for it: the bar shows exactly these. */
export interface DraftMarks {
	/** In the settings' order. */
	readonly labels: readonly LabelLevel[];
	/** The colour the field and the flag take: the first label's; none without labels. */
	readonly tint: PriorityColor | null;
	/** The colours a card of the task is drawn in (`TaskItem.colors`): `tint` first, then its other labels'. */
	readonly colors: readonly PriorityColor[];
	/** Every label, as the flag's panel offers them: on when the task is written with it. */
	readonly tiles: { readonly labels: readonly MarkTile<LabelLevel>[] };
}

/** A label offered for a task being typed. */
export interface MarkTile<T> {
	readonly mark: T;
	readonly on: boolean;
}

export interface TaskService {
	/** The labels that tag tasks, in the settings' order: usable names, the first of two alike. */
	labelLevels(): readonly LabelLevel[];
	/** Nothing to write: no text. */
	isBlank(text: string): boolean;

	/**
	 * Everything the screen shows of the tasks for `date`, the file normalized first; without a tasks file, the empty screen
	 * that says so (`missing`). `filter` (`ProjectFilter.node`; null or left out: none): every list, the day's list and its
	 * timeline, Done too, show only the tasks the node lets through, a subtask with its task: a project its branch's, All
	 * those with a project, No project those without, Done those of the done projects. A project the tree lacks filters
	 * nothing. Under a project the cards show no folder mark. Sections, the offer and the tree stay the whole file's.
	 */
	screen(date: LocalDate, filter?: ProjectsNodeId | null): Promise<ScreenView>;
	/** The day's list and timeline as `screen(date, filter).day` reads them. */
	dayView(date: LocalDate, filter?: ProjectsNodeId | null): Promise<DayView>;
	/** The Soon column: Soon tasks without a due date and without a slot, in file order; Soon split, This month's then This week's. */
	soonWithoutDateView(): Promise<readonly TaskItem[]>;
	/** Every Inbox task, in file order: none has a due date or a slot (spec §4.4, rule 3). */
	inboxView(): Promise<readonly TaskItem[]>;
	/** Every Backlog task, in file order: none has a due date or a slot, as in Inbox. */
	backlogView(): Promise<readonly TaskItem[]>;
	/** Every Done task, in file order. */
	doneView(): Promise<readonly TaskItem[]>;
	/**
	 * The tasks the screen draws whose title or description holds the query as Obsidian's quick switcher finds it: the
	 * query's words in their order, each a part of a word; in a title, failing that, its letters in their order. Case and
	 * accents aside («ё» is «е»), a description read by its words, not its Markdown. Inbox, Backlog, Soon, Now, Done, and in
	 * each the best match first: one in the title before one only in the description, then by score, ties in file order.
	 * A query of spaces finds nothing. Each list's finds in a group of its own.
	 * Each hit carries its project's path (`SearchHit.projectPath`).
	 */
	search(query: string): Promise<readonly SearchGroup[]>;
	/**
	 * Where a task shows: Done, Inbox or Backlog in its list; another on the day it stands on, Soon without one. A subtask
	 * shows under its task, so where that task does. Where that is on its screens is the frontend's.
	 */
	screenOf(item: TaskItem): Promise<TaskScreen>;
	/** A found task shown: a subtask's tasks show their subtasks (`unfoldAbove`), so its card stands in the list; then `screenOf` it. */
	reveal(item: TaskItem): Promise<TaskScreen>;
	/** The task `key` names among `items` and their subtasks, at every depth; null when none is. */
	findIn(items: readonly TaskItem[], key: TaskKey): TaskItem | null;

	/**
	 * Each grouped list's groups in file order, empty sections included (empty sections spec §5). A column draws the
	 * groups its tasks are in and the empty sections of its list, in this order; No section is never empty here.
	 */
	listSections(): Promise<PerList<readonly ListSection[]>>;
	/** The sections a task's menu offers in each list, the screen showing `date` (see `SectionOffer`); `sectionChoice` picks a task's. */
	sectionOffer(date: LocalDate): Promise<SectionOffer>;

	/** Today: end of Now, due today. Another day D: end of Soon with due date D. Whitespace-only text creates nothing. */
	createInList(date: LocalDate, text: string): Promise<void>;
	/** End of Soon, no fields. */
	createInSoon(text: string): Promise<void>;
	/** A slot on `date` at `start`, without a duration; Now when `date` is today, else Soon. */
	createAtTime(date: LocalDate, start: number, text: string): Promise<void>;

	/**
	 * Quick entry. `list`: in section `group` of the list right before `before` (null: at the end of the section), with the
	 * due-date rules of `moveToGroup`: Now gets today, Inbox none, Soon `date` (the column's day) or none. `subtask`: among
	 * `parent`'s subtasks before `before` or last; it has no due date of its own. `slot`: as `createAtTime`. Whitespace-only text
	 * creates nothing. `repeat` is set as `setRepeat` sets it, in the same write, on a task or a subtask: a slot takes none.
	 * One write per call. Gives the new task's key as the file stands after the write, wherever its rules put it (a schedule
	 * takes an Inbox task to Soon); null when nothing was created.
	 */
	/**
	 * `project`, the task's own project (its name, null for none; the quick entry's choice, the Projects screen's
	 * `ProjectsSection.newTask`): written whatever the place's `project` says. A subtask takes none: its projects are its
	 * parent's. A folder is never written: the task is made without it.
	 */
	/**
	 * `filter`, the screen's (`ProjectFilter.node`): a task typed at the end of a section of a list (`before` null) goes right
	 * after the last task of that section the filter shows, not after the tasks it hides (none shown: the section's end).
	 */
	createInPlace(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels?: readonly string[], project?: string | readonly string[] | null, filter?: ProjectsNodeId | null, description?: string | null): Promise<TaskKey | null>;
	/**
	 * `createInPlace`, answering the new task's id with its key: the key names it as the file stands right after this write,
	 * the id for as long as the service runs, whatever writes come before the screen draws it. Null when nothing was created.
	 */
	createWithId(text: string, place: NewTaskPlace, repeat?: RepeatRule | null, labels?: readonly string[], project?: string | readonly string[] | null, filter?: ProjectsNodeId | null, description?: string | null): Promise<CreatedTask | null>;
	/** The marks `createInPlace`, `create` or `edit` writes for a task typed with the labels `labels` chosen. */
	draftMarks(labels: readonly string[]): DraftMarks;

	/**
	 * The task sheet. `inbox`, `backlog`: end of that section, no due date and no slot, even with `slot`. `soon`: end of Soon, no due date. `now`: end of Now, due today. `date` D: due date D, end of Now
	 * when D is today or earlier, else end of Soon. With `slot`: the slot is kept too (long tap on the timeline).
	 */
	create(draft: TaskDraft, slot?: Slot): Promise<void>;
	/**
	 * The task sheet's Add subtask: the last subtask of `parent`. The parent's own placement gives it no due date of its
	 * own; `now` gives it today's, `date` that date, `inbox` and `soon` none. It stays under the parent whatever the placement.
	 */
	createSubtask(parent: TaskKey, draft: TaskDraft): Promise<void>;
	/**
	 * First step (the menu's `firstStep` row, and later an AI that names the step): `text`, typed as the quick entry types
	 * a task (one line, trimmed), becomes the task's first subtask, before every one it has, and
	 * the task folds (`📁`), so its card shows that step. A task or a subtask at any depth, folded or not. A blank text
	 * writes nothing. One write, one undo step; a stale key rejects with `StaleTaskError`.
	 */
	firstStep(key: TaskKey, text: string): Promise<void>;
	/**
	 * Subtask on a folded card (the menu's `subtaskOnStep`; Max, issue #71): `text`, typed as First step's, becomes the
	 * last subtask of the step the folded task `key` shows, so the card stays folded and shows it. Typed in First step's
	 * field (`firstStepScreen`). A blank text, or a task that shows no step, writes nothing. One write, one undo step.
	 */
	stepSubtask(key: TaskKey, text: string): Promise<void>;
	/**
	 * The screen as drawn while First step's field is open on the task `key` (Max, 11-15: the task folds at the tap, not at
	 * Enter): the same `view` with that task, in the day's list, the timeline, Soon, Inbox or Backlog, at any depth,
	 * folded (`collapsed`, so its subtasks leave the lists and its card shows the fold's edge even with no subtask yet),
	 * its `card` its `firstStepCard` and its `block` the field's (empty, no step). Reads no file: the UI passes the view
	 * it draws and the key, and draws `view` again once the field closes. `view` itself when the task is not on it.
	 */
	firstStepScreen(view: ScreenView, key: TaskKey, under?: boolean): ScreenView;
	/** The Projects screen's list the same way: the task's row (and card) folded, the rows of its subtasks left out; `view` itself when it is not on it. */
	firstStepProjects(view: ProjectsView, key: TaskKey, under?: boolean): ProjectsView;
	/**
	 * The task sheet on an existing task: new text and placement in one write. A placement equal to the
	 * task's current one leaves its position in the file and its slot alone; a different one moves it as `create` would place it.
	 * Another placement takes the slot away. A subtask stays where it is: a different placement only sets its due date, as for
	 * `createSubtask`. A blank text writes nothing. The task as it now stands, its key fresh;
	 * null when nothing was written.
	 */
	edit(key: TaskKey, draft: TaskDraft): Promise<TaskItem | null>;
	/**
	 * What a rename's field typed over a task whose line changed elsewhere (`edit` or `rename` rejected its key as stale):
	 * only what the field changed since `was`, the task as it opened (null: `key`'s line alone), is written over the task as
	 * it now is. A title changed on both sides, or typed for a task that is gone, becomes a new task, the other one kept.
	 */
	keepTyped(key: TaskKey, draft: Omit<TaskDraft, "placement"> & Partial<Pick<TaskDraft, "placement">>, was: TaskItem | null): Promise<void>;
	/** The placement the sheet shows for a task: by its slot's day, without a slot by its due date: `now` for today, `date` for another day; else its section (a subtask's is its task's). */
	placementOf(item: TaskItem): Placement;
	/** What the day column stands for on `date`: today is Now with its sections, a later day Soon with that day, a past day Now with that day and no sections. */
	dayColumn(date: LocalDate): DayColumn;
	/** Whose sections `column` shows on `date` (sections spec §5.1): Inbox, Backlog and Soon their own; the day column `dayColumn`'s list, none for a past day. */
	columnSections(column: DropColumn, date: LocalDate): ColumnSections | null;
	/** The placement of a task for `date`: `now` for today, else `date`. */
	placementOfDay(date: LocalDate): Placement;
	/** Where a task typed into `column` on `date` goes: the day column's day (`placementOfDay`), else the column's own list. */
	placementOfColumn(column: DropColumn, date: LocalDate): Placement;
	/**
	 * The list `column` of `screen` draws, in its sections (`ColumnList`): the column's tasks as the screen read them (its
	 * filter's), grouped as `listView` groups them with the sections the column shows on the screen's day. Every frontend
	 * draws a list column from this, never by chaining `columnSections` and `listView` itself.
	 */
	columnView(screen: ColumnSource, column: DropColumn): ColumnList;
	/**
	 * Where Max sees the task (a subtask: its task): Done when closed; Inbox and Backlog; Soon without a day; else the day
	 * it stands on (`TaskItem.day`, a slot's by the day's start), today's as `today`. By project's stage mark says the same.
	 */
	placeOf(item: TaskItem): Promise<TaskPlace>;
	/** A block of `day`'s timeline rides the now line (`shownSpan` puts it there): an open task of today whose start has passed. */
	ridesNow(item: TaskItem, day: LocalDate): boolean;
	/** The project node of `name`, matched as every project call matches names; none for a name the tree lacks, with the closest names. */
	projectNodeNamed(name: string): Promise<ProjectNodeMatch>;
	/**
	 * Every open task once (a task of two projects too), the file tidied first, under `filter` as `screen` filters: Inbox,
	 * Backlog, Soon, today (Now's, then Soon's, each in file order), then the later days by date, each with where Max sees it.
	 */
	openTasks(filter?: ProjectsNodeId | null): Promise<readonly PlacedTask[]>;
	/**
	 * A live project's history By project: its own closed tasks, then each subproject's (with Subprojects on), as the
	 * Projects screen draws a done project's. None for a done project (`projectsScreen(node)` shows them) or a name the tree lacks.
	 */
	projectHistory(node: ProjectsNodeId): Promise<readonly ProjectsSection[]>;
	/** The name a list goes by wherever the screens name a place, Done too: its section's name in the settings. A day is named by its date. */
	listName(list: SectionKey): string;
	/**
	 * The funnel under the settings, Soon whole or split (`soonSplit`): the ribbon's strip and stops, the wheel's icons and
	 * every list's name, ready to draw. It changes only with the settings (`ShownChange.drawn`).
	 */
	funnel(): FunnelModel;
	/** The part of Soon split a task lies in (a subtask: its task's), dated or not; null outside Soon's parts. */
	soonPart(item: TaskItem): SoonPart | null;
	/** A placement as the quick entry's place button names it: the list's name (`listName`), a day as `5 Nov`. */
	placementTitle(placement: Placement): string;
	/** The day a placement puts a task on: today for `now`, its day for `date`, none for a list. */
	dayOfPlacement(placement: Placement): LocalDate | null;

	/** The status as given; a task opened out of Done goes to the end of Inbox, and from there by its date. */
	setStatus(key: TaskKey, status: TaskStatus): Promise<void>;
	/** The circle of a task: an open one, by its status in the file, is ticked done; a done or given-up one is open again. */
	toggleDone(key: TaskKey): Promise<void>;
	setDueDate(key: TaskKey, date: LocalDate | null): Promise<void>;
	/**
	 * The tasks' projects become `project` alone (null: none). A task keeps its place in the lane; a subtask is left as it
	 * is, its projects its parent's. One write. A folder writes nothing.
	 */
	setProject(keys: readonly TaskKey[], project: string | null): Promise<void>;
	/**
	 * A project of the Project page tapped: put last on every task that lacks it, or taken off them all when every one has
	 * it; a subtask's key names its top task. One write; each task as it then stands, in the order given, its key fresh;
	 * null for one gone (as `toggleLabel`). A folder is only taken off (every task has it); put on, nothing is written.
	 */
	toggleProject(keys: readonly TaskKey[], name: string): Promise<readonly (TaskItem | null)[]>;
	/** The projects of the tree read last, in its order, the tasks' own in it: what the quick entry's Project button offers. */
	projects(): readonly ProjectRef[];
	/**
	 * «New project…» named `name` (`cleanProjectName`): a project at the top of the tree, last, and `keys` get it, in one
	 * write (none: only the project, for the quick entry's field). A name the tree has gives that project to `keys`. The
	 * project, or null for a name of nothing and for a folder's name (no task may be given a folder), which write nothing:
	 * an answer is always a project to pick.
	 */
	newProject(name: string, keys: readonly TaskKey[]): Promise<ProjectRef | null>;

	/**
	 * The Projects screen as this device shows it (`ProjectsView`): the tree with the chosen node (All for none), and its
	 * tasks by project. Without a tasks file, the screen with nothing but All, No project and Done. With `node`: that node's
	 * tasks by project whatever the device chose, the funnel's by project mode (`ViewMode`) and a note's block.
	 */
	projectsScreen(node?: ProjectsNodeId): Promise<ProjectsView>;
	/**
	 * The funnel's view as this device shows it: the filter (the node chosen in the tree, null for none), the view mode with
	 * the modes its button offers on a `wide` screen or a narrow one, and the projects' panel. Without a tasks file, no
	 * filter and the panel's fixed rows.
	 */
	funnelView(wide: boolean): Promise<FunnelView>;
	/**
	 * The block at the end of a project's note, `path` the note's from the vault's folder: the view fixed to the project the
	 * note is attached to (`ProjectRef.note`), rows unless another mode was picked in a note, no panel and no cross. Null for
	 * a note attached to no project, and without a tasks file.
	 */
	projectNoteView(path: string, wide: boolean): Promise<FunnelView | null>;
	/**
	 * A tap on a row of the panel: a node not chosen is chosen; the chosen one folds or unfolds its branch (Done shows its
	 * done projects); and on a narrow screen (`wide` false) a tap that chose a node closes the
	 * panel. Kept on the device.
	 */
	pickProjectNode(node: ProjectsNodeId, wide: boolean): Promise<void>;
	/**
	 * The view as this device keeps it, before the first read answers (`funnelView`, or `projectNoteView` with `note`): its
	 * kept mode, a node chosen counting as a filter; synchronous, reading no file.
	 */
	firstView(wide: boolean, note: boolean): ViewChoice;
	/**
	 * Whether `filter` hides `item` from the screen (a search's find, a subtask by its task, a timeline or Done task too):
	 * true sends the frontend to `clearProjectFilter` before it shows the find. False without a filter, for a node the tree
	 * lacks, and for a task gone.
	 */
	filterHides(item: TaskItem, filter: ProjectsNodeId | null): Promise<boolean>;
	/**
	 * A found task shown in a screen's view (`at`): as `reveal` unfolds it, then where that view shows it. `full`: no place of
	 * the view shows it (Done outside two columns' ribbon, Decision 177), it opens on the full screen and the filter stays;
	 * else its screen, and whether `at`'s filter hides it (`filterHides`: a main screen takes the filter off first).
	 */
	foundAt(item: TaskItem, at: FoundAsk): Promise<FoundPlace>;
	/**
	 * A card or several, or the plus, lifted for a carry that may reach the projects' panel, on a `wide` screen or not: the
	 * core keeps what it carries and the filter it was lifted under. A carry under way is replaced.
	 */
	startCarry(start: CarryStart, wide: boolean): Promise<void>;
	/** The carrying finger at `at`, `nowMs` by the host's clock: the core brings the panel out, unfolds or opens a row, and says how long until it should be told again. */
	carryAt(at: CarryPoint, nowMs: number): Promise<CarryWait>;
	/** The carry let go on a panel row: every carried task gets the row's project (`dropOnProject`, `dropTasksOnProject` under the lift's filter), and the carry ends. */
	carryOnNode(node: ProjectsNodeId): Promise<void>;
	/** The carry ends otherwise (`CarryEnd`). */
	endCarry(how: CarryEnd): Promise<void>;
	/** A new project's name typed or given up: the panel the naming held out goes. */
	endProjectName(): Promise<void>;
	/** The funnel's place the screen now stands at, kept on the device; anything a host kept before reads as `funnelPlaceOf` says. */
	setFunnelPlace(place: unknown): Promise<void>;
	/**
	 * The place the screen opens at before the first read: the device's (`funnelPlaceOf`). It and the main screen's
	 * `firstView` (and a service made anew) drop a carry or a name left by a screen gone mid-gesture, as let go nowhere.
	 */
	firstPlace(): FunnelPlaceOf;
	/** Every filter of the main screen off: no node chosen, no topic, every task shows (a find the filter hides, `FoundPlace.clearsFilter`). Kept on the device. */
	clearProjectFilter(): Promise<void>;
	/** The cross beside the filter's title: the topic off while one is on (the node chosen stays), else the node. Kept on the device. */
	clearFilter(): Promise<void>;
	/**
	 * The topic filter on: `text` over the header, the tasks `taskIds` names (`TaskItem.id`) and the trees holding them shown,
	 * on top of the node chosen. The set stays through renames, moves and nesting; a task made while it is on joins it. An
	 * empty set, or a blank text, takes the topic off. Kept on the device (`ProjectsScreenState.topic`).
	 */
	setTopicFilter(text: string, taskIds: readonly string[]): Promise<void>;
	/** The projects button: the panel opened or closed. Kept on the device. */
	setProjectsPanel(open: boolean): Promise<void>;
	/** A mode of the view button's menu: kept for the screen as it is, with a filter or without, each its own. Kept on the device. */
	setViewMode(mode: ViewMode): Promise<void>;
	/** A mode of a note's block's view button: kept for every note's block. Kept on the device. */
	setNoteViewMode(mode: ViewMode): Promise<void>;
	/**
	 * The view menu's Subprojects row (`ViewChoice.subprojects`): on, a chosen project shows its whole branch; off, only the
	 * tasks whose own projects include it, in every list, the timeline, rows, by project, a note's block and `filterHides`.
	 * One setting of the device for every view, never synced; it changes no mode and no filter, and none changes it.
	 */
	toggleSubprojects(): Promise<void>;
	/**
	 * Cards of the funnel's lists or its timeline dropped on a row of the panel (`ProjectsRow.acceptsTask`), the screen under
	 * `filter`: as `dropOnProject`, each card shown under the project the filter shows it by (`shownUnder`: under a project
	 * the task's first in its branch; else its first project) giving way to the row's. A subtask's key names its top task.
	 */
	dropTasksOnProject(keys: readonly TaskKey[], to: ProjectsNodeId, filter: ProjectsNodeId | null): Promise<void>;
	/** The node chosen, unfolding the branches above it so its row shows: search's path, the card's folder mark. Kept on the device. */
	selectProjectNode(node: ProjectsNodeId): Promise<void>;
	/**
	 * The plus dropped in the tree: a project named `name` at `place` (`projectsGap`). Answers the project, or null for a
	 * blank name or one the tree has (nothing written). It is chosen, so its tasks' column shows it.
	 */
	createProject(name: string, place: TreePlace): Promise<ProjectRef | null>;
	/** A project lifted in the tree and let go at `place` (`projectsGap`): reordered, nested, or taken out a level. One write. */
	moveProject(name: string, place: TreePlace): Promise<void>;
	/**
	 * The project menu's Rename: the tree's line and every task's `🗂️` of it. A blank name, the same one, or one another
	 * project has writes nothing: false.
	 */
	renameProject(from: string, to: string): Promise<boolean>;
	/**
	 * The project menu's Delete project: its line goes from the tree, its subprojects lifted a level into its place in
	 * order, and its `🗂️` field goes from every task line that has it. No task is removed, closed or moved; one left
	 * without a project shows under No project; an attached note's file is never touched. One write, one step of undo. A
	 * name the tree lacks writes nothing.
	 */
	deleteProject(name: string): Promise<void>;
	/**
	 * The project menu's Folder: the project made a folder (`🗃️` on its tree line) or a project again. Turned on only while
	 * it has no task of its own (`ProjectMenu.folder.disabled`): else nothing is written, false. One write, one step of
	 * undo; false when nothing changed.
	 */
	setProjectFolder(name: string, folder: boolean): Promise<boolean>;
	/** The project menu's Note: the note `link` attached (its `[[link]]` on the tree line), or taken off with null. The note's file is never touched. */
	setProjectNote(name: string, link: string | null): Promise<void>;
	/**
	 * Cards dropped on a row of the tree (`ProjectsRow.acceptsTask`), each `ProjectsCard.drop`: the project each card was
	 * shown under gives way to the row's (No project: taken off); the task's other projects and its place in the funnel
	 * stay. A subtask's key names its top task. One write; a folder's row (`acceptsTask` false) writes nothing.
	 */
	dropOnProject(cards: readonly ProjectsDrop[], to: ProjectsNodeId): Promise<void>;
	/**
	 * Cards dropped in the Projects list (`ProjectsView.reorders`), each its row's `drop`, at `place` as the list's drop
	 * machinery found it (`placeAt`, then `placeOfDrop` over the rows, a part's `group` as the section). One write, one
	 * step of undo. A place under a task nests there, as in the lists. Between cards the card above says where (the card
	 * below at a part's top, or where the card above's stage refuses the cards): a card in that card's stage only moves
	 * among its list's tasks next to it, nothing on its line changed; a card from another stage moves as a drop on that
	 * stage's column writes it (Today is Now, dated today). An empty part: nothing moves. The part's project then takes the place of the one the card was shown under
	 * (`ProjectsDrop.from`) in the line's order, as a drop on the tree's row does. Where a stage's column refuses a card
	 * (`projectsTakes` false) it writes nothing. Gives the tasks' keys as the file now has them. Rejects with
	 * StaleTaskError, writing nothing, for a part the screen no longer has.
	 */
	dropInProjects(cards: readonly ProjectsDrop[], place: ListPlace, node?: ProjectsNodeId): Promise<readonly TaskKey[]>;
	/** `dropInProjects` writing nothing: where each card lands and the Projects screen the drop leaves, equal to the next `projectsScreen(node)` after it. */
	projectsDropPreview(cards: readonly ProjectsDrop[], place: ListPlace, node?: ProjectsNodeId): Promise<ProjectsDropPreview>;
	/** A project's name of nothing, as typed (`cleanProjectName`): the Create button of New project… is off for it. */
	isBlankProjectName(name: string): boolean;
	/** The task's labels become these names, written as tags. The task as it now stands, its key fresh; null once it is gone. */
	setLabels(key: TaskKey, labels: readonly string[]): Promise<TaskItem | null>;
	/** `setLabels` for several tasks in one write; each task as it then stands, in the order given, null for one gone. */
	setLabelsAll(steps: readonly { readonly key: TaskKey; readonly labels: readonly string[] }[]): Promise<readonly (TaskItem | null)[]>;
	/** How the phone reminds of a task on a time: the marker before its slot. */
	setReminder(key: TaskKey, reminder: ReminderKind): Promise<void>;
	/**
	 * A tap on label `name` in a menu of these tasks: taken off them all when every one has it, else
	 * put last on each that lacks it. One write; each task as it then stands, in the order
	 * given, its key fresh; null for one gone.
	 */
	toggleLabel(keys: readonly TaskKey[], name: string): Promise<readonly (TaskItem | null)[]>;
	/** Remove due date in a menu of these tasks: the due date goes from each that can lose it (not today's); the rest stay as they are. One write. */
	removeDue(keys: readonly TaskKey[]): Promise<void>;
	/**
	 * A list tile of Pick a date's page (`TaskMenuModel.places`): each task that may be put off, of the top level, goes
	 * there, its marks kept and its time gone: to the end of Inbox, Backlog or Soon, or Now. One already there stays as it is (Now: one on
	 * today's calendar). One write.
	 */
	sendTo(keys: readonly TaskKey[], placement: Placement): Promise<void>;
	/**
	 * Decide later in a menu of these tasks: each one's whole task (a subtask's top-most parent), once, is put off to `date`,
	 * or (null, Automatically) by the next step of 3, 7 and 14 days, spread, each by its own; its time and reminder go, and on
	 * its day it stands in the day's last section, Decide later, until it is placed anywhere else. One that is closed or
	 * repeats stays as it is, and a day before tomorrow (`firstDecideLaterDay`) puts nothing off. One write.
	 */
	decideLater(keys: readonly TaskKey[], date: LocalDate | null): Promise<void>;
	/** The bulk menu's Repeat page: the rule on each whole task that may repeat, once (null takes it off), as `setRepeat` sets it; the rest stay. One write. */
	setRepeatAll(keys: readonly TaskKey[], rule: RepeatRule | null): Promise<void>;
	/**
	 * The menu of one task, opened `from` a place of `screen` (see `TaskMenuModel`): a card of a column that shows its
	 * list's sections offers them (`sectionChoice`); a timeline card, Done, a stack's subtask and the whole screen none.
	 */
	menu(item: TaskItem, from: MenuFrom, screen: MenuScreen): TaskMenuModel<TaskMenuActionId>;
	/** The bulk menu of the picked tasks: sections only when every card stands in a column that shows its list's. */
	bulkMenu(picked: readonly PickedTask[], screen: MenuScreen): TaskMenuModel<BulkActionId>;
	/** A status tile of a menu of these tasks (`MenuStatusId`): Won't do gives them up, Stop stops them as `stop` does. One write. */
	pickStatus(keys: readonly TaskKey[], id: MenuStatusId): Promise<void>;
	/** A move of a menu of these tasks: each that may be put off is, as `postpone` does; the rest stay as they are. One write. */
	postponeAll(keys: readonly TaskKey[], date: LocalDate): Promise<void>;
	/** Delete in a menu of these tasks: each goes, as `remove` does. One write. */
	removeAll(keys: readonly TaskKey[]): Promise<void>;
	/** The picked tasks that go along when `lifted`, one of them, is carried: all but itself and those under another picked one, which go with it. */
	carried(lifted: TaskKey, picked: readonly TaskKey[]): readonly TaskKey[];
	/** Folds the task's subtasks away on the screen, or shows them again: the marker on its line. A task without an open subtask has nothing to fold. */
	setCollapsed(key: TaskKey, collapsed: boolean): Promise<void>;
	/** A tap on a card's subtask counter: its subtasks fold away, or show again when they were folded. */
	toggleCollapsed(key: TaskKey): Promise<void>;
	/** The tasks a subtask sits under show their subtasks again, so its card stands in the list. */
	unfoldAbove(key: TaskKey): Promise<void>;
	/**
	 * Sets or replaces the rule of the whole task (a subtask's top-most parent); null takes it off. A schedule on an undated task gives it the first suitable
	 * day as its due date, and the rule is anchored at the task's day. Closing a task that repeats writes its next copy in the same write.
	 */
	setRepeat(key: TaskKey, rule: RepeatRule | null): Promise<void>;
	/** Stops a repeating task: the rule goes and the task is done, with no next copy. */
	stop(key: TaskKey): Promise<void>;
	/**
	 * The title as typed: on one line and trimmed, the task's labels kept (as for `edit`). A blank text, or the same title,
	 * writes nothing. The task as it now
	 * stands, its key fresh; null when nothing was written.
	 */
	rename(key: TaskKey, text: string): Promise<TaskItem | null>;
	/** The task as the full screen shows it: its tree, and where a new subtask stands in it. */
	fullTree(item: TaskItem): FullTree;
	/**
	 * The description from Markdown, one block right under the task and before its subtasks; the same text writes
	 * nothing, an empty one or `DESCRIPTION_TEMPLATE` alone takes it away. Blank lines go: they would end the task in the file.
	 */
	setDescription(key: TaskKey, markdown: string): Promise<void>;
	/**
	 * The description edited by kind (`DescriptionEdit`), one write: `own` replaces Max's own lines (the first own block's
	 * place, the other own blocks go), `point` adds `- <text>` after them, `context` a context line last, `trace` the work
	 * trace of `work-on-task-with-agent` (a dialog, a result note, where it stopped). Every other block stays line for line;
	 * the result is written as `setDescription` writes it; an edit that changes nothing writes nothing. A point, a context
	 * line or the trace on a closed task rejects.
	 */
	editDescription(key: TaskKey, edit: DescriptionEdit): Promise<void>;
	/**
	 * New last subtasks of the task, in order, in one write, as Add subtask writes each; a folded task is folded again after
	 * the last, so its card still shows its next step. Blank texts are left out. The task as it then stands, its key
	 * fresh; null when nothing was written.
	 */
	addSubtasks(key: TaskKey, texts: readonly string[]): Promise<TaskItem | null>;
	remove(key: TaskKey): Promise<void>;
	/** The task's line in the file, from 0, once the file is normalized: where Open in Obsidian puts the cursor. */
	lineOf(key: TaskKey): Promise<number>;
	/**
	 * Where the task stands in `text`, the file as it is before today's tidy (on the disk, when no plugin has opened it
	 * today): its section, its line from 0 and the line itself, found by who it is (`TaskItem.id`), wherever the tidy moved
	 * or rewrote it. Null for a task the tidy made (a repeat's next copy) or one `text` lacks.
	 */
	storedLine(item: TaskItem, text: string): StoredLine | null;
	/**
	 * The task `key` names as the file now has it: its line at its place; moved, the one line like it anywhere; else the
	 * task at its place whose text is `text`, its other fields changed there. Null when none of these is found.
	 */
	find(key: TaskKey, text: string): Promise<TaskItem | null>;

	/**
	 * Puts `key` right before the task `before` in the file, in `before`'s section. `before` null: end of the list's section
	 * for `date`. Into Now it comes due today. A subtask leaves its task and becomes a task.
	 */
	moveBefore(key: TaskKey, before: TaskKey | null, date: LocalDate): Promise<void>;
	/** Puts `key`, with its own subtasks, among `parent`'s subtasks right before `before` (one of them), or last. A repeating task loses its rule there, and `onNotice` says so. */
	nest(key: TaskKey, parent: TaskKey, before: TaskKey | null): Promise<void>;

	/**
	 * Drop on the timeline, move or resize there. Moves a Now task to Soon, without today's due date, when `slot.date` is
	 * not today. This and the moves below take a subtask out of its task first: it goes on as a task.
	 */
	setSlot(key: TaskKey, slot: Slot): Promise<void>;
	/**
	 * Where the card of slotted `item` stands on the timeline of `day`, by the clock: on its time, or on today, an open
	 * task whose start has passed rides the now line, its duration kept. The file keeps its time.
	 */
	shownSpan(item: TaskItem, day: LocalDate): DaySpan;
	/**
	 * Where a card let go on the timeline at `start` (minutes from the day's start, snapped) stands, as a drop there writes
	 * it: one from the timeline keeps its duration, one from a list or the plus (`item` null) gets none; within the day,
	 * a card as long as it is, one without a duration starting a step before the end at the latest.
	 */
	dropSpan(item: TaskItem | null, from: DropOrigin, start: number): DaySpan;
	/**
	 * The minute a drag, a drop or a stretch on the timeline stands at, `minute` minutes from the day's start, the timeline
	 * drawn `hourPx` pixels an hour: the nearest step, within the day. The step is the finest of 5, 15, 30 and 60 minutes a
	 * finger moves at least `tolerancePx` for, the frontend's touch tolerance in the same units (the plugin's 9 px: 30 at
	 * 28 px an hour, 15 at 56, 5 from 112 on).
	 */
	snap(minute: number, hourPx: number, tolerancePx: number): number;
	/** The slot of a new task let go or long-tapped on the timeline of `day` at `start`: no duration, as `dropSpan` places it. */
	newSlot(day: LocalDate, start: number): Slot;
	/**
	 * The card of slotted `item` while its `edge` dot is held at `minute` of `day`: the end no earlier than the start nor
	 * past the day; the start no earlier than the day nor past the end, and on a task without a duration no later than its
	 * start, which becomes the end.
	 */
	stretch(item: TaskItem, day: LocalDate, edge: ResizeEdge, minute: number): StretchSpan;
	/**
	 * The `edge` dot let go at `minute` of `day`, a card being `minDurationMin` minutes tall: writes the task's new time as
	 * `setSlot` does. A span no longer than a card loses its duration and stands at its start; a task without one whose start
	 * dot was pulled keeps its start. The bottom dot changes only how long the task lasts, so a card riding the now line
	 * ends where the finger let go while the file keeps its own start; the top dot is a new start and writes it.
	 * Resolves false, writing nothing, when the time stays as shown.
	 */
	resize(key: TaskKey, day: LocalDate, edge: ResizeEdge, minute: number, minDurationMin: number): Promise<boolean>;
	/** Drop from the timeline back on the list: the slot goes, due date stays; with `place`, the task moves there as `moveBefore` would. */
	clearSlot(key: TaskKey, place?: { readonly before: TaskKey | null; readonly date: LocalDate }): Promise<void>;

	/** Soon → Day column. Today: end of Now, due today. Another day D: due date D, stays in Soon. */
	moveToList(key: TaskKey, date: LocalDate): Promise<void>;
	/** Day column → Soon: the due date goes. Today the task also moves to the end of Soon. */
	moveToSoon(key: TaskKey, date: LocalDate): Promise<void>;
	/** Put off to `date` (a drop on Tomorrow or Pick a date): due date `date`, no slot; the end of Soon for a later day, of Now for today or earlier. */
	postpone(key: TaskKey, date: LocalDate): Promise<void>;
	/** The end of Inbox, Backlog or Soon: a drop on that list from another one, or at the end of its own. Into Inbox and Backlog the due date and slot go. */
	moveToEnd(key: TaskKey, section: EndList): Promise<void>;

	/**
	 * A drop into a gap of a list that shows sections (sections spec §5.3): right before `before`, in its section, or at
	 * the end of `group` when `before` is null (or a task of another list: a later day's column shows Now's tasks too).
	 * The slot goes. Into Now it comes due today; into Inbox no due date; into Soon `date`, the later day of the column
	 * dropped on, or none.
	 */
	moveToGroup(key: TaskKey, list: GroupedList, group: GroupName, before: TaskKey | null, date?: LocalDate): Promise<void>;
	/**
	 * A drop on a section zone with the name it gives (sections spec §5.2): a preset goes in the presets' order among the
	 * presets the list has, any other name last. A name the list has already takes the task in; the No section name puts
	 * it among the tasks outside any section. The task enters the list as with `moveToGroup`.
	 */
	createGroup(key: TaskKey, list: GroupedList, name: string, date?: LocalDate): Promise<void>;
	/**
	 * A menu's section picked, or a new one named: each task into section `name` of its list, null outside any, as
	 * `createGroup` takes a name; the name as typed, trimmed, a blank one writing nothing; a task of Soon keeps its due date. One task as `moveToGroup` or `createGroup`, several as
	 * one `applyAll`. The section a task stands in already is no exception: it goes to its end.
	 */
	toSection(keys: readonly TaskKey[], name: GroupName): Promise<void>;
	/** A lifted section let go (sections spec §5.4); No section moves too. */
	moveGroup(list: GroupedList, group: GroupName, place: GroupPlace): Promise<void>;
	/** The screen of `day` (under `filter`) once `moveGroup(list, group, place)` is written, writing nothing: what a lifted section let go draws until the write is read back. */
	groupPreview(list: GroupedList, group: GroupName, place: GroupPlace, day: LocalDate, filter?: ProjectsNodeId | null): Promise<ScreenView>;
	/**
	 * The name as typed, trimmed: a blank one or the section's own writes nothing; a name the list has merges the two; the No
	 * section name hands the tasks to it. Resolves true when it wrote. `day`, the later day whose column names it: with Soon
	 * split that column shows the sections of one name in both parts as one, and both are renamed.
	 */
	renameGroup(list: GroupedList, group: string, name: string, day?: LocalDate): Promise<boolean>;
	/** The heading goes; its tasks, in order, join the end of No section; `day` as `renameGroup`. */
	removeGroup(list: GroupedList, group: string, day?: LocalDate): Promise<void>;
	/**
	 * The field switched to a section, Enter (empty sections spec §4). `#### name` goes where the field stands: the tasks the
	 * column shows below it in its group, in order, go into the new section, written right after that group; the tasks it does
	 * not show stay. At the end of a group the section is written empty and stays. A blank name or the No section name writes
	 * nothing; the group's own name writes nothing; a name the list has takes the tasks below to the end of that section.
	 * One write, one undo step. Gives the section the tasks went to, or null when nothing was written. A place in a project's
	 * part (`place.project`) writes nothing: a section there is born with its first task (`NewTaskPlace.section`).
	 */
	createSection(name: string, place: SectionPlace): Promise<{ readonly list: GroupedList; readonly group: string } | null>;

	/**
	 * Several tasks at once (bulk actions spec): every step in one write, in the order the tasks stand in the file, so
	 * tasks moved to one place keep their order there. A key, `before` or `parent` names the task as read, wherever the
	 * steps before it moved it. A move skips a task whose own task moves too: it goes along. A task already gone with
	 * its removed task is skipped. Rejects with StaleTaskError, writing nothing, when any key no longer matches.
	 */
	applyAll(steps: readonly TaskStep[]): Promise<void>;
	/**
	 * A drop of one task or several on `to`, the day column showing `day`: what spec §5.1 makes of it. One task as the single
	 * call it means (`setSlot`, `clearSlot`, `moveToGroup`, `nest`, `moveBefore`, `moveToList`, `moveToSoon`, `moveToEnd`);
	 * several as `applyAll` of what each means by where it came from, never on the timeline. A list without sections puts a
	 * task from another column at its end (see `placesInGap`). Gives the tasks' keys as the file now has them, in their
	 * order, so the screen settles the card on the task where it stands; one not found again is left out. `filter`, the
	 * screen's (`ProjectFilter.node`): a drop at the end of a section (`before` null) goes right after the last task of that
	 * section the filter shows, the carried ones aside, not after the tasks it hides (none shown: the section's end).
	 */
	drop(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null): Promise<readonly TaskKey[]>;
	/**
	 * Where `drop` with the same arguments would leave each task, in their order, writing nothing: the drop's own
	 * operation run over the file as read, and the screen of `day` read over the result
	 * by the same code as `screen`. So a copy flies to the very place the write gives, a past time on today included (the
	 * card rides the now line). Rejects as `drop` would.
	 */
	landing(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null): Promise<readonly DropLanding[]>;
	/**
	 * `landing`, with the whole screen the drop leaves and the text it is read from, writing nothing: the screen equals the
	 * one `screen(day, filter)` reads after `drop` with the same arguments, ids included, so a frontend draws the next
	 * screen at the moment of the drop; a task the filter no longer shows lands `away`. Rejects as `drop` would.
	 */
	dropPreview(tasks: readonly DroppedTask[], to: DropTo, day: LocalDate, filter?: ProjectsNodeId | null): Promise<DropPreview>;
	/**
	 * Whether the place `to` takes the tasks carried from `origins` (the one under the finger first; `"new"` for the plus),
	 * as `acceptsDrop` says of the column it lands in: a section of Now, or of Soon on a later day, is the day's list; a
	 * place under a task, the column that task is dragged from (`originOf`; none under a closed task). Inbox and Backlog
	 * take only undated tasks from Inbox, Backlog, Soon or the plus; Soon refuses a task from the timeline; the timeline
	 * one task. A refused drop writes nothing: the card goes back.
	 */
	takes(origins: readonly DropOrigin[], to: DropTo): Promise<boolean>;
	/**
	 * Whether `column`, showing `day`, opens a place between its cards for the tasks carried from `origins`: a list that
	 * shows sections for any, one without only for its own cards and the plus (`placesInGap`); else they go to its end.
	 */
	opensGaps(origins: readonly DropOrigin[], column: DropColumn, day: LocalDate): boolean;
	/** The slot `resize` with the same arguments writes, writing nothing; null where it writes nothing. */
	resizedSlot(item: TaskItem, day: LocalDate, edge: ResizeEdge, minute: number, minDurationMin: number): Slot | null;
	/**
	 * One read of the file, the file tidied first, answering the screen's reads at once under `filter` (`ScreenReader`):
	 * a frontend asks it while a finger moves and takes a new one when `onChange` fires.
	 */
	reader(filter?: ProjectsNodeId | null): Promise<ScreenReader>;

	/** Applies the normalization rules (spec §4.4). Writes only when something changed. */
	normalize(): Promise<void>;
	/** Creates the tasks file with the five empty sections. */
	createFile(): Promise<void>;

	/** Fires after the file changed, by the plugin or by hand. Returns the unsubscribe. */
	onChange(listener: () => void): () => void;
	/**
	 * Fires once a write is in the file when it took something from a task unasked, with the words for a notice, to show as
	 * `undoNotice`'s are: "Repeat removed", a repeating task put under another one by any call. A step back or forward says
	 * nothing here. Returns the unsubscribe.
	 */
	onNotice(listener: (text: string) => void): () => void;
	/**
	 * Fires once per change of the settings that changes what the screen shows, with what it changes (`ShownChange`); a
	 * setting no screen shows (the assistant, Google's token) fires nothing. The one subscription a screen needs to the
	 * settings; `onChange` fires as well when the tasks read anew. Returns the unsubscribe.
	 */
	onShownChange(listener: (change: ShownChange) => void): () => void;
}

/** How today changed: `passed`, the clock passed the hour the day starts at; `moved`, the setting moved that hour. */
export type DayChange = "passed" | "moved";

/** Which day today is and where it begins, by the clock and the hour the settings start the day at. */
/** Where a day's timeline opens, minutes from the day's start: on the now line (today), or at an hour (another day). */
export type DayOpening = { readonly kind: "now"; readonly minute: number } | { readonly kind: "hour"; readonly minute: number };

/** A day before today, today, or one after it. */
export type DaySide = "past" | "today" | "future";

export interface DayService {
	today(): LocalDate;
	/** Where a day begins: the timeline places slots, events and now by it. */
	boundary(): DayBoundary;
	/** How `date` stands to today; the words for it are the frontend's. */
	relation(date: LocalDate): DayRelation;
	/** The day `days` after `date`, before it for a negative count: the step of the day arrows and of the screens past today. */
	step(date: LocalDate, days: number): LocalDate;
	/** Where a swipe or a day arrow leads on the funnel from `from`, a step back (-1) or on (1); null past the row's ends (`stepFunnel`). */
	stepFunnel(from: FunnelAtOf, shift: -1 | 1): FunnelAtOf | null;
	/** The funnel's place that shows `column` from `spot` (`funnelPlaceShowing`), Soon whole or split as the settings say. */
	funnelPlaceShowing(column: DropColumn, spot: FunnelSpotOf): FunnelPlaceOf;
	/** The lists a field can stand in that the screen shows in `mode` at `spot` (`viewEntryLists`), Soon whole or split as the settings say. */
	viewEntryLists(mode: ViewMode, spot: FunnelSpotOf): readonly EntryListOf[];
	/** Where the timeline of `date` opens: today on the now line, another day at the hour the settings name. */
	openAt(date: LocalDate): DayOpening;
	/** This week's days or the next's, Monday to Sunday, by today. */
	week(which: "this" | "next"): readonly LocalDate[];
	/** `count` days from `from` on, `from` first. */
	days(from: LocalDate, count: number): readonly LocalDate[];
	/** The day words name: `YYYY-MM-DD`, `today`, `tomorrow`, `yesterday`, `+N` or `-N` days from today; null for anything else. */
	dayNamed(text: string): LocalDate | null;
	/** The weekday's name in English: `Wednesday`. */
	weekday(date: LocalDate): string;
	/** Which side of today `date` is. */
	side(date: LocalDate): DaySide;
	/** The first day Pick a date offers (the menu's and the new task's bar's): the days before it are drawn but can't be picked (`firstDueDay`). */
	firstDueDay(): LocalDate;
	/** The clock `minute` minutes after the day's start, by the hour the day starts at: `"14:15"`; past midnight from `"00:00"`. */
	clockAt(minute: number): string;
	/** The labels of the timeline's hour lines, from the hour the day starts at to the same hour closing it: `"05"`, `"06"`, …, `"04"`, `"05"` (25). */
	hourLabels(): readonly string[];
	/** Whole days from `from` to `to`, negative for an earlier `to`: `offset("2026-11-05", "2026-11-08")` → 3. */
	offset(from: LocalDate, to: LocalDate): number;
	/**
	 * Fires when today changes. `passed` is checked once a minute while anyone listens, and the tasks file is normalized
	 * before it fires; while a listener is not `ready` (a screen hidden or held by a gesture) the minute's check waits for
	 * `catchUp`. `moved` fires at once on another hour for the day's start, even when the date stays: the day's hours moved.
	 * Returns the unsubscribe; the last one stops the minute's check.
	 */
	onDayChange(listener: (change: DayChange) => void, ready?: () => boolean): () => void;
	/** A minute's check that waited for a listener to be ready runs now; without one waiting, nothing happens. */
	catchUp(): void;
	/** `run` once, `ms` from now, by the host's timers (the core's `Timers`): a screen's waits. Returns the cancel. */
	wait(ms: number, run: () => void): () => void;
	/** `listener` at the start of every minute by the clock, until the returned stop: the screen's one minute tick. */
	onMinute(listener: () => void): () => void;
}

/** An hour Day starts at offers: the hour, and how the clock writes it. */
export interface DayStartChoice {
	readonly hour: number;
	readonly label: string;
}

/** What a step back or forward did: changed the file, found nothing to do, or found its lines edited since and left the file as it is. */
export type UndoOutcome = "done" | "nothing" | "conflict";
export { undoNotice } from "./undoNotice";

/**
 * The plugin's own changes of the tasks file, one step per action, taken back and done again. Edits by hand and through
 * Sync are not steps; taking a step back leaves them as they are. The steps live while the plugin does.
 */
export interface UndoService {
	undo(): Promise<UndoOutcome>;
	redo(): Promise<UndoOutcome>;
	canUndo(): boolean;
	canRedo(): boolean;
	/**
	 * The writes `work` makes, one step to take back: an action made of several writes. Only writes that follow each other
	 * join; a change from outside in between closes the step so far.
	 */
	together<R>(work: () => Promise<R>): Promise<R>;
	/** Fires when a step is added, taken back or done again. Returns the unsubscribe. */
	onChange(listener: () => void): () => void;
}

export type CalendarSource = "google" | "iphone" | "work";

export interface CalendarEvent {
	readonly id: string;
	readonly title: string;
	readonly start: Date;
	readonly end: Date;
	readonly allDay: boolean;
	readonly calendar: string;
	/** `#RRGGBB` as the calendar's file gives it; null when it gives none, and the frontend picks the source's own. */
	readonly color: string | null;
	readonly source: CalendarSource;
	/** The calendar's account as its writer knows it (an email for Google and Exchange); null when the writer does not say. */
	readonly account: string | null;
	/** The writer's own id of the calendar (Google's calendar id, iOS's calendarIdentifier); null when it does not say. */
	readonly calendarId: string | null;
}

/** `synced`: the plugin fetches it itself (Google); `exported`: a file another device exports (the work calendar from the iPhone). */
export type SourceKind = "synced" | "exported";

/**
 * Why a source has nothing fresh: Google not logged in, its file not in the vault, its file there but no calendar file
 * (not JSON, or not the writers' shape), a feed silent for `seconds`, or any other failure with the source's own text.
 * `SourceStatus.words` words it.
 */
export type SourceProblem =
	| { readonly kind: "loggedOut" }
	| { readonly kind: "fileMissing" }
	| { readonly kind: "unreadable" }
	| { readonly kind: "noAnswer"; readonly seconds: number }
	| { readonly kind: "failed"; readonly detail: string };

/**
 * A source's row: `plain` in use and fresh (a failed last try too, its file still fresh); `old` in use and older than
 * `settings.staleAfterMinutes`; `broken` old and its last try failed; `spare` nothing shown on the day comes from it,
 * whatever its age or error.
 */
export type SourceTone = "plain" | "old" | "broken" | "spare";

/** The dot on the calendar button: the worst tone of the sources in use, `none` when none is old. */
export type CalendarAlert = "none" | "old" | "broken";

export interface SourceStatus {
	readonly source: CalendarSource;
	readonly kind: SourceKind;
	/** Null while the source is fine. */
	readonly problem: SourceProblem | null;
	/** How many of the day's events shown come from it. */
	readonly events: number;
	/** When this source's data was last fetched successfully (for the work file: its exportedAt). */
	readonly updatedAt: Date | null;
	/** How the calendar date of `updatedAt` stands to the clock's (calendar days, not the plugin's day); null with no `updatedAt`. The words are the frontend's. */
	readonly updatedDay: DayRelation | null;
	/** The calendar date of `updatedAt` by the clock (not the plugin's day), the date shown for an update before yesterday; null with no `updatedAt`. */
	readonly updatedDate: LocalDate | null;
	/** The work file's `device` ("iPhone"); nothing for Google. */
	readonly detail: string | null;
	/** `updatedAt` older than `settings.staleAfterMinutes`, or a problem. Older callers' flag: the frontends draw `tone`. */
	readonly stale: boolean;
	/** A calendar shown on the day is taken from this source's file. */
	readonly used: boolean;
	/** The row's code in the sources window, ready: the frontends never combine `used`, `problem` and the age. */
	readonly tone: SourceTone;
	/** The sources window's words for it, ready. */
	readonly words: SourceWords;
}

/** A source's row in the sources window, worded: its names, the line under them, the time on the right. */
export type { DayWords, SourceWords } from "./sourceWords";
export { NO_DAY_EVENTS } from "./calendarDay";
import type { DayWords, SourceWords } from "./sourceWords";

export interface DayEvents {
	readonly events: readonly CalendarEvent[];
	/** Of `events`, those of the whole day: the rows over the timeline. */
	readonly allDay: readonly CalendarEvent[];
	/** Of `events`, those on a time: the timeline. */
	readonly timed: readonly CalendarEvent[];
	/** In the sources window's order: those in use first, then the spare ones, each in Google, iPhone, Work order. */
	readonly statuses: readonly SourceStatus[];
	/** A calendar shown on the day comes from a file no longer fresh; always `alert !== "none"`. Older callers' flag. */
	readonly stale: boolean;
	/** The dot: the worst `tone` of the sources in use. */
	readonly alert: CalendarAlert;
	/** The dot's words and the heading of the rows not in use, ready. */
	readonly words: DayWords;
}

/** A calendar some writer's file lists, by account and title, and whether the plugin shows it. */
export interface ShownCalendar {
	/** With `title`, the calendar's key: what `setShown` takes back. */
	readonly account: string;
	readonly title: string;
	/** The heading the calendar is listed under: its account, or iPhone for the phone's own calendars no account names. */
	readonly accountName: string;
	/** The calendar's name as listed under that heading. */
	readonly name: string;
	readonly color: string | null;
	readonly shown: boolean;
}

/**
 * Why the screen wants a day's events. `open`: the day opens on the screen, its events fetched with the days next to it,
 * one request per source, so a swipe finds them ready; a source polled over the network that answered for the day less
 * than the refresh interval ago is not asked again. `peek`: a day drawn in under the finger, fetched as on `open` only
 * when nothing was ever fetched for it. `refresh`: the polling, Refresh now, a source that changed: both sources afresh
 * for the day alone.
 */
export type EventsReason = "open" | "peek" | "refresh";

/** A day's events as the screen gets them: the last ones at once, the fresh ones when it starts the fetch. */
export interface DayEventsAsk {
	/** The events last fetched for the day, staleness counted from now; null when none were. */
	readonly cached: DayEvents | null;
	/** Starts the fetch the reason calls for; null when the cached events are enough. */
	readonly fresh: (() => Promise<DayEvents>) | null;
}

/** Events of both sources for one day. A failing source keeps its last good events and reports the error. */
export interface CalendarService {
	/** The day's events for `reason`: the cached ones and how to fetch them afresh. Nothing is fetched until `fresh` is called. */
	events(date: LocalDate, reason: EventsReason): DayEventsAsk;
	/** The event is over by the clock now: it is drawn grey. Asked at every drawing, so it greys as it ends. */
	isPast(event: CalendarEvent): boolean;
	/** Fires when a source's data changed by itself (the work file arrived), so a fetch now would bring news. Returns the unsubscribe. */
	onChange(listener: () => void): () => void;
	/** Polls every refresh interval of the settings while the screen is on view, from now until `stop`. */
	keepFresh(screen: PolledScreen): CalendarPoll;
	/** Every calendar the files list, Google's first, each once. A new one is shown. */
	known(): Promise<readonly ShownCalendar[]>;
	setShown(account: string, title: string, shown: boolean): Promise<void>;
}

/** What the polling asks of the screen. */
export interface PolledScreen {
	/** Fetches the shown day's events afresh and shows them. */
	refresh(): Promise<void>;
	/** The screen is not on view: the document hidden or its tab behind another. Read at every tick. */
	hidden(): boolean;
}

/**
 * The events kept fresh while the screen is on view: a fetch every interval, and one when the app or the window comes
 * back unless the last is under half an interval old. A tick missed off screen is fetched when the screen is back.
 */
export interface CalendarPoll {
	/** The window got the focus or the app came to the front. */
	wake(): void;
	/** The screen is on view again: the tick it missed is fetched now. */
	catchUp(): void;
	/** Refresh now: asks the phone for fresh work events, then fetches at once. */
	refreshNow(): Promise<void>;
	stop(): void;
}

/** The Google account as the settings tab sees it: logged in or not. Which calendars show is CalendarService's. */
export interface GoogleAccount {
	isLoggedIn(): boolean;
	/** Opens the browser for Google's consent; the token syncs to the other devices. */
	login(): Promise<string>;
	logout(): Promise<void>;
}

/** What the work calendar needs set up by hand: the Scriptable script, and the export on the phone. */
export interface WorkCalendarSetup {
	/** The script to paste into Scriptable. */
	scriptableLoader(): string;
	/** Asks the phone for fresh work events. */
	export(): void;
}

/**
 * What a screen reads of the shared settings: the path, the names and the labels it draws, when a touch becomes a drag
 * and the hour a day opens at. How a frontend lays out its own screen is its own settings, not these.
 */
export interface ScreenSettings extends ScreenBehaviour {
	readonly tasksFile: string;
	readonly sections: SectionNames;
	/** The heading over tasks outside any section. */
	readonly ungrouped: string;
	readonly labels: readonly LabelLevel[];
	/** How a card of several labels is painted: `blend`, or stripes. */
	readonly labelPaint: LabelPaint;
	/** A task card's height and the gap between two cards, px (points on the phone). */
	readonly cardHeight: number;
	readonly cardGap: number;
	/** The hour's heights a pinch on the timeline settles between. */
	readonly zoomLevels: readonly ZoomLevel[];
}

/** A setting's bounds, both kept. */
export interface SizeBounds {
	readonly min: number;
	readonly max: number;
}

/** What a change of the settings changes on the screen, part by part: each part true is drawn anew. */
export interface ShownChange {
	/** The tasks read anew: the file, the sections' names, the marks and labels (`onChange` fires too). */
	readonly tasks: boolean;
	/** What the screen draws straight from the settings: Soon split or whole (its columns, stops and wheel), a list's name, No section's, the preset sections, the file's path, the labels and how a card of several is painted. */
	readonly drawn: boolean;
	/** A card's height or the gap between two cards: the lists and the timeline's stacks lay out anew. */
	readonly cards: boolean;
	/** The timeline's hours: the hour the day starts at (its clock and hour lines), the zoom's levels, the hour another day opens at. */
	readonly timeline: boolean;
	/** When a touch becomes a drag. */
	readonly gestures: boolean;
	/** The calendars shown and their sources: the hidden ones, the work file, when a source counts as stale. */
	readonly calendars: boolean;
}

/** The shared settings as a screen sees them. */
export interface ScreenSettingsStore {
	/** The same object while the settings stay the same. */
	get(): ScreenSettings;
	/** Fires after the settings changed, here or through Sync. Returns the unsubscribe. */
	onChange(listener: () => void): () => void;
}

/** The marks of a task line the settings tab sets. */
export type Marker = "dueDateMarker" | "slotMarker" | "alarmSlotMarker" | "liveSlotMarker" | "silentSlotMarker" | "repeatMarker" | "collapsedMarker" | "decideLaterMarker";
/** The settings typed as a count: milliseconds, an hour, minutes, seconds. */
export type CountField = "longPressMs" | "scrollToHour" | "staleAfterMinutes" | "refreshSeconds";
/** Why a list's name is refused: `blank`, or `taken` by the list `by`; `words` say it as the settings tab shows it. */
export interface SectionNameRefusal {
	readonly reason: "blank" | "taken";
	readonly by: keyof SectionNames | null;
	readonly words: string;
}

/** The settings tab's fields as it shows them: no secret of Google's among them. */
export interface SettingsForm {
	readonly tasksFile: string;
	readonly sections: SectionNames;
	/** The sections' names the tab edits, in the order it shows them. */
	readonly sectionOrder: readonly (keyof SectionNames)[];
	/** Split Soon: Soon is two columns, This month and This week (`setSoonSplit`); off, Soon is one, as before. */
	readonly soonSplit: boolean;
	/** The names of Soon's two parts the tab edits under Split Soon (`setSection`), left to right. */
	readonly soonPartOrder: readonly ("soonFar" | "soonNear")[];
	readonly markers: Readonly<Record<Marker, string>>;
	/** The line markers the tab edits, in the order it shows them. */
	readonly markerOrder: readonly Marker[];
	readonly labelTag: string;
	readonly labels: readonly LabelLevel[];
	/** The colours a label's row offers, in order: the presets, then no colour (`CLEAR_COLOR`). */
	readonly labelSwatches: readonly LabelColor[];
	readonly labelPaint: LabelPaint;
	/** The paints Several labels offers, in order. */
	readonly labelPaints: readonly LabelPaint[];
	readonly cardHeight: number;
	readonly cardGap: number;
	/** The bounds Card height and Gap between cards move within, whole px. */
	readonly cardHeights: SizeBounds;
	readonly cardGaps: SizeBounds;
	/** Zoom levels as typed: the hour's heights, `28, 56, 112, 224`. */
	readonly zoomLevels: string;
	readonly presets: readonly string[];
	readonly ungrouped: string;
	readonly longPressMs: number;
	readonly dayStartHour: number;
	readonly scrollToHour: number;
	readonly staleAfterMinutes: number;
	readonly googleClientId: string;
	readonly refreshSeconds: number;
	readonly workCalendarFile: string;
	/** The hours a day may start at, in order: Day starts at offers them. */
	readonly dayStartHours: readonly number[];
	/** The same hours with their words as Day starts at shows them (`05:00`): the label is the core's, never a frontend's. */
	readonly dayStartChoices: readonly DayStartChoice[];
	/** A client id is filled in, so Log in can open Google; without one the account asks for it first. */
	readonly googleClientReady: boolean;
	/** Google is logged in (in Obsidian: the settings keep its token), so the plugin fetches its calendars. */
	readonly googleLoggedIn: boolean;
}

/** A field the service fills with a secret and takes typed text from: the UI never asks for the secret. */
export interface SecretField {
	setValue(value: string): void;
	onChange(listener: (value: string) => void): void;
}

/**
 * The settings tab's commands: each checks its value against the settings of this moment, and writes nothing on a bad
 * one. A label or a preset is changed in the labels or presets as they are saved then, so one edit never undoes the one
 * before it.
 */
export interface SettingsService {
	form(): SettingsForm;
	setTasksFile(path: string): Promise<void>;
	/**
	 * Why `name` can't name list `key`, or null when it can: a blank name, or another list's or part's name already
	 * (trimmed, case aside), the parts' counted while Soon is whole too, or for a `##` list the projects' (`by` null). `setSection` writes nothing then; the tab shows `words`.
	 */
	refusedSectionName(key: keyof SectionNames, name: string): SectionNameRefusal | null;
	/**
	 * A list's name, trimmed; a refused one (`refusedSectionName`) or the same one writes nothing. Its heading in the tasks file
	 * (`##`, a Soon part's `###` under `## Soon`) is renamed first, so its tasks stay in it (no step of undo); a file that has
	 * a `##` of the new name already keeps both headings as they are.
	 */
	setSection(key: keyof SectionNames, name: string): Promise<void>;
	/**
	 * Split Soon on or off; the switch itself writes only the setting, the file is read anew. On: every Soon task above
	 * both part headings reads as This week's at once, and the next write to the file (any action) writes the missing
	 * part headings at Soon's end (This week, then This month) and moves those tasks under This week, a task in a
	 * `####` section into This week's section of that name; a `###` line under Soon that names no part stays where it was,
	 * as text, its tasks going with the others. A file split by hand first moves nothing. Off: nothing moves; the part
	 * headings read as text and every task under them is Soon's.
	 */
	setSoonSplit(on: boolean): Promise<void>;
	setMarker(marker: Marker, text: string): Promise<void>;
	/** Written when the text reads as a number of zero or more. */
	setCount(field: CountField, text: string): Promise<void>;
	setDayStartHour(hour: number): Promise<void>;
	/** The tag folder trimmed; written when it is one word. */
	setLabelTag(tag: string): Promise<void>;
	/** Written when it is one of the form's `labelPaints`. */
	setLabelPaint(paint: LabelPaint): Promise<void>;
	/** Written, rounded, when within the form's `cardHeights`. */
	setCardHeight(px: number): Promise<void>;
	/** Written, rounded, when within the form's `cardGaps`. */
	setCardGap(px: number): Promise<void>;
	/** Written when the text reads as the hour's heights (`parseZoomLevels`). */
	setZoomLevels(text: string): Promise<void>;
	/** Why a label can't take the name as typed (blank, with `#`, another label's), in the settings' words; null: it can. */
	refusedLabelName(index: number, title: string): string | null;
	/**
	 * The name as shown, its spaces written as underscores, and every task's tag of the label renamed with it, so the tasks
	 * keep it. A refused name (`refusedLabelName`) writes nothing.
	 */
	renameLabel(index: number, title: string): Promise<void>;
	/** Any of the form's `labelSwatches` or a code; `CLEAR_COLOR` makes the label paint nothing. */
	recolourLabel(index: number, color: LabelColor): Promise<void>;
	/** Saved as typed; the screen takes it trimmed (`prefixedTitle`), an empty one as none. */
	setLabelPrefix(index: number, prefix: string): Promise<void>;
	removeLabel(index: number): Promise<void>;
	/** A new label `Label_<n>` no label has, in the first preset no label has (never clear). */
	addLabel(): Promise<void>;
	moveLabel(from: number, to: number): Promise<void>;
	/**
	 * A code typed for a label's colour, read with the shade each preset takes on the frontend's screen now: a
	 * preset's own shade is that preset, so it keeps its other shade; any other code is itself. Null for text that is no colour.
	 */
	colourOf(text: string, shades: Readonly<Record<PresetColor, string>>): PriorityColor | null;
	/**
	 * A code typed for the colour of label `index` and left: the colour to write (`colourOf`), or null when it is
	 * no colour (an emptied field too) or the one it has already; the field then shows its colour's code again. Typing never
	 * makes a label clear: that is the No colour swatch.
	 */
	typedColour(index: number, text: string, shades: Readonly<Record<PresetColor, string>>): PriorityColor | null;
	/** The name trimmed. */
	renamePreset(index: number, name: string): Promise<void>;
	removePreset(index: number): Promise<void>;
	/** An empty preset at the end. */
	addPreset(): Promise<void>;
	/** The preset at `from` goes to `to`, the others keeping their order. */
	movePreset(from: number, to: number): Promise<void>;
	/** The name of the heading over the tasks outside any section, trimmed, a blank one the default; its headings in the tasks file are renamed first (no step of undo). */
	setUngrouped(name: string): Promise<void>;
	setGoogleClientId(id: string): Promise<void>;
	/** The saved client secret goes into the field, and what is typed there is saved. */
	bindClientSecret(field: SecretField): void;
	setWorkCalendarFile(path: string): Promise<void>;
}

/** The agents' program's answers (`Core.agent`), one method per command, in the program's words (agent CLI spec). */
export type { AgentFilter, AgentReads, AgentServices, WeekAsk } from "./agent/AgentReads";
export type { AgentErrorCode, WireAll, WireDay, WireError, WireHelp, WireList, WirePart, WirePlace, WireProject, WireProjectAnswer, WireProjects, WireSearch, WireSection, WireStatus, WireStep, WireTask, WireTaskAnswer, WireTime, WireWeek } from "./agent/agentWire";
export type { DescriptionEdit, DescriptionTrace } from "../domain/description";
export type { TypedAs, TypedStructure } from "./typedText";
export type { AgentWrites, AgentWriteServices, MetaOutcome } from "./agent/AgentWrites";
export type { MetaAsk, MetaFile, WireMeta, WireMetaSet, WireMetaSync } from "./agent/agentMeta";
export type { Journal, JournalPack, PackRun, TitleMove, WireItemAnswer, WireJournal, WirePackAnswer, WireStepAnswer, WireUndoAnswer, WriteCommand, WriteOutcome, WriteStep } from "./agent/writeWire";
export type { UndoState } from "./UndoSteps";

import type { ModelQuestion, ModelReply } from "./assistant/model";
import type { AssistantPlace, AssistantTarget } from "./assistant/scope";
export type { FailureKind, HostModels, JsonSchema, JsonValue, ModelFailure, ModelQuestion, ModelReply, ModelTransport, StopReason, StopSignal, TransportLoader } from "./assistant/model";
export type { AssistantPlace, AssistantTarget, TaskScope } from "./assistant/scope";

/**
 * A row a place offers: its label and icon for its state; `running`, the row stops its run and the icon spins. `input`: a
 * tap opens a text field first (the search's field, empty, this placeholder), and Enter runs the row with its text
 * (`press(actionId, target, text)`) when `acceptsInput` takes it, Esc closes it asking nothing; null: a tap runs it.
 */
export interface AssistantOffer {
	readonly actionId: string;
	readonly label: string;
	readonly icon: string;
	readonly running: boolean;
	readonly input: AssistantInput | null;
}

/** The text field a row asks for before it runs (Find by topic's topic). */
export interface AssistantInput {
	/** The empty field's placeholder: «Topic». */
	readonly placeholder: string;
}

/** What a run comes to, ready to draw: the popup's title and words included. */
export type AssistantOutcome =
	/**
	 * The chosen task drawn as the screen draws it: `card` on the card of `task`, whose marks it keeps. A folded task's next
	 * step: `task` is that folded task, `card` its two-line card (`over` its title, the step below). Any other subtask: `task`
	 * is the subtask, `card` its own with its task's title in `over`. A task: alone, `over` null.
	 */
	/**
	 * `task` and `card` are as the tasks stand after the action's options did their part (Best task's label on it).
	 * `notice`: what an option couldn't do, drawn under the card («Couldn't add the label Focus to this task.»); null for none.
	 * `detail`: an option's write that failed, for the console (the frontend writes it there, as a failure's); null for none.
	 * `context`: the field for what the model missed, under the note (Best task's); null for an action without one.
	 */
	| {
			readonly kind: "task";
			readonly title: string;
			readonly task: TaskItem;
			readonly card: TaskCard;
			readonly note: string;
			readonly notice: string | null;
			readonly detail: string | null;
			readonly context: AssistantContext | null;
	  }
	/**
	 * An answer whose writes are done and told in words (Rephrase's renames: each new title, and the ones not written and
	 * why), `note` markdown drawn as a reason is. `detail`: a write that failed, for the console; null for none.
	 */
	| { readonly kind: "note"; readonly title: string; readonly note: string; readonly detail: string | null }
	/** `detail` is for the console: the frontend writes it there. Also an answer that names nothing on purpose («Nothing matches this topic.»). */
	| { readonly kind: "failed"; readonly title: string; readonly words: string; readonly detail: string }
	/**
	 * Nothing is shown: stopped by Max; or, with `filtered`, the answer is on the screen already (Find by topic turned the
	 * topic filter on, and `funnelView` draws it), so no popup either; or the answer is written on the task already (AI
	 * first step: the card folds on the step it wrote).
	 */
	| { readonly kind: "stopped"; readonly filtered?: AssistantFiltered };

/** What Find by topic's answer turned on: the topic over the screen and how many tasks it found (their trees shown). */
export interface AssistantFiltered {
	readonly title: string;
	readonly topic: string;
	readonly count: number;
}

/** The words of an answer's field for what the model missed, ready to draw. */
export interface AssistantContextWords {
	/** The empty field's placeholder: «What did Claude miss?». */
	readonly placeholder: string;
	/** The plain pill: writes and closes. */
	readonly save: string;
	/** The main pill (and ⌘Enter): writes, then presses the same button again. */
	readonly saveAndAsk: string;
	/** The line under the field when the write failed: «Couldn't save to this task.». */
	readonly failed: string;
}

/**
 * An answer's field for what the model missed: its words, and the task its text goes to, written with
 * `addContext(taskId, text)`. `taskId` is the task the model chose (a folded task's step: the step), not `task`, the card's.
 */
export interface AssistantContext {
	readonly taskId: string;
	readonly words: AssistantContextWords;
}

/** What `addContext` came to: written (or nothing to write), or failed with the line to show and `detail` for the console. */
export type AssistantContextResult = { readonly ok: true } | { readonly ok: false; readonly words: string; readonly detail: string };

/** The first half of a run, for a host that asks the model itself: plain data, travels to the host and back. */
export interface PreparedQuestion {
	readonly kind: "question";
	readonly actionId: string;
	readonly modelId: string;
	readonly target: AssistantTarget | null;
	readonly question: ModelQuestion;
	readonly refs: Readonly<Record<string, string>>;
	/** The text Max typed for it (`AssistantOffer.input`), trimmed; null for a row that asks none. */
	readonly input: string | null;
}

/** A setting of the chosen model, as the Assistant page draws it. */
export interface AssistantField {
	readonly key: string;
	readonly label: string;
	readonly kind: "text" | "choice";
	/** Offered; typing another is allowed. Empty for a text field. */
	readonly choices: readonly string[];
	readonly value: string;
	readonly note: string | null;
	/** Found on this host (Claude's path: the `claude` found); null for none. */
	readonly hint: string | null;
}

/** A choice of an action's option row: `value` null is none («None»); `title` as the screen shows it. */
export interface AssistantOptionChoice {
	readonly value: string | null;
	readonly title: string;
}

/** An action's option, drawn as a row of choices under its prompt (Best task's «Label»). */
export interface AssistantOptionRow {
	/** Written back with `set({ kind: "option", actionId, key, value })`. */
	readonly key: string;
	readonly label: string;
	/** In order, none first. */
	readonly choices: readonly AssistantOptionChoice[];
	/** The current choice's value; null for none (also when the saved one is no longer a choice). */
	readonly value: string | null;
}

/** The Assistant page's own words, ready to draw. */
export interface AssistantPageWords {
	/** The model choice's row. */
	readonly model: string;
	readonly timeout: string;
	readonly timeoutNote: string;
	/** The prompts' heading and its line. */
	readonly prompts: string;
	readonly promptsNote: string;
	/** A prompt's button back to its default. */
	readonly reset: string;
}

/** The Assistant page, ready. */
export interface AssistantPage {
	/** The models this host serves, and the chosen one even when it doesn't serve it. */
	readonly models: readonly { readonly id: string; readonly name: string; readonly available: boolean }[];
	readonly chosen: string;
	/** Why the chosen model isn't asked here; null when it is. */
	readonly unavailable: string | null;
	/** The chosen model's settings; none when this host doesn't serve it (the phone: `unavailable` says why). */
	readonly fields: readonly AssistantField[];
	readonly timeoutSeconds: number;
	readonly words: AssistantPageWords;
	/** Each button's prompt, in the order of the buttons, with its option rows to draw under it (none for most). */
	readonly prompts: readonly { readonly actionId: string; readonly title: string; readonly prompt: string; readonly isDefault: boolean; readonly options: readonly AssistantOptionRow[] }[];
}

/** A change on the Assistant page. */
export type AssistantSetting =
	| { readonly kind: "model"; readonly id: string }
	/** A blank value: the field's default again. */
	| { readonly kind: "field"; readonly modelId: string; readonly key: string; readonly value: string }
	/** Null or blank: Reset to the default. */
	| { readonly kind: "prompt"; readonly actionId: string; readonly value: string | null }
	/** Kept within 10..600. */
	| { readonly kind: "timeout"; readonly seconds: number }
	/** An action's option row: a choice's value; null is none. */
	| { readonly kind: "option"; readonly actionId: string; readonly key: string; readonly value: string | null };

/**
 * The assistant: buttons that send some of the tasks to a model with a prompt and read its answer. Every button, model,
 * label, word and default is the core's; a frontend draws `offers`, a spinner while `busy`, the outcome and the page.
 */
export interface AssistantService {
	/**
	 * The rows `place` offers now, their labels and icons for their state included; empty with no model here. `target`, what
	 * the place is on (a task's menu: that task); left out, the place alone, as «⋯».
	 */
	offers(place: AssistantPlace, target?: AssistantTarget): readonly AssistantOffer[];
	/**
	 * The assistant's own rows of a task's menu (`task`) or of the picked tasks' (`selection`), `tasks` the target's as the
	 * screen has them: `offers` but for an action the menu's table draws itself (AI first step), and none while no task of
	 * the target is open. The target is the menu's shown tasks (`TaskMenuModel.statusTasks`): a folded card's rows work on
	 * the step it shows, as Rename does (Max, issue #71), and pressing a row runs on those same tasks.
	 */
	menuRows(place: "task" | "selection", target: AssistantTarget, tasks: readonly TaskItem[]): readonly AssistantOffer[];
	/** Any run under way: «⋯» spins. */
	readonly busy: boolean;
	/**
	 * A tap on a row whose offer is not `running`: runs it. Never stops anything: pressed while its run is under way, it
	 * waits for that run's outcome and asks nothing again. One run at a time per button and target; another target is
	 * another run. Rejects only for an action id no button has. `target` left out: `{ place: "more" }`. `input`: the text a
	 * row with `input` asks for; one `acceptsInput` refuses resolves `stopped` at once, asking nothing.
	 */
	press(actionId: string, target?: AssistantTarget, input?: string): Promise<AssistantOutcome>;
	/** Whether Enter in a row's text field runs it: some words in it. A row that asks no text takes anything. */
	acceptsInput(actionId: string, text: string): boolean;
	/**
	 * A tap on a row whose offer is `running` (Stop): its run resolves `stopped` at once. Nothing under way (the answer came
	 * while the menu stayed open): nothing happens, so a stale Stop never starts a call.
	 */
	stop(actionId: string, target?: AssistantTarget): void;
	/**
	 * A tap on a row as its offer stands: `press` while it is not `running` (its outcome), Stop while it is (null). One
	 * call for a frontend that draws `offers` and turns a tap into the row's own effect.
	 */
	tap(actionId: string, target?: AssistantTarget, input?: string): Promise<AssistantOutcome> | null;
	/** Stops every run, each resolving `stopped`: the plugin's unload. */
	stopAll(): void;
	/** Fires when `busy` or an offer changes, the chosen model included. Returns the unsubscribe. */
	onChange(listener: () => void): () => void;

	/** The Assistant page, ready: the models, the chosen one, its fields with values and hints, the timeout, the prompts. */
	page(): Promise<AssistantPage>;
	/** Writes the chosen model, a model's field, a prompt, the timeout or an action's option. */
	set(change: AssistantSetting): Promise<void>;

	/**
	 * The first half of a run, for a host that asks the model itself (the iPhone app, later through the door): the question,
	 * or the outcome when there is none to ask (no tasks, no model here). Stateless.
	 */
	prepare(actionId: string, target?: AssistantTarget, input?: string): Promise<PreparedQuestion | AssistantOutcome>;
	/** The second half: the model's reply read against the tasks as they are now. */
	finish(prepared: PreparedQuestion, reply: ModelReply): Promise<AssistantOutcome>;

	/**
	 * What Max says the model missed (an answer's `context` field), written into the task `taskId` names as the last line of
	 * its description, `- Контекст: <text>` with the text's lines joined: the task service's description write, one step to
	 * take back. A blank text writes nothing and is `ok`. A task closed or gone, or a file that couldn't be written: not ok,
	 * nothing written, the words to show under the field.
	 */
	addContext(taskId: string, text: string): Promise<AssistantContextResult>;
}
