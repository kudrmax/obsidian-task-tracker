import { GROUPED_LISTS } from "./Lists";
import { DayBoundary } from "./DayBoundary";
import { addDays, daysBetween } from "./LocalDate";
import { isOpen, isSoon, type LocalDate, type SectionKey, type Slot, type Task } from "./Task";
import { hasOpenSubtask, presetPlace } from "./operations";
import { recurClosed } from "./recurrence";
import { flatten, type TaskDocument, type TaskEntry, ungroupedIndex } from "./TaskDocument";
import { wholeTaskFieldsOnly } from "./wholeTask";

/** A rewritten line can show another date or slot that was text before it: the rule runs again until nothing changes. */
function untilSettled(doc: TaskDocument, pass: (doc: TaskDocument) => TaskDocument): TaskDocument {
	for (;;) {
		const next = pass(doc);
		if (next === doc) return doc;
		doc = next;
	}
}

/**
 * A slot of a past day goes; a task left without a date keeps that day as its due date, for `pastDatesToToday`. A task
 * that repeats keeps its hours: its slot moves to today, the same time of day.
 */
function erasePastSlots(doc: TaskDocument, today: LocalDate, boundary: DayBoundary): TaskDocument {
	return untilSettled(doc, (d) => {
		const past = d.allTasks().filter((e) => isOpen(e.task.status) && e.task.slot !== null && boundary.dayOfSlot(e.task.slot) < today);
		return d.replaceAll(past.map((e) => [e, pastSlotSettled(e.task, e.task.slot!, today, boundary)] as const));
	});
}

function pastSlotSettled(task: Task, slot: Slot, today: LocalDate, boundary: DayBoundary): Task {
	const day = boundary.dayOfSlot(slot);
	if (task.repeat !== null) return { ...task, slot: { ...slot, date: addDays(slot.date, daysBetween(day, today)) } };
	return { ...task, slot: null, dueDate: task.dueDate ?? day };
}

/** What was left undone stays for today: a past due date becomes today's. */
function pastDatesToToday(doc: TaskDocument, today: LocalDate): TaskDocument {
	return untilSettled(doc, (d) => {
		const past = d.allTasks().filter((e) => isOpen(e.task.status) && e.task.dueDate !== null && e.task.dueDate < today);
		return d.replaceAll(past.map((e) => [e, { ...e.task, dueDate: today }] as const));
	});
}

/** The candidates go to the start of the tasks outside any section of `target`, in file order: the last one goes first. */
function gatherAtStart(
	doc: TaskDocument,
	target: SectionKey,
	candidate: (e: TaskEntry) => boolean,
): TaskDocument {
	if (!doc.hasSection(target)) return doc;
	for (;;) {
		const all = doc.allTasks();
		let i = all.length - 1;
		while (i >= 0 && (all[i].section === target || !candidate(all[i]))) i--;
		if (i < 0) return doc;
		const entry = all[i];
		doc = doc.moveEntry(entry, target, "start");
	}
}

function closedToDone(doc: TaskDocument): TaskDocument {
	return gatherAtStart(doc, "done", (e) => !isOpen(e.task.status));
}

/** An Inbox or Backlog task that got a due date or a slot has its day: it goes to Soon, and from there `dueToNow` takes today's on. */
function datedOutOfUndated(doc: TaskDocument): TaskDocument {
	const soon = doc.datedSoon();
	if (!doc.hasSection(soon)) return doc;
	for (;;) {
		const entry = [...doc.tasks("inbox"), ...doc.tasks("backlog")].find((e) => isOpen(e.task.status) && (e.task.dueDate !== null || e.task.slot !== null));
		if (!entry) return doc;
		doc = doc.moveEntry(entry, soon, "end");
	}
}

/**
 * Soon split: the tasks above both parts' headings belong to the near part and go there, each into the near part's
 * section of its own section's name (made as `intoGroup` makes one), the others to the start of No section in their order.
 */
function aboveIntoNear(doc: TaskDocument, presets: readonly string[]): TaskDocument {
	if (!doc.soonSplit() || !doc.hasSection("soonNear")) return doc;
	for (;;) {
		const entry = doc.tasks("soon").find((e) => e.group !== null);
		if (!entry?.group) return gatherAtStart(doc, "soonNear", (e) => e.section === "soon");
		doc = intoGroup(doc, entry, "soonNear", entry.group, presets);
	}
}

/**
 * A Soon task whose day has come goes to Now. One in a section keeps it: it joins the end of Now's section of that name,
 * made when Now has none (a preset in the presets' order, any other name last). The others go to the start of No section.
 */
function dueToNow(doc: TaskDocument, today: LocalDate, boundary: DayBoundary, presets: readonly string[]): TaskDocument {
	const came = (e: TaskEntry): boolean => {
		if (!isSoon(e.section) || !isOpen(e.task.status)) return false;
		const due = e.task.dueDate !== null && e.task.dueDate <= today;
		const slotted = e.task.slot !== null && boundary.dayOfSlot(e.task.slot) <= today;
		return due || slotted;
	};
	if (!doc.hasSection("now")) return doc;
	for (;;) {
		const entry = doc.soonKeys().flatMap((key) => doc.tasks(key)).find((e) => e.group !== null && came(e));
		if (!entry?.group) return gatherAtStart(doc, "now", came);
		doc = intoGroup(doc, entry, "now", entry.group, presets);
	}
}

/** The entry goes to the end of `list`'s section `name`, the section made first when the list has none. */
function intoGroup(doc: TaskDocument, entry: TaskEntry, list: SectionKey, name: string, presets: readonly string[]): TaskDocument {
	let index = doc.groups(list).findIndex((g) => g.index > 0 && g.name === name);
	if (index < 0) {
		const groups = doc.groups(list);
		index = presets.includes(name) ? presetPlace(groups, name, presets) : groups.length;
		doc = doc.addGroup(list, name, index);
	}
	return doc.moveEntry(doc.tasks(entry.section)[entry.index], list, { endOf: index });
}


/** What a section of the list may hold: what the list's column shows (sections spec §3.3). */
function fitsGroup(section: SectionKey, task: Task, today: LocalDate): boolean {
	if (isSoon(section)) return task.slot === null;
	if (section === "now") return task.slot === null && (task.dueDate === null || task.dueDate <= addDays(today, 1));
	return true;
}

/** Rule 5: a task its section may not hold goes to the end of the tasks outside any section. */
function misplacedOutOfGroups(doc: TaskDocument, today: LocalDate): TaskDocument {
	for (const section of GROUPED_LISTS) {
		for (;;) {
			const entry = doc.tasks(section).find((e) => e.group !== null && !fitsGroup(section, e.task, today));
			if (!entry) break;
			doc = doc.moveEntry(entry, section, "end");
		}
	}
	return doc;
}

/** Rule 6: a second section of the same name, or a second No section heading, joins the end of the first; not across the part headings a whole Soon keeps. */
function mergeDuplicates(doc: TaskDocument): TaskDocument {
	for (const section of GROUPED_LISTS) {
		for (;;) {
			const groups = doc.groups(section);
			const twin = groups.find((g, i) => i > 0 && groups.some((o) => o.index > 0 && o.index < i && o.name === g.name && doc.samePart(section, o.index, i)));
			if (!twin) break;
			const first = groups.find((o) => o.index > 0 && o.name === twin.name && doc.samePart(section, o.index, twin.index))!;
			doc = doc.mergeGroup(section, twin.index, first.index, "end");
		}
	}
	return doc;
}

/** Rule 8: a No section heading with nothing but blank lines under it goes. An empty section stays (empty sections spec §3). */
function dropEmptyUngroupedHeading(doc: TaskDocument): TaskDocument {
	for (const section of GROUPED_LISTS) {
		for (;;) {
			const empty = doc.groups(section).find((g) => g.index > 0 && g.name === null && g.blank);
			if (!empty) break;
			doc = doc.deleteGroup(section, empty.index);
		}
	}
	return doc;
}

/** Rule 7: with a No section heading, the tasks above the first heading join it; first of all, it needs no heading. */
function placeUngrouped(doc: TaskDocument): TaskDocument {
	for (const section of GROUPED_LISTS) {
		const u = ungroupedIndex(doc.groups(section));
		if (u === 0 || !doc.samePart(section, 0, u)) continue;
		if (doc.groups(section)[0].entries.length > 0) doc = doc.mergeGroup(section, 0, u, "start");
		if (u === 1 && doc.groups(section)[0].entries.length === 0) doc = doc.mergeGroup(section, 1, 0, "end");
	}
	return doc;
}

function normalizeGroups(doc: TaskDocument, today: LocalDate): TaskDocument {
	return placeUngrouped(dropEmptyUngroupedHeading(mergeDuplicates(misplacedOutOfGroups(doc, today))));
}

/** A task whose subtasks are all done, given up or gone has nothing to fold: it loses the marker, and a subtask reopened later is seen. */
function unfoldEmpty(doc: TaskDocument): TaskDocument {
	const empty = flatten(doc.allTasks()).filter((e) => e.task.collapsed && !hasOpenSubtask(e));
	if (empty.length === 0) return doc;
	return doc.replaceAll(empty.map((e) => [e, { ...e.task, collapsed: false }] as const));
}

/** Runs first, so a subtask's old repeat neither keeps its hours nor leaves a copy. */
function wholeTaskFields(doc: TaskDocument): TaskDocument {
	return untilSettled(doc, wholeTaskFieldsOnly);
}

/** `presets`: the section presets in their order, for a section rule 4 has to make in Now. */
export function normalize(doc: TaskDocument, today: LocalDate, boundary = DayBoundary.MIDNIGHT, presets: readonly string[] = []): TaskDocument {
	const present = pastDatesToToday(erasePastSlots(wholeTaskFields(doc), today, boundary), today);
	const listed = dueToNow(aboveIntoNear(datedOutOfUndated(closedToDone(recurClosed(present, today, boundary))), presets), today, boundary, presets);
	const result = unfoldEmpty(normalizeGroups(listed, today)).spacedHeadings();
	if (result === doc) return doc;
	return result.serialize() === doc.serialize() ? doc : result;
}
