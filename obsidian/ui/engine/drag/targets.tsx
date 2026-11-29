import { type UniqueIdentifier, useDndContext, useDroppable, useDraggable } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useCallback, useMemo } from "react";
import type { ShownList } from "../port";
import { useRules } from "../rules";
import { NEW_SLOT, PLUS } from "./sensors";

/**
 * What a carried card, the plus, a section or a project can be let go on, and how dnd-kit names them (spec, «Drag and
 * drop»): a list's rows and its own room, a column's title, the calendar's canvas and its room, the plus's place while a
 * stack is carried, the projects' tree's rows and room, the screen's own room; and where a carried row stands in its
 * sortable list. The drag (`Drag`) and the collision detection (`collision.ts`) read targets by these names only.
 */

/** The plus, or the calendar's new place: either opens a new task's field where it is let go. */
export const isPlus = (id: UniqueIdentifier): boolean => id === PLUS || id === NEW_SLOT;


/** A row of the projects' tree as a drop target (`tree:` and its node), the tree's own room, and a project lifted from it. */
export const TREE_ROW = "tree:";

export const TREE_ROOM = "tree-room:";

export const TREE_LIFT = "tree-lift:";

/** A project lifted in the tree, by its node; null for anything else. */
export const liftedNode = (id: UniqueIdentifier): string | null => (String(id).startsWith(TREE_LIFT) ? String(id).slice(TREE_LIFT.length) : null);

export const SCREEN_ROOM = "screen-room:";


export interface Sortable {
	readonly id: string | number;
	readonly data: { readonly current?: { readonly sortable?: { readonly containerId: string | number; readonly items: readonly (string | number)[] } } | undefined };
}


/** The list (sortable container) a card stands in now; null when dnd-kit has none for it. */
export function containerOf(card: Sortable): string | null {
	const at = card.data.current?.sortable;
	return at ? String(at.containerId) : null;
}


/** The ids of the list a card stands in, in their order now. */
export function itemsOf(card: Sortable): readonly string[] {
	return (card.data.current?.sortable?.items ?? []).map(String);
}


/**
 * The order of the card's list once it is let go, as dnd-kit's sortable list puts it: `arrayMove` to the row under the
 * pointer within its own list; anywhere else, as it stands.
 */
export function orderAfter(active: Sortable, over: Sortable | null): readonly string[] {
	const items = itemsOf(active);
	const own = containerOf(active);
	if (!over || over.id === active.id || own === null || containerOf(over) !== own) return items;
	return arrayMove([...items], items.indexOf(String(active.id)), items.indexOf(String(over.id)));
}


/** The calendar's blocks as dnd-kit's container: a carried block stands among them, and a card carried onto it joins them. */
export const CALENDAR = "calendar";

/** The calendar's drop target: its canvas of hours, inside the room it scrolls in, so dnd-kit's auto-scroll scrolls that room. */
export const CALENDAR_TARGET = "calendar:";

/** The room the calendar scrolls in, a droppable only for dnd-kit to measure it: it stands still on the screen while its hours scroll. */
export const CALENDAR_ROOM = "calendar-room:";


/** What the calendar tells the drag: the start a carried task's top `y` pixels under the day's top takes. */
export interface CalendarData {
	readonly minuteAt: (y: number) => number;
}


/**
 * The calendar as a drop target: `room` goes on the element it scrolls in (a droppable only for the pointer to be over the
 * calendar and for dnd-kit's auto-scroll to scroll it), `canvas` on its hours inside it. `minuteAt` turns a height under
 * the canvas's top (dnd-kit's measure of the canvas as it stands, scrolled) into a start by the calendar's time scale.
 */
export function useCalendarDrop(minuteAt: (y: number) => number): { readonly room: (element: HTMLElement | null) => void; readonly canvas: (element: HTMLElement | null) => void } {
	const room = useDroppable({ id: CALENDAR_ROOM });
	const canvas = useDroppable({ id: CALENDAR_TARGET, data: { minuteAt } satisfies CalendarData });
	return { room: room.setNodeRef, canvas: canvas.setNodeRef };
}


/** The calendar's empty time as the new task's place a long press lifts (`NEW_SLOT`): its node and listeners go on the calendar's canvas. */
export function useNewSlot(): { readonly ref: (element: HTMLElement | null) => void; readonly listeners: ReturnType<typeof useDraggable>["listeners"] } {
	const { setNodeRef, listeners } = useDraggable({ id: NEW_SLOT });
	return { ref: setNodeRef, listeners };
}


/** A list's own drop target, for when no row of it is under the pointer: an empty list, or past its last row. */
export const LIST_TARGET = "list:";

/** A column's title as a drop target (F159): `${TITLE_TARGET}${list}`, a day's page's with its day. */
export const TITLE_TARGET = "title:";

/** What a column's title tells the drag: its list, and the day its page shows (null: the screen's day). */
export interface TitleData {
	readonly list: ShownList;
	readonly day: number | null;
}


/**
 * A column's title (F159; the old plugin's `ListDrop` title): a task's card let go on it goes into its list at the end of
 * the part without a section, the port's `titleDrop`; it lights while a card that it takes is over it. A list whose title
 * takes no card (`listDoes(list).titleDrop`) and a day's page drawn beside the shown day (`away`) take nothing.
 */
export function useTitleTarget(list: ShownList, day: number | null, away: boolean): { readonly ref: (element: HTMLElement | null) => void; readonly hot: boolean } {
	const rules = useRules();
	const data = useMemo((): TitleData => ({ list, day }), [list, day]);
	const takes = useMemo(() => rules.listDoes(list).titleDrop, [rules, list]);
	const { setNodeRef, isOver } = useDroppable({ id: day === null ? `${TITLE_TARGET}${list}` : `${TITLE_TARGET}${list}@${day}`, disabled: away || !takes, data });
	return { ref: setNodeRef, hot: isOver };
}


/** The plus's place while a stack is carried: its ring with a cross, where the stack is let go to go back (F169). */
export const CANCEL = "cancel";


/** The ring with a cross in the plus's place while a stack is carried (F169): a target that takes nothing, and whether the stack is over it. */
export function useCancelTarget(): { readonly ref: (element: HTMLElement | null) => void; readonly hot: boolean } {
	const { setNodeRef, isOver } = useDroppable({ id: CANCEL });
	return { ref: setNodeRef, hot: isOver };
}


/**
 * The carried card is over another list: where it goes there, as dnd-kit's «multiple containers» example puts it — at the
 * row under the pointer, or after it once the carried card's top is past that row's middle; over the list itself, at its
 * end. The other list's rows in their order, and the index the card takes among them. Null while it stays over its own.
 */
export function crossing(active: Sortable & { readonly rect: { readonly current: { readonly translated: { readonly top: number } | null } } }, over: (Sortable & { readonly rect: { readonly top: number; readonly height: number } }) | null): { readonly list: string; readonly order: readonly string[]; readonly index: number } | null {
	const own = containerOf(active);
	if (!over || own === null) return null;
	const overId = String(over.id);
	if (overId.startsWith(LIST_TARGET)) {
		const list = overId.slice(LIST_TARGET.length);
		const order = ((over.data.current as { readonly items?: readonly string[] } | undefined)?.items ?? []).map(String);
		return list === own ? null : { list, order, index: order.length };
	}
	const list = containerOf(over);
	if (list === null || list === own) return null;
	const order = itemsOf(over);
	const below = (active.rect.current.translated?.top ?? 0) > over.rect.top + over.rect.height / 2;
	return { list, order, index: order.indexOf(overId) + (below ? 1 : 0) };
}


/**
 * A list's own drop target, for when no row of it is under the pointer: the whole room the list scrolls in, the empty
 * room under its last card included (Decision 27: a block carried under Today's last card stays on the calendar
 * otherwise). Goes on the list's scroller. A day's page drawn beside the shown day (`away`, its day) gets a target of its
 * own, off: dnd-kit keeps one target an id, and a page going away took the shown day's target with it (Decision 129).
 */
export function useListTarget(list: ShownList, ids: readonly string[], away: number | null = null): (element: HTMLElement | null) => void {
	return useDroppable({ id: away === null ? `${LIST_TARGET}${list}` : `${LIST_TARGET}${list}@${away}`, disabled: away !== null, data: { items: ids } }).setNodeRef;
}


/**
 * A row of the projects' tree for the drag (F215, F221): a target a carried card is let go on, and, while it `lifts`, a
 * project a long press (a mouse's drag) lifts to reorder or nest. `shown`: the panel is out; else it takes nothing.
 */
export function useTreeRow(node: string, lifts: boolean, shown: boolean): { readonly ref: (element: HTMLElement | null) => void; readonly handlers: object } {
	const target = useDroppable({ id: `${TREE_ROW}${node}`, disabled: !shown });
	const lift = useDraggable({ id: `${TREE_LIFT}${node}`, disabled: !lifts || !shown });
	const ref = useCallback(
		(element: HTMLElement | null) => {
			target.setNodeRef(element);
			lift.setNodeRef(element);
		},
		[target, lift],
	);
	return { ref, handlers: lifts ? { ...lift.attributes, ...lift.listeners } : {} };
}


/**
 * The tree's targets measured again where they now stand (dnd-kit's `measureDroppableContainers`): the panel slid out
 * under a carried card (F222) after the drag measured them hidden off the screen.
 */
export function useTreeMeasure(): () => void {
	const { measureDroppableContainers, droppableContainers } = useDndContext();
	return useCallback(() => measureDroppableContainers([...droppableContainers.keys()].filter((id) => String(id).startsWith(TREE_ROW) || id === TREE_ROOM)), [measureDroppableContainers, droppableContainers]);
}


/** The tree's own room, so the plus over it is over the tree, and the rows' gaps are read inside it. */
export function useTreeRoom(shown: boolean): (element: HTMLElement | null) => void {
	return useDroppable({ id: TREE_ROOM, disabled: !shown }).setNodeRef;
}


/** The screen's own room: where its left edge stands, for a carry brought to it (F222). */
export function useScreenRoom(): (element: HTMLElement | null) => void {
	return useDroppable({ id: SCREEN_ROOM }).setNodeRef;
}

