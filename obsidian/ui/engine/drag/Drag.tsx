import { closestCenter, type CollisionDetection, DndContext, defaultDropAnimationSideEffects, getClientRect, getFirstCollision, type MeasuringConfiguration, pointerWithin, rectIntersection, type UniqueIdentifier, useDndContext, type DragEndEvent, type DragMoveEvent, type DragOverEvent, DragOverlay, type DragStartEvent, type DropAnimation, type MouseSensorOptions, useSensor, useSensors } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { createContext, type ReactNode, type TouchEvent as ReactTouchEvent, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Destination, ListId, Row } from "../port";
import { cssEase, FLY } from "../layers/motion";
import { useRules } from "../rules";
import { useScreen, useScreenApi } from "../store";
import { EdgeHeading } from "./edgeHeading";
import { holdsPointer, LONG_PRESS_TOLERANCE_PX, NEW_SLOT, PLUS, PlusTouchSensor, type PressOptions, PressMouseSensor, PressTouchSensor, TouchPresses } from "./sensors";
import { descendantsOf, foldedUnder, levelAt, levelBetween, type Levels, sectionBefore, sectionOrder, spotKey, type Slot, slotOf, SwipeLevel } from "./tree";
import { CALENDAR, CALENDAR_ROOM, CALENDAR_TARGET, CANCEL, type CalendarData, containerOf, crossing, isPlus, itemsOf, LIST_TARGET, liftedNode, orderAfter, SCREEN_ROOM, type Sortable, TITLE_TARGET, type TitleData, TREE_ROOM, TREE_ROW } from "./targets";
import type { RowData } from "./rows";

/**
 * Drag and drop (spec, «The owners»): one `DndContext` per screen, one `DragOverlay`, one `onDragEnd` that makes one write
 * through the port. Classic dnd-kit used as stage 0 settled it («Recommended configuration», «Integration findings»,
 * «Drop flicker»): the default measuring, the overlay in a portal to the view's own `document.body` with its card given
 * its id as a prop, sortable items keeping their identity; the target is what is under the pointer, else the row nearest
 * the carried card in its own list (`pointerWithin`, `closestCenter`).
 */


/** The gesture's own clock, a sideways swipe's pace (`SwipeLevel`): dnd-kit's move events carry no time, and this is no time of day. */
const gestureNow = (): number => performance.now();


/** How near the narrow screen's left edge a carried card brings the projects' panel out (F222): the panel's own edge swipe width. */
const CARRY_EDGE_PX = 24;

/** The touches the screen tells the drag of (`useTouchPresses`): the screen's root hears them, the sensors listen to nothing more. */
const PressesContext = createContext<TouchPresses | null>(null);


/**
 * What the screen's root gives the drag of its touches, as React hears them: a finger landing beside one waiting out its
 * long press forgets the press (a pinch); a touch that became a drag sends no click and no mouse after it, so a field it
 * opened, let go unmoved, keeps the focus.
 */
export function useTouchPresses(): { readonly onTouchStartCapture: (event: ReactTouchEvent) => void; readonly onTouchEndCapture: (event: ReactTouchEvent) => void } {
	const presses = useContext(PressesContext);
	if (!presses) throw new Error("touches outside the screen's drag");
	return useMemo(
		() => ({
			onTouchStartCapture: (event: ReactTouchEvent) => presses.fingerDown(event.touches.length),
			onTouchEndCapture: (event: ReactTouchEvent) => {
				if (presses.carrying && event.cancelable) event.preventDefault();
			},
		}),
		[presses],
	);
}


/**
 * The copy let go flies into the card's place: short, translation only (stage 0, round four). While it flies it takes the
 * resting card's look and width (`is-dropping`, CSS over `--tc-duration-fly` and `--tc-ease-fly`), so it lands as the card
 * itself and nothing changes when it goes: dnd-kit's documented drop side effects; the card under it stays hidden meanwhile.
 */
const DROP_ANIMATION: DropAnimation = {
	duration: FLY.ms,
	easing: cssEase(FLY.ease),
	sideEffects: defaultDropAnimationSideEffects({ className: { dragOverlay: "is-dropping" }, styles: { active: { opacity: "0" } } }),
};


/** Where the pointer took the carried task, from its box's top left corner. */
export interface Grab {
	readonly x: number;
	readonly y: number;
}


/** What the carried task lands as: its level, whether it is a block of the calendar, and the box of its place (dnd-kit's measure); null before measured. */
export interface Landing {
	readonly level: number;
	readonly block: boolean;
	readonly width: number | null;
	readonly height: number | null;
}


/**
 * The carried card, told where the pointer took it and what it lands as, so the plate is drawn around that point and,
 * let go, flies in as the task where it lands: the pressing event, the lifted box and the place's box are dnd-kit's own
 * (`useDndContext`, as its `snapCenterToCursor` modifier reads them).
 */
function Carried({ id, carried }: { readonly id: string; readonly carried: DragProps["carried"] }) {
	const { activatorEvent, activeNodeRect, active } = useDndContext();
	/**
	 * What it lands as, kept as it stood when it was let go: the drop clears the carried state at once, while the copy still
	 * flies into its place, and the copy keeps the shape it flies to.
	 */
	const level = useScreen((s) => (s.lifted === null ? null : (s.liftedDepth ?? 0)));
	const landing = useRef<Landing>({ level: 0, block: false, width: null, height: null });
	if (level !== null) landing.current = { level, block: active?.data.current?.sortable?.containerId === CALENDAR, width: activeNodeRect?.width ?? null, height: activeNodeRect?.height ?? null };
	/**
	 * Where the pointer took the task is a fact of the lift: kept from the first measure of the lifted box. dnd-kit measures
	 * the task again wherever it stands later (in another list it is another row), and that box no longer says where it was
	 * taken.
	 */
	const grab = useRef<Grab | null>(null);
	const at = activatorEvent ? getEventCoordinates(activatorEvent) : null;
	if (grab.current === null && at && activeNodeRect) grab.current = { x: at.x - activeNodeRect.left, y: at.y - activeNodeRect.top };
	return <>{carried(id, grab.current ?? { x: 0, y: 0 }, landing.current)}</>;
}


export interface DragProps {
	/** The view's own document: the overlay goes on its body (a pop-out window has its own). */
	readonly doc: Document;
	/**
	 * How the carried task is drawn, by its id, where the pointer took it, and what it lands as: let go, it flies into its
	 * place in the shape of the task there, indent, width and all, or as the block on the calendar.
	 */
	readonly carried: (id: string, grab: Grab, landing: Landing) => ReactNode;
	/** How the carried plus is drawn. */
	readonly plus: ReactNode;
	/** How a project lifted in the tree is drawn, by its node (F215). */
	readonly project: (node: string) => ReactNode;
	/** A tick under the finger as a card, the plus, a section or a project lifts, and as it lands in a new place (F171): the host's haptics. */
	readonly tick: () => void;
	readonly children: ReactNode;
}


export function Drag({ doc, carried, plus, project, tick, children }: DragProps) {
	const api = useScreenApi();
	const rules = useRules();
	const [presses] = useState(() => new TouchPresses());
	const options = useMemo((): PressOptions & MouseSensorOptions => ({ busy: () => holdsPointer(api.getState().gesture), presses }), [api, presses]);
	const sensors = useSensors(useSensor(PressMouseSensor, options), useSensor(PressTouchSensor, options), useSensor(PlusTouchSensor, options));
	const [active, setActive] = useState<string | null>(null);
	/**
	 * Whether what was lifted last has a copy that flies into its place when let go. The calendar's new place has none: its
	 * draggable node is the calendar's canvas itself, which dnd-kit's drop animation would hide (`styles.active`) and scroll
	 * to while a copy flew, so the calendar went blank before the field. Kept past the drag's end, when the animation runs.
	 */
	const [flies, setFlies] = useState(true);

	/**
	 * Which target the pointer is over, as dnd-kit's «multiple containers» example decides it: what is under the pointer,
	 * else what the card overlaps in its own list; over a list itself, its card nearest the carried one; in the card's own list first. Right after the card moved into
	 * another list, the target stays as it was until that list is drawn, so the card never swings back and forth between
	 * two lists at their border.
	 */
	const lastOver = useRef<UniqueIdentifier | null>(null);
	/** Where the pointer is and where the targets stand, as dnd-kit gives them to the collision detection. */
	const pointer = useRef<{ readonly x: number; readonly y: number } | null>(null);
	const rects = useRef<ReadonlyMap<UniqueIdentifier, { readonly top: number; readonly bottom: number; readonly height: number; readonly left: number }>>(new Map());
	const heading = useRef(new EdgeHeading());
	/** The carried task went further than a long press's tolerance since it was lifted: let go, it is a drop, not a hold. */
	const moved = useRef(false);
	const justMoved = useRef(false);
	const lists = useScreen((s) => s.shown.lists);
	const plusAt = useScreen((s) => s.plusAt);
	/** The other list is drawn with the card (or the plus) in it: from now on the pointer decides again. */
	useEffect(() => {
		justMoved.current = false;
	}, [lists, plusAt]);
	const collision: CollisionDetection = useCallback((args) => {
		pointer.current = args.pointerCoordinates;
		rects.current = args.droppableRects;
		/** A lifted section goes only between groups of its own list (the design's «Поднятая секция»): the header nearest it is the target. */
		const sectionList = liftedSection(args.active);
		if (sectionList !== null) {
			const heads = sectionsOf(sectionList);
			const nearest = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => heads.has(String(c.id))) })[0]?.id ?? args.active.id;
			lastOver.current = nearest;
			return [{ id: nearest }];
		}
		/**
		 * The screen's own room only measures its left edge (F222): it is never a place a card is let go at. A list's row counts
		 * only inside its list's room: a row drawn past the list's scrolled edge (TanStack Virtual's overscan) is clipped there,
		 * though its box still lies over the list below it (Backlog under Inbox).
		 */
		const pointerAt = args.pointerCoordinates;
		const inRoom = (hit: { readonly data?: { readonly droppableContainer?: { readonly data: { readonly current?: { readonly sortable?: { readonly containerId: UniqueIdentifier } } } } } }) => {
			const list = hit.data?.droppableContainer?.data.current?.sortable?.containerId;
			const room = list === undefined ? undefined : args.droppableRects.get(`${LIST_TARGET}${list}`);
			return !room || !pointerAt || (pointerAt.y >= room.top && pointerAt.y <= room.bottom);
		};
		const underPointer = pointerWithin(args).filter((hit) => hit.id !== SCREEN_ROOM && inRoom(hit));
		/** A project lifted in the tree has no target: its gap is the rows' (`treeGapAt`). Over the tree a card's target is the row under it, the plus's the tree. */
		if (liftedNode(args.active.id) !== null) return [];
		const treeHit = underPointer.find((hit) => String(hit.id).startsWith(TREE_ROW)) ?? underPointer.find((hit) => hit.id === TREE_ROOM);
		if (treeHit && args.active.id !== NEW_SLOT) {
			lastOver.current = null;
			return [{ id: args.active.id === PLUS ? TREE_ROOM : treeHit.id }];
		}
		/** A stack over the plus's place, its ring with a cross: let go there, every task goes back (F169). */
		if (underPointer.some((hit) => hit.id === CANCEL)) {
			lastOver.current = CANCEL;
			return [{ id: CANCEL }];
		}
		/** A card over a column's title that takes it is over the title (F159); off it, the title is no longer the target. */
		const title = underPointer.find((hit) => String(hit.id).startsWith(TITLE_TARGET));
		if (title && titleTakes(args.active, title.data?.droppableContainer?.data.current as TitleData | undefined)) {
			lastOver.current = title.id;
			return [{ id: title.id }];
		}
		if (String(lastOver.current ?? "").startsWith(TITLE_TARGET)) lastOver.current = null;
		/** Over the calendar the target is the calendar itself: the card's place there is at the minute under its top, among no rows. */
		const onCalendar = underPointer.some((hit) => hit.id === CALENDAR_TARGET || hit.id === CALENDAR_ROOM);
		if (onCalendar) {
			lastOver.current = CALENDAR_TARGET;
			return [{ id: CALENDAR_TARGET }];
		}
		/** The plus back over its ring (where the button stood as it was lifted) is over nothing: let go there, nothing opens (the old plugin's F176). */
		const ring = args.active.rect.current.initial;
		const at = args.pointerCoordinates;
		if (args.active.id === PLUS && ring && at && at.x >= ring.left && at.x <= ring.right && at.y >= ring.top && at.y <= ring.bottom) return [];
		/** The calendar's new place stays the calendar's: off it, it stands where it last stood there. */
		if (args.active.id === NEW_SLOT) return [];
		/** Where two lists meet, the pointer is in both: the card stays in its own until the pointer has left it. */
		const own = String(args.active.data.current?.sortable?.containerId ?? "");
		const ofOwn = (hit: { readonly id: UniqueIdentifier; readonly data?: { readonly droppableContainer?: { readonly data: { readonly current?: { readonly sortable?: { readonly containerId: UniqueIdentifier } } } } } }) => hit.id === `${LIST_TARGET}${own}` || hit.data?.droppableContainer?.data.current?.sortable?.containerId === own;
		const inOwn = underPointer.filter(ofOwn);
		/** Between the lists, under no list at all, the card stays in its own: only the pointer inside another list moves it there. */
		/** The plus over no list is no list's row: nothing is under it. */
		if (args.active.id === PLUS && underPointer.length === 0) return [];
		const hits = inOwn.length > 0 ? inOwn : underPointer.length > 0 ? underPointer : rectIntersection(args).filter(ofOwn);
		let overId = getFirstCollision(hits, "id");
		if (overId !== null) {
			const items = args.droppableContainers.find((c) => c.id === overId)?.data.current?.items as readonly string[] | undefined;
			if (items && items.length > 0) overId = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => c.id !== overId && items.includes(String(c.id))) })[0]?.id ?? overId;
			lastOver.current = overId;
			return [{ id: overId }];
		}
		if (justMoved.current) lastOver.current = args.active.id;
		return lastOver.current !== null ? [{ id: lastOver.current }] : [];
	}, []);

	/** Where a card let go on a column's title goes (F159): the port's, for the day the title shows; null where it takes none. */
	const titleTo = (data: TitleData | undefined): Destination | null => (data ? rules.titleDrop(data.list, data.day ?? api.getState().dayOffset) : null);
	/** A task's card (not the plus, a section or a project) over a title whose drop takes it. */
	const titleTakes = (lifted: { readonly id: UniqueIdentifier; readonly data: { readonly current?: unknown } }, data: TitleData | undefined): boolean => {
		if (isPlus(lifted.id) || liftedNode(lifted.id) !== null || liftedSection(lifted as Sortable) !== null) return false;
		const to = titleTo(data);
		return to !== null && api.getState().takes(String(lifted.id), to);
	};
	const overTitle = (over: { readonly id: UniqueIdentifier; readonly data: { readonly current?: unknown } } | null): Destination | null => (over && String(over.id).startsWith(TITLE_TARGET) ? titleTo(over.data.current as TitleData | undefined) : null);

	/** Where the card was lifted, and at which level: let go there, nothing is written. */
	const [origin, setOrigin] = useState<(Slot & { readonly container: string; readonly depth: number; readonly at: number | null }) | null>(null);
	/** The minute the carried card's place stands at on the calendar, while it stands there. */
	const carriedAt = useRef<number | null>(null);
	/** A block's start when it was lifted, and the minute its top read there (null until first read over the calendar). */
	const liftAt = useRef<number | null>(null);
	/** How far under the carried task's top the pointer took it, once dnd-kit has measured the task. */
	const grabbedAt = useRef<number | null>(null);
	const homeTop = useRef<number | null>(null);
	/** The carried card is over a place that refuses it: its place is home, its level its own, and let go it flies back. */
	const refusedNow = useRef(false);

	const rowsOf = (list: string) => api.getState().shown.lists[list as ListId]?.rows ?? [];
	/** The headers of `list`'s sections as drawn. */
	const sectionsOf = (list: string): ReadonlySet<string> => new Set(rowsOf(list).flatMap((row) => (row.kind === "section" ? [row.id] : [])));
	/** The list of the section lifted (F63), or null when what is lifted is no section's header. */
	const liftedSection = (lifted: Sortable): string | null => {
		const list = containerOf(lifted);
		return list !== null && list !== CALENDAR && sectionsOf(list).has(String(lifted.id)) ? list : null;
	};
	/** The carried card's (or plus's) level on the place it stands at, by its sideways swipes there (`SwipeLevel`). */
	const swipe = useRef(new SwipeLevel(null, 0, 0, 0));
	const levels: Levels = (above, below) => rules.levels(above, below);
	const sideLevel = (event: { readonly activatorEvent: Event; readonly delta: { readonly x: number } }, spot: string, allowed: (wanted: number) => number): number => swipe.current.at((getEventCoordinates(event.activatorEvent)?.x ?? 0) + event.delta.x, gestureNow(), spot, allowed);
	/** The level the carried plus's field would take where the plus stands now among its list's rows: drawn by its place. */
	const plusLevel = (plus: Sortable, over: Sortable | null, wanted: number): number | null => {
		const container = containerOf(plus);
		if (container === null) return null;
		const rows = rowsOf(container);
		const byId = new Map(rows.map((row) => [row.id, row]));
		const order = itemsOf(plus).map((id): Row => byId.get(id) ?? { kind: "task", id, depth: 0 });
		return levelAt(levels, order, PLUS, over ? String(over.id) : PLUS, wanted);
	};
	/** The level the carried card takes where it stands now, among the rows of its list, its own subtasks folded away. */
	const projected = (lifted: Sortable, over: Sortable | null, wanted: number): number | null => {
		const container = containerOf(lifted);
		if (container === null) return null;
		const id = String(lifted.id);
		return levelAt(levels, foldedUnder(rowsOf(container), id), id, over ? String(over.id) : id, wanted);
	};
	/**
	 * The carried plus comes into a list the way a card crosses into another (dnd-kit's «multiple containers»): it becomes
	 * that list's row at the place under the pointer, and from then on the rows part around it as they do for a card. Over
	 * no list, it is no list's row.
	 */
	const plusOver = (event: { readonly activatorEvent: Event; readonly delta: { readonly x: number; readonly y: number }; readonly active: Sortable & { readonly rect: { readonly current: { readonly translated: { readonly top: number } | null; readonly initial: { readonly top: number } | null } } } }, over: (Sortable & { readonly rect: { readonly top: number; readonly height: number }; readonly data: { readonly current?: unknown } }) | null) => {
		if (over?.id === CALENDAR_TARGET) {
			api.getState().setPlusAt(null);
			/**
			 * The new task's place stands with its top at the plus's top (where the pointer took the plus, as a card's top is
			 * where it took the card), or for a long press on empty time at the pointer: the pointer as the collision detection
			 * last read it, in the window's terms as the canvas's measure is (the event's delta counts the calendar's scroll once
			 * more for something carried in from outside it).
			 */
			const top = pointer.current === null ? undefined : pointer.current.y - (event.active.id === PLUS ? grab(event) : 0);
			const minuteAt = (over.data.current as CalendarData | undefined)?.minuteAt;
			if (top !== undefined && minuteAt) api.getState().setPlusMinute(minuteAt(top - over.rect.top));
			return;
		}
		if (event.active.id === NEW_SLOT) return;
		api.getState().setPlusMinute(null);
		if (!over) return api.getState().setPlusAt(null);
		const overId = String(over.id);
		const own = containerOf(event.active);
		const list = overId.startsWith(LIST_TARGET) ? overId.slice(LIST_TARGET.length) : containerOf(over);
		if (list === null || list === own) return;
		if (overId.startsWith(LIST_TARGET)) return api.getState().setPlusAt({ into: list as ListId, index: rowsOf(list).length });
		const order = itemsOf(over).filter((id) => id !== PLUS);
		const pointerY = (getEventCoordinates(event.activatorEvent)?.y ?? 0) + event.delta.y;
		const below = pointerY > over.rect.top + over.rect.height / 2;
		justMoved.current = true;
		api.getState().setPlusAt({ into: list as ListId, index: order.indexOf(overId) + (below ? 1 : 0) });
	};
	/** What a let-go does, with its tick when it lands somewhere new (F171). */
	const landed = (write: () => void, moves = true) => {
		if (moves) tick();
		write();
	};
	/** The plus let go in a list: the field opens where the rows parted for it, at the level its swipes there set. */
	const dropPlus = (event: DragEndEvent) => {
		const list = containerOf(event.active);
		const order = orderAfter(event.active, event.over);
		const minute = api.getState().plusMinute;
		api.getState().setPlusAt(null);
		api.getState().setPlusMinute(null);
		api.getState().release("drag");
		if (minute !== null) return landed(() => api.getState().openEntry({ list: "day", before: null, dayOffset: api.getState().dayOffset, at: minute }));
		/** Let go over nothing (its ring, between the columns), the plus opens nothing. */
		if (list === null || event.over === null || event.active.id === NEW_SLOT) return;
		const rows = rowsOf(list);
		const index = order.indexOf(PLUS);
		const near = (id: string | undefined) => rows.find((row) => row.id === id);
		const depth = sideLevel(event, spotKey(list, order, PLUS), (wanted) => levelBetween(levels, near(order[index - 1]), near(order[index + 1]), wanted));
		landed(() => api.getState().openEntry({ list: list as ListId, ...slotOf(rows, order, PLUS), dayOffset: api.getState().dayOffset, depth }));
	};
	/**
	 * Over a place that refuses the card, its place goes back where it was taken (the screen as read): let go there, it
	 * flies back and nothing is written.
	 */
	const refused = () => {
		refusedNow.current = true;
		carriedAt.current = origin?.at ?? null;
		const before = api.getState().shown;
		api.getState().carryHome();
		if (api.getState().shown !== before) justMoved.current = true;
		api.getState().setLiftedDepth(origin?.depth ?? null);
	};
	/**
	 * Over the calendar the card's place is its block, at the minute the calendar reads under the carried plate's top (its
	 * time scale and scroll are its own): the screen draws the port's preview of the task there, as it does in a list.
	 */
	const overCalendar = (event: { readonly activatorEvent: Event; readonly active: Sortable & { readonly rect: { readonly current: { readonly translated: { readonly top: number } | null; readonly initial: { readonly top: number } | null } } } }, over: { readonly rect: { readonly top: number }; readonly data: { readonly current?: unknown } }) => {
		const id = String(event.active.id);
		const minuteAt = (over.data.current as CalendarData | undefined)?.minuteAt;
		/** The carried task's top: the pointer less where it took the task (both in the window's terms, as the canvas's measure). */
		const initial = event.active.rect.current.initial?.top;
		const top = pointer.current === null || initial === undefined ? undefined : pointer.current.y - grab(event);
		if (!minuteAt || top === undefined) return;
		/** A block taken from a stack stands below its time: its top read where it was taken is its own start, so brought back there it writes nothing. */
		if (liftAt.current !== null && homeTop.current === null && initial !== undefined) homeTop.current = minuteAt(initial - over.rect.top);
		const read = minuteAt(top - over.rect.top);
		const at = read === homeTop.current && liftAt.current !== null ? liftAt.current : read;
		if (at === carriedAt.current && containerOf(event.active) === CALENDAR) {
			refusedNow.current = false;
			return;
		}
		const to: Destination = { list: "day", before: null, dayOffset: api.getState().dayOffset, at };
		if (!api.getState().takes(id, to)) return refused();
		refusedNow.current = false;
		if (containerOf(event.active) !== CALENDAR) justMoved.current = true;
		carriedAt.current = at;
		api.getState().carryInto(id, to);
	};
	/** How far under the carried thing's top the pointer took it, read once dnd-kit has measured it. */
	const grab = (event: { readonly activatorEvent: Event; readonly active: { readonly rect: { readonly current: { readonly initial: { readonly top: number } | null } } } }): number => {
		const initial = event.active.rect.current.initial?.top;
		if (grabbedAt.current === null && initial !== undefined) grabbedAt.current = (getEventCoordinates(event.activatorEvent)?.y ?? 0) - initial;
		return grabbedAt.current ?? 0;
	};
	/** The room the pointer is over, scrolling under it: the calendar's, or a list's (its row's or its own); by its target's id. */
	const roomOf = (over: DragMoveEvent["over"]): string | null => {
		if (!over) return null;
		const id = String(over.id);
		if (id === CALENDAR_TARGET || id === CALENDAR_ROOM) return CALENDAR_ROOM;
		if (id.startsWith(LIST_TARGET)) return id;
		const list = containerOf(over as unknown as Sortable);
		return list === null || list === CALENDAR ? null : `${LIST_TARGET}${list}`;
	};
	/**
	 * The edge the pointer heads into, for dnd-kit's auto-scroll to wait a quarter second there (F162, the plugin's
	 * `AutoScroll`): near the room's top or bottom (dnd-kit's own threshold), coming towards it.
	 */
	const followEdge = (over: DragMoveEvent["over"]) => {
		const room = roomOf(over);
		const box = room === null ? undefined : rects.current.get(room);
		const y = pointer.current?.y;
		const edge = !box || y === undefined ? 0 : y < box.top + box.height * AUTO_SCROLL.threshold.y ? -1 : y > box.bottom - box.height * AUTO_SCROLL.threshold.y ? 1 : 0;
		api.getState().scrollToward(heading.current.feed(room, y ?? 0, edge));
	};
	/** The gap of the tree's rows the pointer stands at (before the first row whose middle is below it), as dnd-kit measured the rows. */
	const treeGapAt = (): number | null => {
		const y = pointer.current?.y;
		const rows = api.getState().projects?.panel.rows ?? [];
		if (y === undefined || rows.length === 0) return null;
		const box = rects.current.get(TREE_ROOM);
		if (!box || y < box.top || y > box.bottom) return null;
		const gap = rows.findIndex((row) => {
			const rect = rects.current.get(`${TREE_ROW}${row.node}`);
			return rect !== undefined && rect.top + rect.height / 2 > y;
		});
		return gap < 0 ? rows.length : gap;
	};
	/** How far sideways the pointer went since the lift: a step per the tree's indent nests a project or takes it out (F215). */
	const shiftNow = (event: { readonly delta: { readonly x: number } }) => event.delta.x;
	/**
	 * Over the projects' tree (F215, F221–F226): a lifted project or the plus shows the gap it would land at; a card lights
	 * the row that takes it, and the port opens a row it stays over, or the panel at the narrow screen's left edge.
	 * Whether the pointer is the tree's now.
	 */
	const overTree = (event: DragMoveEvent): boolean => {
		const screen = api.getState();
		const { active: lifted, over } = event;
		if (liftedNode(lifted.id) !== null) {
			screen.setTreeGap(treeGapAt(), shiftNow(event));
			return true;
		}
		if (lifted.id === PLUS) {
			const gap = over?.id === TREE_ROOM ? treeGapAt() : null;
			screen.setTreeGap(gap, shiftNow(event));
			if (gap !== null) screen.setPlusAt(null);
			return gap !== null;
		}
		const row = over && String(over.id).startsWith(TREE_ROW) ? String(over.id).slice(TREE_ROW.length) : null;
		const panel = screen.projects?.panel;
		const edge = row === null && !!panel && !panel.docked && !panel.open && (pointer.current?.x ?? Infinity) - (rects.current.get(SCREEN_ROOM)?.left ?? 0) < CARRY_EDGE_PX;
		screen.setTreeOver(row);
		screen.carryAt(edge, row);
		return row !== null;
	};
	const move = (event: DragMoveEvent) => {
		const { active: lifted, over } = event;
		if (over?.id === CANCEL) return refused();
		if (Math.hypot(event.delta.x, event.delta.y) > LONG_PRESS_TOLERANCE_PX) moved.current = true;
		if (overTree(event)) return;
		followEdge(over);
		if (liftedSection(lifted) !== null) return;
		if (isPlus(lifted.id)) {
			plusOver(event, over);
			if (lifted.id === NEW_SLOT || over?.id === CALENDAR_TARGET) return;
		} else if (over?.id === CALENDAR_TARGET) overCalendar(event, over);
		if (refusedNow.current) return;
		if (overTitle(over) !== null) return api.getState().setLiftedDepth(0);
		const container = containerOf(lifted);
		if (container === null) return api.getState().setLiftedDepth(null);
		if (container === CALENDAR) return api.getState().setLiftedDepth(0);
		const allowed = (wanted: number) => (lifted.id === PLUS ? plusLevel(lifted, over, wanted) : projected(lifted, over, wanted)) ?? 0;
		const depth = sideLevel(event, spotKey(container, orderAfter(lifted, over), String(lifted.id)), allowed);
		api.getState().setLiftedDepth(depth);
		if (lifted.id !== PLUS) api.getState().aim(String(lifted.id), { list: container as ListId, ...slotOf(rowsOf(container), orderAfter(lifted, over), String(lifted.id)), dayOffset: api.getState().dayOffset, depth });
	};

	const start = (event: DragStartEvent) => {
		const { active: lifted } = event;
		const screen = api.getState();
		if (!screen.claim("drag")) return;
		justMoved.current = false;
		lastOver.current = null;
		refusedNow.current = false;
		const liftX = getEventCoordinates(event.activatorEvent)?.x ?? 0;
		grabbedAt.current = null;
		heading.current = new EdgeHeading();
		moved.current = false;
		carriedAt.current = null;
		liftAt.current = null;
		homeTop.current = null;
		swipe.current = new SwipeLevel(null, 0, liftX, gestureNow());
		setFlies(lifted.id !== NEW_SLOT && liftedNode(lifted.id) === null);
		const project = liftedNode(lifted.id);
		if (project !== null) {
			screen.liftProject(project);
			setActive(String(lifted.id));
			return tick();
		}
		if (isPlus(lifted.id)) {
			screen.openEntry(null);
			screen.select(null);
			if (lifted.id === PLUS) screen.startCarry([], true);
			setActive(String(lifted.id));
			return tick();
		}
		screen.lift(String(lifted.id));
		screen.startCarry([String(lifted.id)], false);
		setActive(String(lifted.id));
		const container = containerOf(lifted);
		const rows = container === null ? [] : rowsOf(container);
		const own = rows.find((row) => row.id === String(lifted.id));
		const depth = own?.kind === "task" ? own.depth : 0;
		const under = descendantsOf(rows, String(lifted.id));
		if (container !== null) swipe.current = new SwipeLevel(spotKey(container, itemsOf(lifted).filter((other) => !under.has(other)), String(lifted.id)), depth, liftX, gestureNow());
		const block = container === CALENDAR ? (screen.shown.day.blocks.find((b) => b.id === String(lifted.id)) ?? null) : null;
		carriedAt.current = block?.start ?? null;
		liftAt.current = block?.start ?? null;
		setOrigin(container === null ? null : { container, ...slotOf(rows, itemsOf(lifted), String(lifted.id)), depth, at: block?.start ?? null });
		tick();
	};
	/**
	 * Over another list, the card moves into it at once, as dnd-kit's «multiple containers» example does: the screen draws
	 * the port's preview of the card there, and that list's cards part around its place.
	 */
	const overList = (event: DragOverEvent) => {
		const { active: lifted, over } = event;
		/** The tree's row or room under the pointer is the tree's: dnd-kit tells a new target here, between the pointer's moves. */
		if (liftedNode(lifted.id) !== null || (over && (String(over.id).startsWith(TREE_ROW) || over.id === TREE_ROOM))) return void overTree(event);
		followEdge(over);
		if (liftedSection(lifted) !== null) return;
		if (over?.id === CANCEL) return refused();
		if (isPlus(lifted.id)) return plusOver(event, over);
		if (over?.id === CALENDAR_TARGET) return overCalendar(event, over);
		/** Over a column's title the card stands where the title puts it, at the end of the list's part without a section (F159). */
		const onTitle = overTitle(over);
		if (onTitle !== null) {
			refusedNow.current = false;
			carriedAt.current = null;
			return api.getState().carryInto(String(lifted.id), onTitle);
		}
		const into = crossing(lifted, over);
		if (!into) {
			/** Back over its own list the card is no longer refused: its place goes where the pointer is, as in any list. */
			if (over && (containerOf(over) === containerOf(lifted) || String(over.id) === `${LIST_TARGET}${containerOf(lifted)}`)) refusedNow.current = false;
			return;
		}
		const rows = rowsOf(into.list);
		const id = String(lifted.id);
		const order = [...into.order.slice(0, into.index), id, ...into.order.slice(into.index)];
		const to: Destination = { list: into.list as ListId, ...slotOf(rows, order, id), dayOffset: api.getState().dayOffset, depth: sideLevel(event, spotKey(into.list, order, id), (wanted) => levelBetween(levels, rows[into.index - 1], rows[into.index], wanted)) };
		if (!api.getState().takes(id, to)) return refused();
		refusedNow.current = false;
		carriedAt.current = null;
		justMoved.current = true;
		api.getState().carryInto(id, to);
	};
	const end = (event: DragEndEvent) => {
		const { active: lifted, over } = event;
		setActive(null);
		const screen = api.getState();
		if (liftedNode(lifted.id) !== null) {
			if (screen.dropProject(treeGapAt(), shiftNow(event))) tick();
			return screen.release("drag");
		}
		if (lifted.id === PLUS && screen.treeGap !== null) {
			if (screen.openTreeName(screen.treeGap.gap, shiftNow(event))) tick();
			return screen.release("drag");
		}
		if (lifted.id === PLUS) screen.endCarry("nowhere");
		if (isPlus(lifted.id)) return dropPlus(event);
		const onRow = screen.treeOver;
		if (onRow !== null) {
			tick();
			screen.carryOnNode(onRow);
			return screen.drop(String(lifted.id), null);
		}
		/** Let go over a list, the carry ends there and the filter it opened stays; anywhere else it ends nowhere, the lift's filter back (F225). */
		screen.endCarry(containerOf(lifted) !== null && over !== null && !refusedNow.current ? "dropped" : "nowhere");
		dropCard(event);
	};
	/** A card let go: where the list or the calendar under it puts it, or back home. */
	const dropCard = (event: DragEndEvent) => {
		const { active: lifted, over } = event;
		const id = String(lifted.id);
		const container = containerOf(lifted);
		if (api.getState().gesture !== "drag") return;
		if (container === null || refusedNow.current) return api.getState().drop(id, null);
		/**
		 * Held and let go unmoved (the plugin's hold): a task on the calendar is selected with its menu open (F106), a card's
		 * menu opens under the mouse (the plugin's mouse long tap); it goes back where it was. The row opens it as its tap
		 * does, from the row the press began on.
		 */
		if (!moved.current && origin !== null && origin.container === container) {
			const mouse = !("touches" in event.activatorEvent);
			api.getState().drop(id, null);
			if (container !== CALENDAR && !mouse) return;
			const row = (event.activatorEvent.target as Element | null)?.closest?.(".tc-drag-source");
			const press = (lifted.data.current as RowData | undefined)?.press;
			if (row && press) press(row, true);
			return;
		}
		const sectionList = liftedSection(lifted);
		if (sectionList !== null) {
			const ids = itemsOf(lifted);
			const heads = sectionsOf(sectionList);
			const order = sectionOrder(ids, heads, ids.indexOf(id), over ? ids.indexOf(String(over.id)) : -1);
			return landed(() => api.getState().dropSection(sectionList as ListId, id, order === ids ? null : { before: sectionBefore(order, heads, id) }), order !== ids);
		}
		const onTitle = overTitle(over);
		if (onTitle !== null) return landed(() => api.getState().drop(id, onTitle));
		if (container === CALENDAR) {
			const at = carriedAt.current;
			const to: Destination | null = at === null ? null : { list: "day", before: null, dayOffset: api.getState().dayOffset, at };
			const still = to === null || !rules.changes(id, to) || !api.getState().takes(id, to);
			return landed(() => api.getState().drop(id, still ? null : to), !still);
		}
		const depth = sideLevel(event, spotKey(container, orderAfter(lifted, over), id), (wanted) => projected(lifted, over, wanted) ?? 0);
		const slot = slotOf(rowsOf(container), orderAfter(lifted, over), id);
		const to: Destination = { list: container as ListId, ...slot, dayOffset: api.getState().dayOffset, depth };
		const moves = rules.changes(id, to) && api.getState().takes(id, to);
		landed(() => api.getState().drop(id, moves ? to : null), moves);
	};
	const cancel = () => {
		api.getState().endCarry("nowhere");
		api.getState().setTreeGap(null, 0);
		if (active !== null && liftedNode(active) !== null) {
			api.getState().dropProject(null, 0);
			api.getState().release("drag");
		} else if (active !== null && isPlus(active)) {
			api.getState().setPlusAt(null);
			api.getState().setPlusMinute(null);
			api.getState().release("drag");
		} else if (active) api.getState().drop(active, null);
		setActive(null);
	};

	const armed = useScreen((s) => s.scrollArmed);
	/** Armed, the rooms may scroll; until then none does. dnd-kit's auto-scroll stays on so it keeps the pointer's heading (its scroll intent). */
	const autoScroll = useMemo(() => ({ ...AUTO_SCROLL, canScroll: armed ? undefined : () => false }), [armed]);
	return (
		<PressesContext.Provider value={presses}>
		<DndContext sensors={sensors} collisionDetection={collision} onDragStart={start} onDragMove={move} onDragOver={overList} onDragEnd={end} onDragCancel={cancel} autoScroll={autoScroll} measuring={MEASURING}>
			{children}
			{createPortal(
				<DragOverlay className="tc-overlay" dropAnimation={flies ? DROP_ANIMATION : null}>
					{active === PLUS ? plus : active === NEW_SLOT ? null : active && liftedNode(active) !== null ? project(liftedNode(active)!) : active ? <Carried id={active} carried={carried} /> : null}
				</DragOverlay>,
				doc.body,
			)}
		</DndContext>
		</PressesContext.Provider>
	);
}


/**
 * Where a row stands for dnd-kit, as its measuring configuration lets an app say (`measuring.droppable.measure`): its
 * place in the list's layout, never where a glide has it this frame. A row glides by Motion on its list item, so the item
 * is measured without its transform, as dnd-kit measures a row without its own (`getClientRect`, `ignoreTransform`); the
 * place the rows part at then holds still under the pointer while they glide.
 */
const MEASURING: MeasuringConfiguration = {
	droppable: {
		measure: (element) => {
			const item = element.parentElement?.classList.contains("tc-list-item") ? element.parentElement : element;
			return getClientRect(item, { ignoreTransform: true });
		},
	},
};


/**
 * A list scrolls under a card held near its top or bottom edge: dnd-kit's own auto-scroll, faster nearer the edge, up and
 * down only (the columns never slide under a carried card); a room scrolls once the card has headed into its edge and
 * stayed there a quarter second (`scrollArmed`, F162).
 */
const AUTO_SCROLL = { threshold: { x: 0, y: 0.15 } };

