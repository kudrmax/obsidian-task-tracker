import { dayMonth } from "./dayLabels";
import { GROUPED_LISTS } from "../domain/Lists";
import type { DayBoundary } from "../domain/DayBoundary";
import { dayColumn, dayOfPlacement, dayOfTask, placementOfDay, type TaskScreen, taskScreen } from "../domain/Days";
import { labelsPrefix } from "../domain/Label";
import { backlogList, dayList, inboxList, slottedOn, soonWithoutDate } from "../domain/queries";
import { FuzzyQuery, lettersApart, matchParts, plainDescription, snippetParts, type TextMatch } from "../domain/search";
import { plainText } from "../domain/TaskText";
import type { MenuHandoff, PerList, PerSection, SoonPart } from "./contracts";
import { isOpen, isSoon, type LocalDate, type SectionKey, type Slot } from "../domain/Task";
import { descriptionMarkdown } from "../domain/description";
import { flatten, type TaskDocument, type TaskEntry } from "../domain/TaskDocument";
import { type LabelLevel, usableLabels } from "../settings";
import type {
	StoredLine,
	ColumnList,
	ColumnSource,
	PlacedTask,
	ProjectNodeMatch,
	ProjectsSection,
	ColumnSections,
	DayColumn,
	DaySpan,
	DayView,
	DraftMarks,
	DropColumn,
	DropFrom,
	DropOrigin,
	FullTree,
	GroupedList,
	ListSection,
	MenuFrom,
	MenuScreen,
	PickedTask,
	Placement,
	ScreenView,
	SearchGroup,
	FoundPart,
	SearchHit,
	TaskItem,
	TaskKey,
	TaskMenuModel,
} from "./contracts";
import type { BulkActionId, TaskMenuActionId } from "./taskActions";
import { draftMarksOf } from "./marks";
import { bulkMenuOf, carriedWith, menuOffer, oneTaskMenu } from "./menus";
import { type DiscussHost, menuHandoffs } from "./discussInClaude";
import { wholeTaskOf } from "../domain/wholeTask";
import { listView, NO_SECTION_ID, offeredNames, type SectionOffer, shownSections } from "./sections";
import { funnelRank, placeOfTask, type TaskPlace } from "./taskPlaces";
import { samePlace } from "./taskKeys";
import { fullTree } from "./fullTree";
import { type ItemLevels, itemLevels, ownCard, toItem } from "./taskItems";
import { searchShowsPaths } from "./screenLists";
import type { TaskRules } from "./TaskRules";
import { droppedSpan, type ResizeEdge, type SlottedTask, type StretchSpan, TimelineSpans } from "./TimelineSpans";
import { placesInGap, takesDrop } from "./drops";
import { originOf } from "./projectsLift";
import type { Clock, SettingsStore } from "./ports";
import { ProjectIndex, projectTreeOf } from "./projects";
import type { DropTo, FoundAsk, FoundPlace, FunnelView, ProjectFilter, ProjectNote, ProjectRef, ProjectsNodeId, ProjectsScreenState, ProjectsView } from "./contracts";
import { ProjectTree } from "../domain/ProjectTree";
import { chosenNode, filterNode, nodeHeader, panelRows, projectHistory, PROJECTS_WORDS, projectNodeOf, projectOfNode, projectsView, subprojectsOn } from "./projectsScreen";
import { filterTest, hasSubprojects, noteProject, type TaskTest } from "./projectFilter";
import { topicFound, topicNode, topicShows } from "./topicFilter";
import { firstViewOf, viewChoice } from "./viewModes";
import { panelReason } from "./projectsCarry";
import { funnelPlaceOf } from "./screenPlaces";
import { entryPlaces } from "./placeChoices";
import { type FunnelModel, funnelModel } from "./funnelModel";
import type { ListedTasks } from "./assistant/tasks";
import type { PlusChoice, ViewChoice, ViewMode } from "./contracts";

/** The file as one read sees it: normalized for `today`, the day beginning at `boundary`; `text` as the file holds it. */
export interface Snapshot {
	readonly text: string;
	readonly doc: TaskDocument;
	readonly today: LocalDate;
	readonly boundary: DayBoundary;
}

/**
 * An answer that may need the file: whether it reads it (`reads`), tidies it for today first (`tidies`, a write that is no
 * step), and what it answers without one (`missing`; none: the call fails with TasksFileMissingError). The service and the
 * door ask it alike: tidy when it says, read when it says, then `answer` over what they read (null when it reads nothing).
 */
export interface Read<R> {
	readonly reads: boolean;
	readonly tidies?: boolean;
	readonly missing?: () => R;
	answer(s: Snapshot | null): R;
}

/**
 * What the reads know of projects besides the file they read: the tree of the file read last (for a menu, which reads
 * none), and what this device keeps of the Projects screen.
 */
export interface ProjectSource {
	tree(): ProjectTree;
	screen(): ProjectsScreenState;
}

const NO_PROJECT_SOURCE: ProjectSource = { tree: () => ProjectTree.EMPTY, screen: () => ({}) };

/** The notes that were projects, which the one move to projects attaches: a host's `Projects` port. */
export type LegacyNotes = () => readonly ProjectNote[];

/** A list's sections with a heading or tasks, in file order; an empty one is a heading over no task. */
function sectionsOf(doc: TaskDocument, list: GroupedList): readonly ListSection[] {
	return doc
		.groups(list)
		.filter((g) => g.heading || g.entries.length > 0)
		.map((g) => ({ id: g.name === null || g.id === null ? NO_SECTION_ID : g.id, name: g.name, empty: g.name !== null && g.entries.length === 0 }));
}

/** The lists of open tasks, in the order the funnel walks them before it sorts them by place. */
const OPEN_ORDER: readonly SectionKey[] = ["inbox", "backlog", "now", "soon", "soonFar", "soonNear"];

/** The most names an unknown project's answer offers instead. */
const MOST_CANDIDATES = 5;
/** A name is a typo of a project's while this many letters apart, or one in four of a long name's. */
const MOST_TYPOS = 2;
const TYPO_SHARE = 4;

/** A found title's pieces after its labels' prefixes, one piece the search never finds. */
function prefixedParts(labels: readonly LabelLevel[], parts: readonly FoundPart[]): readonly FoundPart[] {
	const prefix = labelsPrefix(labels);
	return prefix === "" ? parts : [{ text: prefix, match: false }, ...parts];
}

/** The sections a search walks, in the order its results stand. */
const SEARCH_ORDER: readonly SectionKey[] = ["inbox", "backlog", "soon", "soonFar", "soonNear", "now", "done"];

interface RankedHit {
	readonly hit: SearchHit;
	readonly title: TextMatch | null;
	readonly description: TextMatch | null;
}

/** A match in the title before one only in the description, then the higher score; a sort keeps ties in file order. */
function byQuality(a: RankedHit, b: RankedHit): number {
	if ((a.title === null) !== (b.title === null)) return a.title ? -1 : 1;
	return (b.title ?? b.description)!.score - (a.title ?? a.description)!.score;
}

/** A task on the timeline as its rules read it; one without a slot has no place there. */
function slotted(item: TaskItem): SlottedTask {
	if (!item.slot) throw new Error("Task Calendar: the task has no slot on the timeline");
	return { slot: item.slot, open: item.open };
}

/**
 * Every answer the task service reads, synchronous: over the settings and the clock alone, or over a snapshot of the file.
 * The plugin's TaskServiceImpl reads the vault's file into a snapshot and asks these; the phone's door the text it is handed.
 */
export class TaskReads {
	constructor(
		private readonly rules: TaskRules,
		private readonly settings: SettingsStore,
		private readonly clock: Clock,
		private readonly source: ProjectSource = NO_PROJECT_SOURCE,
		/** The host draws Rows (`ViewAsk.rows`, Decision 176). */
		private readonly rows: boolean,
		/** The titles drawn carry the labels' prefixes; the phone's door leaves them out (the app shows titles as written). */
		private readonly labelPrefixes = true,
		/** The assistant serves a model for a task's menu (AI first step); none where left out (the phone's door). */
		private readonly assistant: () => boolean = () => false,
		/** Where Discuss in Claude opens Claude Code; null where none is offered (the phone's door); on Obsidian's phone it has no folder: only Copy prompt. */
		private readonly discussHost: () => DiscussHost | null = () => null,
	) {}

	/** The projects of the tree read last, in its order: the Project page and the quick entry's Project button. */
	projects(): readonly ProjectRef[] {
		return new ProjectIndex(this.source.tree()).known();
	}

	/** The Projects screen as this device shows it, or `node`'s by project; without a file, the tree's fixed rows alone. */
	projectsScreenRead(node?: ProjectsNodeId): Read<ProjectsView> {
		return { reads: true, tidies: true, missing: () => this.projectsScreen(null, node), answer: (s) => this.projectsScreen(s, node) };
	}

	projectsScreen(s: Snapshot | null, node?: ProjectsNodeId): ProjectsView {
		const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
		const levels = this.itemLevels(new ProjectIndex(tree), false);
		const today = s?.today ?? this.today();
		const boundary = s?.boundary ?? this.rules.moment().boundary;
		const found = topicFound(node, this.source.screen());
		return projectsView({
			doc: s?.doc ?? null,
			tree,
			today,
			boundary,
			state: this.source.screen(),
			item: (entry) => toItem(entry, today, levels, null, boundary),
			listName: (list) => this.listName(list),
			...(node !== undefined && { node }),
			...(found !== null && { shows: topicShows(found) }),
		});
	}

	/** The funnel's view as this device shows it; without a file, no filter and the panel's fixed rows. */
	funnelViewRead(wide: boolean): Read<FunnelView> {
		return { reads: true, tidies: true, missing: () => this.funnelView(null, wide), answer: (s) => this.funnelView(s, wide) };
	}

	funnelView(s: Snapshot | null, wide: boolean): FunnelView {
		const state = this.source.screen();
		const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
		const node = chosenNode(state, tree);
		const context = state.topic ? topicNode(state.topic, node) : node;
		const filter = context === null ? null : this.filterOf(context, tree, s?.doc ?? null, true);
		const closed = node !== null && nodeHeader(node, tree, s?.doc ?? null).closed;
		const view = viewChoice(state, { node: context, closed, wide, note: false, title: this.columnTitle, branches: hasSubprojects(node, tree, s?.doc ?? null), rows: this.rows, split: this.split() });
		const reason = panelReason(state);
		return {
			filter,
			view,
			panel: { rows: panelRows(tree, s?.doc ?? null, state), open: reason !== null, reason, docked: wide, dimCloses: reason === "button" && !wide, missing: s === null },
			plus: plusOf(view.mode, reason !== null),
			topRow: context !== null || view.mode !== "twoColumns",
			searchPaths: searchShowsPaths(context),
			place: funnelPlaceOf(state.place, this.split()),
		};
	}

	/**
	 * The main screen's view under `node` (null: no filter), whatever node the device chose, or with `note` a project
	 * note's block's: a screen drawn in its own context reads its view in it. Without a file, the unfiltered view.
	 */
	viewInRead(node: ProjectsNodeId | null, wide: boolean, note = false): Read<ViewChoice> {
		const view = (s: Snapshot | null, at: ProjectsNodeId | null) => {
			const tree = s ? projectTreeOf(s.doc) : ProjectTree.EMPTY;
			const closed = at !== null && nodeHeader(at, tree, s?.doc ?? null).closed;
			return viewChoice(this.source.screen(), { node: at, closed, wide, note, title: this.columnTitle, branches: hasSubprojects(at, tree, s?.doc ?? null), rows: this.rows, split: this.split() });
		};
		return { reads: true, tidies: true, missing: () => view(null, null), answer: (s) => view(s, node) };
	}

	/** The block at the end of the note at `path`: null for a note no project has, and without a file. */
	projectNoteViewRead(path: string, wide: boolean): Read<FunnelView | null> {
		return { reads: true, tidies: true, missing: () => null, answer: (s) => this.projectNoteView(s!, path, wide) };
	}

	projectNoteView(s: Snapshot, path: string, wide: boolean): FunnelView | null {
		const tree = projectTreeOf(s.doc);
		const name = noteProject(path, tree);
		if (name === null) return null;
		const node = projectNodeOf(name);
		const closed = nodeHeader(node, tree, s.doc).closed;
		const view = viewChoice(this.source.screen(), { node, closed, wide, note: true, title: this.columnTitle, branches: hasSubprojects(node, tree, s.doc), rows: this.rows, split: this.split() });
		return { filter: this.filterOf(node, tree, s.doc, false), view, panel: null, plus: plusOf(view.mode, false), topRow: false, searchPaths: searchShowsPaths(node), place: funnelPlaceOf(this.source.screen().place, this.split()) };
	}

	/** The view before the first read: the device's state alone (`firstViewOf`). */
	firstView(wide: boolean, note: boolean): ViewChoice {
		const state = this.source.screen();
		return firstViewOf(state, wide, note, this.columnTitle, hasSubprojects(state.selected, this.source.tree(), null), this.rows, this.split());
	}

	/** The device's Subprojects setting (`subprojectsOn`): what every filtered read and write goes by. */
	subprojects(): boolean {
		return subprojectsOn(this.source.screen());
	}

	/** Whether `filter` hides `item`'s task from the screen: a subtask goes by its top task. */
	filterHidesRead(item: TaskItem, filter: ProjectsNodeId | null): Read<boolean> {
		return { reads: filter !== null, tidies: true, missing: () => false, answer: (s) => (s ? this.filterHides(s, item, filter) : false) };
	}

	/** Where a found task is shown in `at`'s view (`TaskService.foundAt`). */
	foundAtRead(item: TaskItem, at: FoundAsk): Read<FoundPlace> {
		return { reads: true, tidies: true, answer: (s) => this.foundAt(s!, item, at) };
	}

	foundAt(s: Snapshot, item: TaskItem, at: FoundAsk): FoundPlace {
		const screen = this.screenOf(s, item);
		const tree = projectTreeOf(s.doc);
		const closed = at.node !== null && nodeHeader(at.node, tree, s.doc).closed;
		const view = viewChoice(this.source.screen(), { node: at.node, closed, wide: at.wide, note: at.note, title: this.columnTitle, branches: hasSubprojects(at.node, tree, s.doc), rows: this.rows, split: this.split() });
		if (screen.kind === "list" && screen.list === "done" && !view.ribbon) return { kind: "full" };
		return { kind: "screen", screen, clearsFilter: this.filterHides(s, item, at.node) };
	}

	filterHides({ doc }: Snapshot, item: TaskItem, filter: ProjectsNodeId | null): boolean {
		const shows = this.shownTest(filter, doc);
		const entry = this.rules.named(doc, item.key) ?? doc.find(item.key.section, item.key.index, item.key.path);
		if (shows === null || !entry) return false;
		const top = entry.path.length === 0 ? entry : doc.find(entry.section, entry.index, []);
		return top !== undefined && !shows(top);
	}

	/**
	 * Which tasks at the top of their trees `filter` lets through, each with its whole tree: the node's (`filterTest`), and
	 * under a topic's context only the trees holding a task of the topic (`topicShows`), both at once; null: every one.
	 */
	shownTest(filter: ProjectsNodeId | null | undefined, doc: TaskDocument): TaskTest | null {
		const tree = projectTreeOf(doc);
		const node = filterNode(filter, tree);
		const found = topicFound(filter, this.source.screen());
		const byNode = node === null ? null : filterTest(node, tree, doc, this.subprojects());
		const byTopic = found === null ? null : topicShows(found);
		if (byNode === null || byTopic === null) return byNode ?? byTopic;
		return (entry) => byNode(entry) && byTopic(entry);
	}

	private filterOf(node: ProjectsNodeId, tree: ProjectTree, doc: TaskDocument | null, clearable: boolean): ProjectFilter {
		const { title, menu, project } = nodeHeader(node, tree, doc);
		const topic = topicFound(node, this.source.screen()) === null ? null : this.source.screen().topic!;
		return { node, title: topic?.text ?? title, menu: topic ? null : menu, clearable, project, emptyLabel: PROJECTS_WORDS.noTasks };
	}

	labelLevels(): readonly LabelLevel[] {
		return usableLabels(this.settings.get().labels);
	}

	draftMarks(labels: readonly string[]): DraftMarks {
		return draftMarksOf(labels, this.labelLevels());
	}

	isBlank(text: string): boolean {
		return this.rules.isBlank(text);
	}

	/** The screen of `date`, under `filter`: the file tidied for today first; without a file, the empty screen. */
	screenRead(date: LocalDate, filter?: ProjectsNodeId | null): Read<ScreenView> {
		return { reads: true, tidies: true, missing: () => this.missingScreen(date), answer: (s) => this.screen(s!, date, filter) };
	}

	/** The screen of `date`, only the tasks `filter` lets through (`TaskService.screen`). */
	screen(s: Snapshot, date: LocalDate, filter?: ProjectsNodeId | null): ScreenView {
		const { doc, today, boundary } = s;
		const { shows, item } = this.filtered(s, filter);
		const shown = (entries: readonly TaskEntry[]) => entries.filter(shows).map(item);
		const day = { date, list: shown(dayList(doc, date, today, boundary)), slotted: shown(slottedOn(doc, date, boundary)) };
		const sections = this.listSections(s);
		const parts = doc.soonSplit() ? { soonFar: shown(soonWithoutDate(doc, "soonFar")), soonNear: shown(soonWithoutDate(doc, "soonNear")) } : {};
		const view = { soon: shown(soonWithoutDate(doc)), ...parts, inbox: shown(inboxList(doc)), backlog: shown(backlogList(doc)) };
		return {
			day,
			...view,
			done: shown(doc.tasks("done")),
			sections,
			offer: this.offerOf(s, date, sections),
			missing: false,
			calendars: true,
			projectTree: new ProjectIndex(projectTreeOf(doc)).known(),
			titleDrops: this.titleDrops(date),
		};
	}

	/**
	 * What a drop on each column's title means: into its list; a day without sections, its end. A Soon the screen does not
	 * draw (a part while Soon is whole, Soon while it is split) means the Soon drawn in its place: Soon, or the near part.
	 */
	private titleDrops(date: LocalDate): Readonly<Record<DropColumn, DropTo>> {
		const title = (list: GroupedList, day: LocalDate | null): DropTo => ({ kind: "title", list, date: day });
		const day = this.columnSections("day", date);
		const split = this.split();
		return {
			day: day ? title(day.list, day.date) : { kind: "list", column: "day", before: null },
			soon: title(split ? "soonNear" : "soon", null),
			soonFar: title(split ? "soonFar" : "soon", null),
			soonNear: title(split ? "soonNear" : "soon", null),
			inbox: title("inbox", null),
			backlog: title("backlog", null),
		};
	}

	/** The screen without a tasks file: nothing in any list, and no calendars beside nothing. */
	missingScreen(date: LocalDate): ScreenView {
		const parts = this.split() ? { soonFar: [], soonNear: [] } : {};
		const none = { inbox: [], backlog: [], soon: [], ...parts, now: [] };
		return {
			day: { date, list: [], slotted: [] },
			soon: [],
			...parts,
			inbox: [],
			backlog: [],
			done: [],
			sections: none,
			offer: { lists: none, ungrouped: this.settings.get().groups.ungrouped },
			missing: true,
			calendars: false,
			projectTree: [],
			titleDrops: this.titleDrops(date),
		};
	}

	/** The day's list and timeline, only the tasks `filter` lets through: `screen(s, date, filter).day`. */
	dayView(s: Snapshot, date: LocalDate, filter?: ProjectsNodeId | null): DayView {
		return this.screen(s, date, filter).day;
	}

	/** Every task of each list, each with its subtasks, Today's and Soon's columns as `screen` draws them on today but for the tasks put off (Decide later), and today, the file tidied first: what the assistant reads. No file: everything empty. */
	listedRead(): Read<ListedTasks> {
		const lists = (of: (key: SectionKey) => readonly TaskItem[]) => Object.fromEntries(this.searchOrder().map((key) => [key, of(key)])) as PerSection<readonly TaskItem[]>;
		return {
			reads: true,
			tidies: true,
			missing: () => ({ today: this.today(), lists: lists(() => []), columns: { today: [], soon: [] } }),
			answer: (s) => {
				const item = this.itemOf(s!.today, s!.doc);
				const screen = this.screen(s!, s!.today);
				const columns = { today: [...screen.day.list.filter((task) => task.decideLater === null), ...screen.day.slotted], soon: [...screen.soon, ...(screen.soonFar ?? []), ...(screen.soonNear ?? [])] };
				return { today: s!.today, lists: lists((key) => s!.doc.tasks(key).map(item)), columns };
			},
		};
	}

	/** Soon's tasks without a date; split, the far part's then the near part's. */
	soonWithoutDateView({ doc, today }: Snapshot): readonly TaskItem[] {
		const parts: readonly ("soonFar" | "soonNear")[] = doc.soonSplit() ? ["soonFar", "soonNear"] : [];
		return [...soonWithoutDate(doc), ...parts.flatMap((part) => soonWithoutDate(doc, part).filter((e) => e.section === part))].map(this.itemOf(today, doc));
	}

	inboxView({ doc, today }: Snapshot): readonly TaskItem[] {
		return inboxList(doc).map(this.itemOf(today, doc));
	}

	backlogView({ doc, today }: Snapshot): readonly TaskItem[] {
		return backlogList(doc).map(this.itemOf(today, doc));
	}

	doneView({ doc, today }: Snapshot): readonly TaskItem[] {
		return doc.tasks("done").map(this.itemOf(today, doc));
	}

	sectionOffer(s: Snapshot, date: LocalDate): SectionOffer {
		return this.screen(s, date).offer;
	}

	/** The sections the menus offer on the screen. */
	private offerOf({ doc, today, boundary }: Snapshot, date: LocalDate, sections: PerList<readonly ListSection[]>): SectionOffer {
		const { presets, ungrouped } = this.settings.get().groups;
		const parts: readonly SoonPart[] = doc.soonSplit() ? ["soonFar", "soonNear"] : [];
		const shown = [...dayList(doc, date, today, boundary), ...soonWithoutDate(doc), ...parts.flatMap((part) => soonWithoutDate(doc, part)), ...inboxList(doc), ...backlogList(doc)].filter((entry) => entry.task.decideLater === null);
		const names = (list: GroupedList) => offeredNames(shownSections(shown.filter((entry) => entry.section === list).map((entry) => entry.group), sections[list] ?? []), presets, ungrouped);
		const partNames = Object.fromEntries(parts.map((part) => [part, names(part)]));
		return { lists: { now: names("now"), soon: names("soon"), ...partNames, inbox: names("inbox"), backlog: names("backlog") }, ungrouped };
	}

	/** Each list's sections; Soon's parts' only while it is split. */
	listSections({ doc }: Snapshot): PerList<readonly ListSection[]> {
		const lists = GROUPED_LISTS.filter((list) => doc.soonSplit() || (list !== "soonFar" && list !== "soonNear"));
		return Object.fromEntries(lists.map((list) => [list, sectionsOf(doc, list)])) as PerList<readonly ListSection[]>;
	}

	/** The lists a search walks and the assistant reads: Soon's parts only while it is split. */
	private searchOrder(): readonly SectionKey[] {
		return this.split() ? SEARCH_ORDER : SEARCH_ORDER.filter((key) => key !== "soonFar" && key !== "soonNear");
	}

	/** A query that finds nothing reads no file. */
	searchRead(query: string): Read<readonly SearchGroup[]> {
		return { reads: FuzzyQuery.of(query) !== null, answer: (s) => this.search(s, query) };
	}

	/** Every task the query finds, each with its project's path. */
	search(s: Snapshot | null, query: string): readonly SearchGroup[] {
		const fuzzy = FuzzyQuery.of(query);
		if (!fuzzy || !s) return [];
		const { doc, today } = s;
		const item = this.itemOf(today, doc);
		const ranked: RankedHit[] = [];
		const visit = (entry: TaskEntry): void => {
			const titleText = plainText(entry.task.text);
			const title = fuzzy.match(titleText);
			const markdown = descriptionMarkdown(entry);
			const descriptionText = markdown === null ? "" : plainDescription(markdown);
			const description = descriptionText === "" ? null : fuzzy.matchWords(descriptionText);
			const found = item(entry);
			const named = entry.path.length > 0 ? [] : found.projects.map((p) => ({ text: p.name, match: fuzzy.matchWords(p.name) }));
			const hitProject = named.find((p) => p.match !== null) ?? null;
			const projectText = hitProject?.text ?? "";
			const project = hitProject?.match ?? null;
			if (title || description || project) {
				const hit: SearchHit = {
					item: { ...found, card: ownCard(found) },
					title: title ? prefixedParts(found.labels, matchParts(titleText, title.found)) : [],
					project: project ? matchParts(projectText, project.found) : null,
					projectPath: found.project?.path ?? null,
					description: description ? snippetParts(descriptionText, description.found) : null,
				};
				ranked.push({ hit, title, description: description ?? project });
			}
			for (const sub of entry.subtasks) if (isOpen(sub.task.status)) visit(sub);
		};
		const groups: SearchGroup[] = [];
		for (const list of SEARCH_ORDER) {
			ranked.length = 0;
			for (const entry of doc.tasks(list)) visit(entry);
			if (ranked.length > 0) groups.push({ list, hits: ranked.sort(byQuality).map((r) => r.hit) });
		}
		return groups;
	}

	screenOf({ doc, today, boundary }: Snapshot, item: TaskItem): TaskScreen {
		const top = item.isSubtask ? doc.find(item.key.section, item.key.index, []) : undefined;
		return top ? taskScreen(top.section, dayOfTask(top.section, top.task, today, boundary)) : taskScreen(item.list, item.day);
	}

	findIn(items: readonly TaskItem[], key: TaskKey): TaskItem | null {
		for (const item of items) {
			if (key.id !== undefined && item.id !== undefined ? item.id === key.id : samePlace(item.key, key)) return item;
			const inner = this.findIn(item.subtasks, key);
			if (inner) return inner;
		}
		return null;
	}

	find({ doc, today }: Snapshot, key: TaskKey, text: string): TaskItem | null {
		const named = this.rules.named(doc, key);
		if (named !== undefined) return named ? this.itemAt(doc, named, today) : null;
		const atPlace = doc.find(key.section, key.index, key.path);
		const alike = flatten(doc.allTasks()).filter((entry) => entry.raw === key.raw);
		const entry = atPlace?.raw === key.raw ? atPlace : alike.length === 1 ? alike[0] : atPlace?.task.text === text ? atPlace : undefined;
		return entry ? this.itemAt(doc, entry, today) : null;
	}

	/** The tasks the keys name as the file has them, in their order; throws StaleTaskError when one is gone. */
	itemsAt({ doc, today, boundary }: Snapshot, keys: readonly TaskKey[]): readonly TaskItem[] {
		const levels = this.itemLevels(new ProjectIndex(projectTreeOf(doc)));
		return keys.map((key) => {
			const entry = this.rules.entryOf(doc, key);
			const parent = entry.path.length > 0 ? (doc.find(entry.section, entry.index, entry.path.slice(0, -1)) ?? null) : null;
			return toItem(entry, today, levels, parent, boundary, null, wholeTaskOf(doc, entry));
		});
	}

	/** The task at `place` in `doc` as the UI sees it, with the task it sits under; null when none stands there. */
	itemAt(doc: TaskDocument, place: Pick<TaskKey, "section" | "index" | "path">, today: LocalDate): TaskItem | null {
		const entry = doc.find(place.section, place.index, place.path);
		if (!entry) return null;
		const parent = place.path.length > 0 ? (doc.find(place.section, place.index, place.path.slice(0, -1)) ?? null) : null;
		return toItem(entry, today, this.itemLevels(new ProjectIndex(projectTreeOf(doc))), parent, this.rules.moment().boundary, null, wholeTaskOf(doc, entry));
	}

	/** The task's line in the file once tidied for today, from 0. */
	lineOfRead(key: TaskKey): Read<number> {
		return { reads: true, tidies: true, answer: (s) => this.lineOf(s!.text, key) };
	}

	/** Where the task stands in `text` as it is, untidied: the line its id has there (`TaskService.storedLine`). */
	storedLine(item: TaskItem, text: string): StoredLine | null {
		const doc = this.rules.parse(text);
		const entry = flatten(doc.allTasks()).find((e) => e.id === item.id);
		return entry ? { section: entry.section, line: doc.lineOf(entry), raw: entry.raw } : null;
	}

	/** The task's line in the file as it stands, unnormalized, from 0. */
	lineOf(text: string, key: TaskKey): number {
		const doc = this.rules.parse(text);
		return doc.lineOf(this.rules.entryOf(doc, key));
	}

	placementOf(item: TaskItem): Placement {
		if (item.dueDate === this.today()) return { kind: "now" };
		if (item.dueDate !== null) return { kind: "date", date: item.dueDate };
		if (item.key.section === "inbox" || item.key.section === "backlog") return { kind: item.key.section };
		return isSoon(item.key.section) ? { kind: item.key.section } : { kind: "now" };
	}

	dayColumn(date: LocalDate): DayColumn {
		return dayColumn(date, this.today(), this.split() ? "soonNear" : "soon");
	}

	columnSections(column: DropColumn, date: LocalDate): ColumnSections | null {
		if (column !== "day") return { list: column, date: null };
		const { list, date: day, sections } = this.dayColumn(date);
		return sections ? { list, date: day } : null;
	}

	placementOfDay(date: LocalDate): Placement {
		return placementOfDay(date, this.today());
	}

	placementOfColumn(column: DropColumn, date: LocalDate): Placement {
		return column === "day" ? this.placementOfDay(date) : { kind: column };
	}

	/** The list `column` of `screen` draws: its tasks as the screen read them, in the sections it shows on the screen's day. */
	columnView(screen: ColumnSource, column: DropColumn): ColumnList {
		const sections = this.columnSections(column, screen.day.date);
		const items = column === "day" ? screen.day.list : (screen[column] ?? []);
		return { sections, ...listView(items, sections !== null, sections ? (screen.sections[sections.list] ?? []) : [], this.settings.get().groups.ungrouped) };
	}

	/** Where Max sees the task, a subtask's its task's (`placeOfTask`), as the screens and By project's stage mark say it. */
	placeOf({ doc, today, boundary }: Snapshot, item: TaskItem): TaskPlace {
		const top = item.isSubtask ? doc.find(item.key.section, item.key.index, []) : undefined;
		if (top) return placeOfTask(top.section, top.task, isOpen(top.task.status), today, boundary);
		return placeOfTask(item.list, item, item.open, today, boundary);
	}

	/** A block of `day`'s timeline rides the now line. */
	ridesNow(item: TaskItem, day: LocalDate): boolean {
		return this.timeline().ridesNow(slotted(item), day);
	}

	/**
	 * The node of the project `name` names; none with the closest names: those the search's match finds, best first, then
	 * those a typo or two apart (`lettersApart`), nearest first.
	 */
	projectNodeNamed({ doc }: Snapshot, name: string): ProjectNodeMatch {
		const tree = projectTreeOf(doc);
		const found = tree.find(name);
		if (found) return { node: projectNodeOf(found.node.name), candidates: [] };
		const query = FuzzyQuery.of(name);
		const names = tree.all().map((p) => p.node.name);
		const matched = query === null ? [] : names.map((n) => ({ name: n, match: query.match(n) })).filter((s) => s.match !== null);
		const fuzzy = matched.sort((a, b) => b.match!.score - a.match!.score).map((s) => s.name);
		const typos = names
			.map((n) => ({ name: n, apart: lettersApart(name, n) }))
			.filter((t) => t.apart <= Math.max(MOST_TYPOS, Math.floor(name.length / TYPO_SHARE)) && !fuzzy.includes(t.name))
			.sort((a, b) => a.apart - b.apart)
			.map((t) => t.name);
		return { node: null, candidates: [...fuzzy, ...typos].slice(0, MOST_CANDIDATES) };
	}

	/** Every open task once, under `filter`, in the funnel's order, each with its place. */
	openTasksRead(filter?: ProjectsNodeId | null): Read<readonly PlacedTask[]> {
		return { reads: true, tidies: true, missing: () => [], answer: (s) => this.openTasks(s!, filter) };
	}

	openTasks(s: Snapshot, filter?: ProjectsNodeId | null): readonly PlacedTask[] {
		const { doc, today, boundary } = s;
		const { shows, item } = this.filtered(s, filter);
		const open = OPEN_ORDER.flatMap((list) => doc.tasks(list)).filter((entry) => isOpen(entry.task.status) && shows(entry));
		const placed = open.map((entry) => ({ item: item(entry), place: placeOfTask(entry.section, entry.task, true, today, boundary) }));
		return placed.map((p, i) => ({ p, i, rank: funnelRank(p.place) })).sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : a.i - b.i)).map(({ p }) => p);
	}

	/** A live project's closed tasks By project; none for a done project or a name the tree lacks. */
	projectHistoryRead(node: ProjectsNodeId): Read<readonly ProjectsSection[]> {
		return { reads: true, tidies: true, missing: () => [], answer: (s) => this.projectHistory(s!, node) };
	}

	projectHistory(s: Snapshot, node: ProjectsNodeId): readonly ProjectsSection[] {
		const { doc, today, boundary } = s;
		const tree = projectTreeOf(doc);
		const levels = this.itemLevels(new ProjectIndex(tree), false);
		return projectHistory({ doc, tree, today, boundary, state: this.source.screen(), item: (entry) => toItem(entry, today, levels, null, boundary), listName: (list) => this.listName(list), node }, node);
	}

	/** Soon is split in two parts. */
	private split(): boolean {
		return this.settings.get().soonSplit;
	}

	soonPart(item: TaskItem): SoonPart | null {
		return item.list === "soonFar" || item.list === "soonNear" ? item.list : null;
	}

	/** The funnel as the screens draw it under the settings (`TaskService.funnel`). */
	funnel(): FunnelModel {
		return funnelModel(this.settings.get());
	}

	/** A funnel list's column title: its name; the day's list draws the day's own. */
	private readonly columnTitle = (list: DropColumn): string | null => (list === "day" ? null : this.listName(list));

	listName(list: SectionKey): string {
		return this.settings.get().sections[list];
	}

	placementTitle(placement: Placement): string {
		return placement.kind === "date" ? dayMonth(placement.date) : this.listName(placement.kind);
	}

	dayOfPlacement(placement: Placement): LocalDate | null {
		return dayOfPlacement(placement, this.today());
	}

	menu(item: TaskItem, from: MenuFrom, screen: MenuScreen): TaskMenuModel<TaskMenuActionId> {
		const offer = menuOffer([from], screen, (column, date) => this.columnSections(column, date));
		return oneTaskMenu(item, screen.today, this.labelLevels(), offer, from, this.projectChoices(screen), this.placementOf(item), entryPlaces(this.split()), this.assistant(), this.handoffs([item], screen.today));
	}

	bulkMenu(picked: readonly PickedTask[], screen: MenuScreen): TaskMenuModel<BulkActionId> {
		const offer = menuOffer(picked.map((p) => p.from), screen, (column, date) => this.columnSections(column, date));
		return bulkMenuOf(picked.map((p) => p.item), screen.today, this.labelLevels(), offer, this.projectChoices(screen), picked.map((p) => p.from), picked.map((p) => this.placementOf(p.item)), entryPlaces(this.split()), this.handoffs(picked.map((p) => p.item), screen.today));
	}

	/** A menu's hand-offs to Claude for its own tasks (a folded card's whole task), their places named as Max sees them. */
	private handoffs(items: readonly TaskItem[], today: LocalDate): readonly MenuHandoff[] {
		return menuHandoffs(items, { placement: (item) => this.placementOf(item), listName: (list) => this.listName(list), today }, this.discussHost());
	}

	carried(lifted: TaskKey, picked: readonly TaskKey[]): readonly TaskKey[] {
		return carriedWith(lifted, picked);
	}

	fullTree(item: TaskItem): FullTree {
		return fullTree(item);
	}

	shownSpan(item: TaskItem, day: LocalDate): DaySpan {
		return this.timeline().shown(slotted(item), day);
	}

	dropSpan(item: TaskItem | null, from: DropOrigin, start: number): DaySpan {
		return droppedSpan(start, from === "timeline" ? (item?.durationMin ?? null) : null);
	}

	newSlot(day: LocalDate, start: number): Slot {
		return this.rules.moment().boundary.slotAt(day, droppedSpan(start, null).start, null);
	}

	stretch(item: TaskItem, day: LocalDate, edge: ResizeEdge, minute: number): StretchSpan {
		return this.timeline().stretched(slotted(item), day, edge, minute);
	}

	resizedSlot(item: TaskItem, day: LocalDate, edge: ResizeEdge, minute: number, minDurationMin: number): Slot | null {
		return this.timeline().resized(slotted(item), day, edge, minute, minDurationMin);
	}

	/** Whether `to` takes the tasks carried from `origins` (`takesDrop`); a place under a task reads that task. */
	takesRead(origins: readonly DropOrigin[], to: DropTo): Read<boolean> {
		return { reads: to.kind === "nest", missing: () => false, answer: (s) => this.takes(s, origins, to) };
	}

	takes(s: Snapshot | null, origins: readonly DropOrigin[], to: DropTo): boolean {
		return takesDrop(origins, to, (parent) => (s ? this.originAt(s.doc, parent) : null));
	}

	/** Whether `column` on `day` opens a gap for every task carried from `origins` (`placesInGap`). */
	opensGaps(origins: readonly DropOrigin[], column: DropColumn, day: LocalDate): boolean {
		const grouped = this.columnSections(column, day) !== null;
		return origins.every((from) => placesInGap(column, from, grouped));
	}

	/** Every task of the file, its subtasks at every depth, as `screen` under `filter` draws it, by its id. */
	itemsRead(filter: ProjectsNodeId | null): Read<ReadonlyMap<string, TaskItem>> {
		return { reads: true, missing: () => new Map(), answer: (s) => this.itemsById(s!, filter) };
	}

	private itemsById(s: Snapshot, filter: ProjectsNodeId | null): ReadonlyMap<string, TaskItem> {
		const { item } = this.filtered(s, filter);
		const byId = new Map<string, TaskItem>();
		const visit = (found: TaskItem): void => {
			byId.set(found.id, found);
			found.allSubtasks.forEach(visit);
		};
		for (const list of SEARCH_ORDER) s.doc.tasks(list).forEach((entry) => visit(item(entry)));
		return byId;
	}

	private originAt(doc: TaskDocument, key: TaskKey): DropFrom | null {
		const entry = this.rules.found(doc, key);
		return entry ? originOf({ list: entry.section, slot: entry.task.slot, dueDate: entry.task.dueDate }) : null;
	}

	/** The timeline's rules by the clock and the day's boundary now. */
	timeline(): TimelineSpans {
		return new TimelineSpans(this.rules.moment().boundary, this.clock.now());
	}

	/**
	 * What a read under `filter` shows (`TaskService.screen`'s filter): which tasks the node lets through, a subtask with its
	 * task, and how each is drawn, without the folder mark under a project.
	 */
	private filtered({ doc, today }: Snapshot, filter?: ProjectsNodeId | null): { readonly shows: (entry: TaskEntry) => boolean; readonly item: (entry: TaskEntry) => TaskItem } {
		const node = filterNode(filter, projectTreeOf(doc));
		const shows = this.shownTest(filter, doc) ?? (() => true);
		return { shows, item: this.itemOf(today, doc, node === null || projectOfNode(node) === null) };
	}

	/** The item of a task of `doc`, its subtasks below it, its projects as `doc`'s tree has them; `mark`, the card shows the folder mark. */
	private itemOf(today: LocalDate, doc: TaskDocument, mark = true): (entry: TaskEntry) => TaskItem {
		const levels = this.itemLevels(new ProjectIndex(projectTreeOf(doc)), mark);
		const { boundary } = this.rules.moment();
		return (entry) => toItem(entry, today, levels, null, boundary, null, wholeTaskOf(doc, entry));
	}

	private itemLevels(index: ProjectIndex, mark = true): ItemLevels {
		const settings = this.settings.get();
		return itemLevels(usableLabels(settings.labels), (name) => index.refOf(name, mark)!, this.labelPrefixes);
	}

	/** The projects the Project page offers, each with its depth: the screen's when it gives them, else the tree read last. */
	private projectChoices(screen?: MenuScreen): readonly { readonly project: ProjectRef; readonly depth: number }[] {
		const known = screen?.projects ?? new ProjectIndex(this.source.tree()).known();
		return known.map((project) => ({ project, depth: project.path.length - 1 }));
	}

	today(): LocalDate {
		return this.rules.today();
	}
}

/** What the plus does in `mode`, the panel showing or not (`PlusChoice`). */
function plusOf(mode: ViewMode, panel: boolean): PlusChoice {
	if (mode !== "byProject") return { tap: "newTask", list: "funnel", tree: panel };
	return { tap: "inPlace", list: panel ? null : "projects", tree: panel };
}
