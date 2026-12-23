import type { GroupName } from "../domain/Task";
import { DECIDE_LATER_GROUP, drawnGroup } from "../domain/decideLater";
import { DEFAULT_SETTINGS } from "../settings";
import type { ListSection, PerList, TaskItem } from "./contracts";

/** A task of a list at its depth: 0 for a task, one more for each task above a subtask. */
export interface ListRow {
	readonly item: TaskItem;
	readonly level: number;
}

/** What a group of a list is: a section of the file, the tasks outside any, or the tasks put off to the day, always last. */
export type ListGroupKind = "section" | "none" | "decideLater";

/** The tasks of one section of a list, in file order. */
export interface ListGroup {
	readonly kind: ListGroupKind;
	/** What its header reads: the section's name, the settings' word for the tasks outside any, Decide later. */
	readonly title: string;
	/** Its section's `ListSection.id`: who it is through a rename; the same for the section in every group that draws it. */
	readonly id: string;
	/** The section's name; null outside any; Decide later's is one no section can have (`DECIDE_LATER_GROUP`). */
	readonly name: GroupName;
	readonly items: readonly TaskItem[];
	/** The rows its column draws: each task, then its open subtasks a level deeper, unless they are folded away. */
	readonly rows: readonly ListRow[];
	/** A section with no task: its header stands over the No tasks plate. No section is never empty. */
	readonly empty: boolean;
	/**
	 * What its header's menu offers, the section it names: a section is renamed or removed; No section and Decide later have no menu (null).
	 */
	readonly menu: { readonly section: string; readonly rename: boolean; readonly remove: boolean } | null;
	/** It draws a header: a section of a list that shows them; Decide later always does, and turns on no other's. */
	readonly header: boolean;
	/** A long press lifts its header to move it among the list's sections, No section too: any header but Decide later's. */
	readonly reorder: boolean;
}

function rowsOf(items: readonly TaskItem[], level = 0): ListRow[] {
	return items.flatMap((item) => [{ item, level }, ...(item.collapsed ? [] : rowsOf(item.subtasks, level + 1))]);
}

/** The id of No section, in every list: there is one in each. */
export const NO_SECTION_ID = "none";

/** A section's id among the list's sections by its name; one the list does not hold as read is known by its name alone. */
export function sectionId(name: GroupName, sections: readonly ListSection[]): string {
	if (name === null) return NO_SECTION_ID;
	return sections.find((s) => s.name === name)?.id ?? `section:${name}`;
}

/** The id of the Decide later section, in every list. */
export const DECIDE_LATER_ID = "decideLater";

/** The word on the Decide later section's header. */
export const DECIDE_LATER_TITLE = "Decide later";

function groupOf(name: GroupName, items: readonly TaskItem[], header = true, id = sectionId(name, []), ungrouped = DEFAULT_SETTINGS.groups.ungrouped): ListGroup {
	const section = name !== null;
	return { id, kind: section ? "section" : "none", title: name ?? ungrouped, name, items, rows: rowsOf(items), empty: section && items.length === 0, menu: section ? { section: name, rename: true, remove: true } : null, header, reorder: header };
}

/** The tasks put off to the day, in a section of their own. */
function decideLaterGroup(items: readonly TaskItem[]): ListGroup {
	return { id: DECIDE_LATER_ID, kind: "decideLater", title: DECIDE_LATER_TITLE, name: DECIDE_LATER_GROUP, items, rows: rowsOf(items), empty: false, menu: null, header: true, reorder: false };
}

/**
 * A list as its column draws it: its sections, and whether they show headers. A group with no items is an empty section,
 * drawn as its heading over the No tasks plate (empty sections spec §5.2).
 */
export interface ListView {
	/**
	 * Once the column shows a section, an empty one or Decide later too; the tasks outside any alone need none (sections
	 * spec §5.1). For a reader with one flag for every header: which headers are drawn is each group's own `header`.
	 */
	readonly showsHeaders: boolean;
	readonly groups: readonly ListGroup[];
}

/**
 * The tasks of a list in its sections. A list that shows sections has each section's tasks where the section first shows (a
 * later day's column lists Now's tasks before Soon's, and a section's tasks gather where it first shows), and its list's
 * empty sections, each right after the last group drawn that stands above it in the file (`sections`, in file order;
 * empty sections spec §5). One that shows none: all its tasks outside any. The tasks put off stand last, in Decide later,
 * and the rest is drawn as if they were not there. `ungrouped`, the word for the tasks outside any section.
 */
export function listView(items: readonly TaskItem[], sections: boolean, listSections: readonly ListSection[] = [], ungrouped?: string): ListView {
	if (!sections) return { showsHeaders: false, groups: [groupOf(null, items, false, NO_SECTION_ID, ungrouped)] };
	const putOff = items.filter((item) => item.decideLater !== null);
	const groups = withEmptySections(byGroup(items.filter((item) => item.decideLater === null), listSections, ungrouped), listSections);
	const headers = groups.some((g) => g.name !== null);
	const own = groups.map((g) => ({ ...g, header: headers, reorder: headers }));
	return putOff.length === 0 ? { showsHeaders: headers, groups: own } : { showsHeaders: true, groups: [...own, decideLaterGroup(putOff)] };
}

function byGroup(items: readonly TaskItem[], sections: readonly ListSection[], ungrouped?: string): ListGroup[] {
	const groups: { name: GroupName; items: TaskItem[] }[] = [];
	for (const item of items) {
		const group = groups.find((g) => g.name === item.group);
		if (group) group.items.push(item);
		else groups.push({ name: item.group, items: [item] });
	}
	return groups.map((g) => groupOf(g.name, g.items, true, sectionId(g.name, sections), ungrouped));
}

export function withEmptySections(groups: readonly ListGroup[], sections: readonly ListSection[]): readonly ListGroup[] {
	const drawn = [...groups];
	sections.forEach((section, i) => {
		if (!section.empty || drawn.some((g) => g.name === section.name)) return;
		const above = new Set(sections.slice(0, i).map((s) => s.name));
		let at = 0;
		drawn.forEach((g, j) => {
			if (above.has(g.name)) at = j + 1;
		});
		drawn.splice(at, 0, groupOf(section.name, [], true, section.id));
	});
	return drawn;
}

/** The sections of tasks on a screen, in the order they show, with the list's empty sections where its column draws them. */
export function shownSections(groups: readonly GroupName[], sections: readonly ListSection[]): readonly GroupName[] {
	const shown = groups.reduce<ListGroup[]>((all, name) => (all.some((g) => g.name === name) ? all : [...all, groupOf(name, [])]), []);
	return withEmptySections(shown, sections).map((g) => g.name);
}

/**
 * Where in its list's sections a task can go: the menu of a card in a column that shows its list's sections has them
 * (`menuOffer`); a subtask, a done task, a timeline card, a stack's subtask and the whole screen none.
 */
export interface SectionChoice {
	/** The sections the list has, in its order, then the presets it lacks, in the settings' order. */
	readonly names: readonly string[];
	/** The first task's section; Decide later's name for a task put off, which is none of those offered. */
	readonly current: GroupName;
	/** The name of the tasks outside any section. */
	readonly ungrouped: string;
}

/**
 * The sections a task's menu offers in each list, read with the screen of a day: those the list's tasks on the screen stand
 * in, in the order they show (the day column first, then Soon, Inbox and Backlog), the list's empty sections where they
 * show, then the presets it lacks.
 */
export interface SectionOffer {
	readonly lists: PerList<readonly string[]>;
	/** The name of the tasks outside any section. */
	readonly ungrouped: string;
}

/** The sections of `groups` in their order, then the presets, trimmed; none twice, none blank, and the No section name none of them. */
export function offeredNames(groups: readonly GroupName[], presets: readonly string[], ungrouped: string): readonly string[] {
	const names = [...groups.flatMap((group) => (group === null ? [] : [group])), ...presets.map((preset) => preset.trim())];
	return [...new Set(names)].filter((name) => name !== "" && name !== ungrouped);
}

/** Where the tasks can go among their list's sections, the first one's current; none for a subtask, a done task, or tasks of two lists. */
export function sectionChoice(tasks: readonly TaskItem[], offer: SectionOffer): SectionChoice | null {
	const first = tasks[0];
	const list = first?.list;
	if (!first || list === "done" || tasks.some((task) => task.isSubtask || task.list !== list)) return null;
	return { names: offer.lists[list] ?? [], current: drawnGroup(first), ungrouped: offer.ungrouped };
}
