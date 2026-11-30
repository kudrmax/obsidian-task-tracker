import type { DropColumn, PerColumn, ProjectsNodeId, ProjectsScreenState, SubprojectsOption, ViewChoice, ViewMode, ViewModeOption } from "./contracts";
import type { EntryList, FunnelSpot } from "./screenPlaces";
import { placeOfSplit, shownLists } from "./screenPlaces";
import { PROJECTS_WORDS, subprojectsOn } from "./projectsScreen";
import { topicNode } from "./topicFilter";
import { viewLayout } from "./viewLayout";

/** The words and icons of the view modes, the same in every frontend; the icon a Lucide name the Swift app maps to its symbol. */
export const VIEW_WORDS = {
	twoColumns: "Two columns",
	columns: "Columns",
	allColumns: "All columns",
	rows: "Rows",
	byProject: "By project",
} as const;

/** The words of the view menu's Subprojects row. */
export const SUBPROJECTS_WORD = "Subprojects";

const ICONS: Readonly<Record<ViewMode, string>> = { twoColumns: "columns-2", allColumns: "columns-4", rows: "rows-3", byProject: "folder-tree" };

/** The funnel's lists the rows mode stacks, top to bottom: Inbox, Backlog, Soon, then the day column's list. */
export const ROW_LISTS: readonly DropColumn[] = ["inbox", "backlog", "soon", "day"];

/** The same with Soon split: its far part, then its near part, in Soon's place. */
export const SPLIT_ROW_LISTS: readonly DropColumn[] = ["inbox", "backlog", "soonFar", "soonNear", "day"];

/** The rows mode's lists: Soon whole or split. */
export function rowLists(split: boolean): readonly DropColumn[] {
	return split ? SPLIT_ROW_LISTS : ROW_LISTS;
}

/** What a view is read for: the main screen with its filter (null: none), or a project note's block fixed to its node. */
export interface ViewAsk {
	readonly node: ProjectsNodeId | null;
	/** The node is a done project or Done: only its closed tasks show, by project. */
	readonly closed: boolean;
	/** The host's screen is wide (the desktop): all columns are offered. */
	readonly wide: boolean;
	readonly note: boolean;
	/** A funnel list's name as its column's title (`listName`); null for the day's, which draws its own. */
	readonly title: (list: DropColumn) => string | null;
	/** The node is a project with subprojects (`hasSubprojects`): the menu has the Subprojects row. */
	readonly branches: boolean;
	/** The host draws Rows (the iPhone app, until it drops it); the plugin doesn't (Decision 176). */
	readonly rows: boolean;
	/** Soon is split in two parts (`soonSplit`): every mode draws them in Soon's place. */
	readonly split?: boolean;
}

/**
 * The modes offered, in the menu's order, the same under every filter and none (Max, 2026-11-12: mode and project are
 * independent): two columns (the phone's «Columns»), all columns where the screen is wide, rows where the host draws them,
 * by project. In a note no two or all columns: the block shows its project's lists, not the funnel's walk.
 */
function offered(ask: ViewAsk): readonly ViewMode[] {
	const rows: readonly ViewMode[] = ask.rows ? ["rows"] : [];
	if (ask.note) return [...rows, "byProject"];
	return ["twoColumns", ...(ask.wide ? (["allColumns"] as const) : []), ...rows, "byProject"];
}

/** The mode a view starts with, filter or none: two columns on the screen, a note's first mode in a note. */
function defaultMode(ask: ViewAsk): ViewMode {
	return ask.note ? offered(ask)[0] : "twoColumns";
}

/** The mode kept for this view: the note's block its own, the screen one for every filter and none. */
function keptMode(state: ProjectsScreenState, ask: ViewAsk): ViewMode | undefined {
	return ask.note ? state.noteView : state.view;
}

/**
 * What a frontend tells one context from another by: the screen's filter and mode, or a note's block's mode, and the
 * Subprojects row's check where it is off (`subprojects` false: another set of tasks, as another filter). A read in
 * another context is drawn still, in place; the same context changed animates what moved.
 */
export function viewContext(node: ProjectsNodeId | null, mode: ViewMode, note: boolean, subprojects = true): string {
	const base = note ? ["note", mode] : ["screen", node, mode];
	return JSON.stringify(subprojects ? base : [...base, "own"]);
}

/**
 * Each funnel list's No tasks plate, drawn while it draws no card: its words under a filter (`node`) and in rows, none in
 * two and all columns without a filter. What `ViewChoice.plates` gives; a screen drawn under its own filter asks it alone.
 */
export function viewPlates(node: ProjectsNodeId | null, mode: ViewMode, split = false): PerColumn<string | null> {
	const plate = node !== null || mode === "rows" ? PROJECTS_WORDS.noTasks : null;
	const parts = split ? { soonFar: plate, soonNear: plate } : {};
	return { inbox: plate, backlog: plate, soon: plate, ...parts, day: plate };
}

/**
 * The view's mode and the modes its button offers: the button shows the kept one while it is offered (All columns on a
 * narrow screen is not), else the default (`chosen`). What is drawn (`mode`) is the chosen one, except under Done and a
 * done project, whose own content is their done list by project in any mode chosen.
 */
export function viewChoice(state: ProjectsScreenState, ask: ViewAsk): ViewChoice {
	const modes = offered(ask);
	const kept = keptMode(state, ask);
	const chosen = kept !== undefined && modes.includes(kept) ? kept : defaultMode(ask);
	const mode: ViewMode = ask.closed && ask.node !== null ? "byProject" : chosen;
	const label = (m: ViewMode) => (m === "twoColumns" && !ask.wide ? VIEW_WORDS.columns : VIEW_WORDS[m]);
	const options: ViewModeOption[] = modes.map((m) => ({ mode: m, label: label(m), icon: ICONS[m], checked: m === chosen }));
	const plates = viewPlates(ask.node, mode, ask.split === true);
	const ribbon = mode === "twoColumns" && !ask.note;
	const subprojects: SubprojectsOption | null = ask.branches ? { label: SUBPROJECTS_WORD, checked: subprojectsOn(state) } : null;
	return {
		mode,
		chosen,
		modes: options,
		icon: ICONS[chosen],
		wheel: mode === "twoColumns",
		ribbon,
		source: mode === "byProject" ? "projectsScreen" : "screen",
		rows: mode === "rows" ? rowLists(ask.split === true) : [],
		emptyLabel: PROJECTS_WORDS.noTasks,
		plates,
		layout: viewLayout(mode, ask.note, ask.title, ask.split === true),
		context: viewContext(ask.node, mode, ask.note, subprojects?.checked ?? true),
		subprojects,
	};
}

/**
 * The view before any read: the device's kept mode, a node chosen (`state.selected`) counting as a filter (All as none,
 * Done as closed); `branches` whether it is a project with subprojects, as the tree read last says (a note's block:
 * unknown, none).
 */
export function firstViewOf(state: ProjectsScreenState, wide: boolean, note: boolean, title: ViewAsk["title"], branches: boolean, rows: boolean, split = false): ViewChoice {
	const chosen = note ? "note" : state.selected === undefined || state.selected === "all" ? null : state.selected;
	const node = !note && state.topic ? topicNode(state.topic, chosen) : chosen;
	return viewChoice(state, { node, closed: chosen === "done", wide, note, title, branches: !note && branches, rows, split });
}

/** The state with the Subprojects row's check turned over. */
export function toggledSubprojects(state: ProjectsScreenState): ProjectsScreenState {
	return { ...state, subprojects: !subprojectsOn(state) };
}

/** The state with `mode` the screen's one mode; a mode an older version kept for a filter apart (`filteredView`) goes. */
export function withMode(state: ProjectsScreenState, mode: ViewMode): ProjectsScreenState {
	const { filteredView: _old, ...rest } = state as ProjectsScreenState & { readonly filteredView?: ViewMode };
	return { ...rest, view: mode };
}

/**
 * The lists a field can stand in that the screen shows, in its order, in `mode` at `spot`: two columns the place's own
 * (`shownLists`; Done as Inbox), all columns and rows every funnel list, by project the Projects list; Soon whole or `split`.
 */
export function viewEntryLists(mode: ViewMode, spot: FunnelSpot, split = false): readonly EntryList[] {
	if (mode === "byProject") return ["projects"];
	if (mode === "twoColumns") return shownLists(spot === "done" ? "inbox" : placeOfSplit(spot, split), split);
	return rowLists(split);
}
