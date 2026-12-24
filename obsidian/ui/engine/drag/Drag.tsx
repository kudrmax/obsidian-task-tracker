import { DndContext, defaultDropAnimationSideEffects, getClientRect, type MeasuringConfiguration, type UniqueIdentifier, useDndContext, type DragEndEvent, type DragMoveEvent, type DragOverEvent, DragOverlay, type DragStartEvent, type DropAnimation, type MouseSensorOptions, useSensor, useSensors } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { createContext, type ReactNode, type TouchEvent as ReactTouchEvent, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Destination, ListId } from "../port";
import { BodyPortal } from "../layers/BodyPortal";
import { cssEase, FLY } from "../layers/motion";
import { useRules } from "../rules";
import { useScreen, useScreenApi } from "../store";
import { Carry } from "./carry";
import { collisionOf } from "./collision";
import { PlusCarry } from "./plusCarry";
import { TreeCarry } from "./treeCarry";
import { holdsPointer, LONG_PRESS_TOLERANCE_PX, NEW_SLOT, PLUS, PlusTouchSensor, type PressOptions, PressMouseSensor, PressTouchSensor, TouchPresses } from "./sensors";
import { closedHead, descendantsOf, foldedUnder, levelAt, levelBetween, type Levels, sectionBefore, sectionOrder, spotKey, type Slot, slotOf, type Subtree, SwipeLevel } from "./tree";
import { CALENDAR, CALENDAR_ROOM, CALENDAR_TARGET, CANCEL, type CalendarData, containerOf, crossing, isPlus, itemsOf, LIST_TARGET, liftedNode, orderAfter, type Sortable, TITLE_TARGET, type TitleData, TREE_ROOM, TREE_ROW } from "./targets";
import type { RowData } from "./rows";

/**
 * Drag and drop (spec, «The owners»): one `DndContext` per screen, one `DragOverlay`, one `onDragEnd` that makes one write
 * through the port. Classic dnd-kit used as stage 0 settled it («Recommended configuration», «Integration findings»,
 * «Drop flicker»): the default measuring, the overlay in a portal of its own in the view's `document.body`, gone with
 * the screen (`BodyPortal`), its card given its id as a prop, sortable items keeping their identity; the target is what is under the pointer, else the row nearest
 * the carried card in its own list (`pointerWithin`, `closestCenter`).
 */


/** The gesture's own clock, a sideways swipe's pace (`SwipeLevel`): dnd-kit's move events carry no time, and this is no time of day. */
const gestureNow = (): number => performance.now();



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

	/** The carry under way (`Carry`): what dnd-kit's events don't remember between them. */
	const [carry] = useState(() => new Carry());
	const lists = useScreen((s) => s.shown.lists);
	const plusAt = useScreen((s) => s.plusAt);
	/** The other list is drawn with the card (or the plus) in it: from now on the pointer decides again. */
	useEffect(() => {
		carry.justMoved = false;
	}, [lists, plusAt]);
	const collision = useMemo(() => collisionOf(carry, { sectionsOf: (list) => movedAmong(list), liftedSection: (lifted) => liftedSection(lifted), titleTakes: (lifted, data) => titleTakes(lifted, data) }), [carry]);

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

	const rowsOf = (list: string) => api.getState().shown.lists[list as ListId]?.rows ?? [];
	/** The headers of `list`'s sections as drawn. */
	const sectionsOf = (list: string): ReadonlySet<string> => new Set(rowsOf(list).flatMap((row) => (row.kind === "section" ? [row.id] : [])));
	/** The headers a lifted section goes between: every one but the last section's nothing is put under. */
	const movedAmong = (list: string): ReadonlySet<string> => {
		const closed = closedHead(rowsOf(list));
		return new Set([...sectionsOf(list)].filter((head) => head !== closed));
	};
	/** The list of the section lifted (F63), or null when what is lifted is no section's header. */
	const liftedSection = (lifted: Sortable): string | null => {
		const list = containerOf(lifted);
		return list !== null && list !== CALENDAR && sectionsOf(list).has(String(lifted.id)) ? list : null;
	};
	const levels: Levels = (above, below) => rules.levels(above, below);
	const subtree: Subtree = (rowLevels, at) => rules.subtreeEnd(rowLevels, at);
	const sideLevel = (event: { readonly activatorEvent: Event; readonly delta: { readonly x: number } }, spot: string, allowed: (wanted: number) => number): number => carry.swipe.at((getEventCoordinates(event.activatorEvent)?.x ?? 0) + event.delta.x, gestureNow(), spot, allowed);
	const tree = new TreeCarry(api.getState, carry);
	const plusCarry = new PlusCarry(api.getState, carry, rowsOf, levels, sideLevel);
	/** The level the carried card takes where it stands now, among the rows of its list, its own subtasks folded away. */
	const projected = (lifted: Sortable, over: Sortable | null, wanted: number): number | null => {
		const container = containerOf(lifted);
		if (container === null) return null;
		const id = String(lifted.id);
		return levelAt(levels, foldedUnder(subtree, rowsOf(container), id), id, over ? String(over.id) : id, wanted);
	};
	/** What a let-go does, with its tick when it lands somewhere new (F171). */
	const landed = (write: () => void, moves = true) => {
		if (moves) tick();
		write();
	};
	/**
	 * Over a place that refuses the card, its place goes back where it was taken (the screen as read): let go there, it
	 * flies back and nothing is written.
	 */
	const refused = () => {
		carry.refused = true;
		carry.carriedAt = origin?.at ?? null;
		const before = api.getState().shown;
		api.getState().carryHome();
		if (api.getState().shown !== before) carry.justMoved = true;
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
		const top = carry.pointer === null || initial === undefined ? undefined : carry.pointer.y - carry.grab(event);
		if (!minuteAt || top === undefined) return;
		/** A block taken from a stack stands below its time: its top read where it was taken is its own start, so brought back there it writes nothing. */
		if (carry.liftAt !== null && carry.homeTop === null && initial !== undefined) carry.homeTop = minuteAt(initial - over.rect.top);
		const read = minuteAt(top - over.rect.top);
		const at = read === carry.homeTop && carry.liftAt !== null ? carry.liftAt : read;
		if (at === carry.carriedAt && containerOf(event.active) === CALENDAR) {
			carry.refused = false;
			return;
		}
		const to: Destination = { list: "day", before: null, dayOffset: api.getState().dayOffset, at };
		if (!api.getState().takes(id, to)) return refused();
		carry.refused = false;
		if (containerOf(event.active) !== CALENDAR) carry.justMoved = true;
		carry.carriedAt = at;
		api.getState().carryInto(id, to);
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
		const box = room === null ? undefined : carry.rects.get(room);
		const y = carry.pointer?.y;
		const edge = !box || y === undefined ? 0 : y < box.top + box.height * AUTO_SCROLL.threshold.y ? -1 : y > box.bottom - box.height * AUTO_SCROLL.threshold.y ? 1 : 0;
		api.getState().scrollToward(carry.heading.feed(room, y ?? 0, edge));
	};
	/**
	 * The carried card's (or plus's) level at the place it stands: told as the pointer moves and, for a card, as its place
	 * changes: a list scrolling under a still hand moves the place too, and the card is drawn and lands at that place's level (#180).
	 */
	const levelHere = (event: DragMoveEvent | DragOverEvent) => {
		const { active: lifted, over } = event;
		if (overTitle(over) !== null) return api.getState().setLiftedDepth(0);
		const container = containerOf(lifted);
		if (container === null) return api.getState().setLiftedDepth(null);
		if (container === CALENDAR) return api.getState().setLiftedDepth(0);
		const allowed = (wanted: number) => (lifted.id === PLUS ? plusCarry.level(lifted, over, wanted) : projected(lifted, over, wanted)) ?? 0;
		const depth = sideLevel(event, spotKey(container, orderAfter(lifted, over), String(lifted.id)), allowed);
		api.getState().setLiftedDepth(depth);
		if (lifted.id !== PLUS) api.getState().aim(String(lifted.id), { list: container as ListId, ...slotOf(rowsOf(container), orderAfter(lifted, over), String(lifted.id)), dayOffset: api.getState().dayOffset, depth });
	};
	const move = (event: DragMoveEvent) => {
		const { active: lifted, over } = event;
		if (over?.id === CANCEL) return isPlus(lifted.id) ? plusCarry.over(event, over) : refused();
		if (Math.hypot(event.delta.x, event.delta.y) > LONG_PRESS_TOLERANCE_PX) carry.moved = true;
		if (tree.over(event)) return;
		followEdge(over);
		if (liftedSection(lifted) !== null) return;
		if (isPlus(lifted.id)) {
			plusCarry.over(event, over);
			if (lifted.id === NEW_SLOT || over?.id === CALENDAR_TARGET) return;
		} else if (over?.id === CALENDAR_TARGET) overCalendar(event, over);
		if (!carry.refused) levelHere(event);
	};

	const start = (event: DragStartEvent) => {
		const { active: lifted } = event;
		const screen = api.getState();
		if (!screen.claim("drag")) return;
		const liftX = getEventCoordinates(event.activatorEvent)?.x ?? 0;
		carry.lift(liftX, gestureNow());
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
		const under = descendantsOf(subtree, rows, String(lifted.id));
		if (container !== null) carry.swipe = new SwipeLevel(spotKey(container, itemsOf(lifted).filter((other) => !under.has(other)), String(lifted.id)), depth, liftX, gestureNow());
		const block = container === CALENDAR ? (screen.shown.day.blocks.find((b) => b.id === String(lifted.id)) ?? null) : null;
		carry.carriedAt = block?.start ?? null;
		carry.liftAt = block?.start ?? null;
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
		if (liftedNode(lifted.id) !== null || (over && (String(over.id).startsWith(TREE_ROW) || over.id === TREE_ROOM))) return void tree.over(event);
		followEdge(over);
		if (liftedSection(lifted) !== null) return;
		if (isPlus(lifted.id)) return plusCarry.over(event, over);
		if (over?.id === CANCEL) return refused();
		if (over?.id === CALENDAR_TARGET) return overCalendar(event, over);
		/** Over a column's title the card stands where the title puts it, at the end of the list's part without a section (F159). */
		const onTitle = overTitle(over);
		if (onTitle !== null) {
			carry.refused = false;
			carry.carriedAt = null;
			return api.getState().carryInto(String(lifted.id), onTitle);
		}
		const into = crossing(lifted, over);
		if (!into) {
			/** Back over its own list the card is no longer refused: its place goes where the pointer is, as in any list. */
			if (over && (containerOf(over) === containerOf(lifted) || String(over.id) === `${LIST_TARGET}${containerOf(lifted)}`)) carry.refused = false;
			if (!carry.refused) levelHere(event);
			return;
		}
		const rows = rowsOf(into.list);
		const id = String(lifted.id);
		const order = [...into.order.slice(0, into.index), id, ...into.order.slice(into.index)];
		const to: Destination = { list: into.list as ListId, ...slotOf(rows, order, id), dayOffset: api.getState().dayOffset, depth: sideLevel(event, spotKey(into.list, order, id), (wanted) => levelBetween(levels, rows[into.index - 1], rows[into.index], wanted)) };
		if (!api.getState().takes(id, to)) return refused();
		carry.refused = false;
		carry.carriedAt = null;
		carry.justMoved = true;
		api.getState().carryInto(id, to);
	};
	const end = (event: DragEndEvent) => {
		const { active: lifted, over } = event;
		setActive(null);
		const screen = api.getState();
		if (tree.end(event, tick)) return;
		if (lifted.id === PLUS) screen.endCarry("nowhere");
		if (isPlus(lifted.id)) return plusCarry.drop(event, landed);
		const onRow = screen.treeOver;
		if (onRow !== null) {
			tick();
			screen.carryOnNode(onRow);
			return screen.drop(String(lifted.id), null);
		}
		/** Let go over a list, the carry ends there and the filter it opened stays; anywhere else it ends nowhere, the lift's filter back (F225). */
		screen.endCarry(containerOf(lifted) !== null && over !== null && !carry.refused ? "dropped" : "nowhere");
		dropCard(event);
	};
	/** A card let go: where the list or the calendar under it puts it, or back home. */
	const dropCard = (event: DragEndEvent) => {
		const { active: lifted, over } = event;
		const id = String(lifted.id);
		const container = containerOf(lifted);
		if (api.getState().gesture !== "drag") return;
		if (container === null || carry.refused) return api.getState().drop(id, null);
		/**
		 * Held and let go unmoved (the plugin's hold): a task on the calendar is selected with its menu open (F106), a card's
		 * menu opens under the mouse (the plugin's mouse long tap); it goes back where it was. The row opens it as its tap
		 * does, from the row the press began on.
		 */
		if (!carry.moved && origin !== null && origin.container === container) {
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
			const at = carry.carriedAt;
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
			<BodyPortal doc={doc}>
				<DragOverlay className="tc-overlay" dropAnimation={flies ? DROP_ANIMATION : null}>
					{active === PLUS ? plus : active === NEW_SLOT ? null : active && liftedNode(active) !== null ? project(liftedNode(active)!) : active ? <Carried id={active} carried={carried} /> : null}
				</DragOverlay>
			</BodyPortal>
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

