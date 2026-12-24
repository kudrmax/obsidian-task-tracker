import { type CSSProperties, memo, type MouseEvent, type RefObject, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DESIGN, PROPERTY } from "../../shared/design";
import { CalendarBlocks, SortableRow } from "../drag/rows";
import { useCalendarDrop, useNewSlot } from "../drag/targets";
import { type Edge, useResize } from "../gestures/Resize";
import { hourOf, type RoomMeasure, useCalendarZoom } from "../gestures/Zoom";
import { Pinned, pressedIn, secondaryClick, useMenuFrom } from "../layers/Layers";
import { pressMark } from "../layers/press";
import { CARD, deepestLevel, type EventBox, layEvents, layTasks, opening, type Shade, shadesOn, type Stretch, type TaskBox, titleHiddenBy } from "../layout/calendar";
import { useDrawnBox } from "../layout/columns";
import { TimeScale } from "../layout/timeScale";
import { useRules } from "../rules";
import { type DayTurn, DayTurnContext } from "../gestures/FollowRibbon";
import type { AllDayEvent, Block, DayData, DayEvent, EventPaint, Now } from "../port";
import { type BlockLook, DayContext, layerOf, useData, useScreen, useScreenApi } from "../store";
import { Card } from "./Card";
import { useHost } from "./host";
import { MovingBox, MovingRow, MovingRows } from "./MovingRow";
import { EntryField } from "./QuickAdd";
import { type DayOffset, DaySlide } from "./Slide";

const px = (n: number) => `${n}px`;
const at = (minute: number, scale: TimeScale) => ({ [PROPERTY.y]: px(scale.y(minute)) }) as CSSProperties;
const boxStyle = (box: TaskBox, z: number) => ({ [PROPERTY.y]: px(box.top), [PROPERTY.length]: px(box.height), [PROPERTY.x]: px(box.left), [PROPERTY.stackZ]: String(z) }) as CSSProperties;
const stackStyle = (z: number) => ({ [PROPERTY.stackZ]: String(z) }) as CSSProperties;
/** An event's paint in both themes, as the port gives it: the stylesheet shows the theme's own. */
export const paintStyle = (paint: EventPaint) =>
	({
		[PROPERTY.eventBgDark]: paint.dark.bg,
		[PROPERTY.eventBarDark]: paint.dark.bar,
		[PROPERTY.eventTextDark]: paint.dark.text,
		[PROPERTY.eventBgLight]: paint.light.bg,
		[PROPERTY.eventBarLight]: paint.light.bar,
		[PROPERTY.eventTextLight]: paint.light.text,
	}) as CSSProperties;

/**
 * The shown day's calendar (spec, «Time scale»; the design's «Правая колонка — календарь дня» and «Задачи на таймлайне»):
 * its hours and their finer marks, the now line on today, the all-day events over it, its events, its timed tasks as
 * cards stacked by the calendar's layout, each placed by the one time scale at the zoom, the all-day rows on a band over
 * it. It scrolls natively between the day's ends; today opens with the now line at the middle of what a person sees of it
 * as far as those ends let it, another day on the hour the port names, revealed by the browser (`scrollIntoView`).
 * It is a drop target holding its blocks (`useCalendarDrop`, `CalendarBlocks`): a block is carried like a card, and a
 * card carried over it stands as the card it will be, its start written on its dashed place. A long press on empty time
 * lifts a new task's place there (`useNewSlot`); a pinch zooms it at the pointer (`useCalendarZoom`); a tap or a long press on a task
 * opens its menu and selects it, its two dots resizing it (`useResize`).
 */
export const Timeline = memo(function Timeline() {
	const day = useData((d) => d.day);
	const now = useScreen((s) => s.now);
	const zoom = useScreen((s) => s.zoom);
	const { extra } = useNewPlace(true);
	const dayOffset = useScreen((s) => s.dayOffset);
	const own = useContext(DayContext);
	const turn = useContext(DayTurnContext);
	const { zoomMost } = useHost();
	const [measured, setMeasured] = useState<RoomMeasure | null>(null);
	const rules = useRules();
	const scale = useMemo(() => new TimeScale(hourOf(zoom, measured?.fit ?? null, zoomMost), (minute, hourPx, tolerancePx) => rules.snap(minute, hourPx, tolerancePx)), [zoom, measured, zoomMost, rules]);
	/** Before the room is measured the zoom kept says it, so a calendar opened at the whole day has its foot from the first frame. */
	const isWholeDay = measured ? scale.hourPx <= measured.fit : zoom === "wholeDay";
	/** How many insets in the calendar's width lets a card stand (#153). */
	const [deepest, setDeepest] = useState(Infinity);
	const { drawn } = useDayLayout(day, extra, scale, deepest);
	const ids = useMemo(() => drawn.map(({ block }) => block.id), [drawn]);
	const room = useRef<HTMLDivElement | null>(null);
	const foot = useRef<HTMLDivElement | null>(null);
	const fitFoot = useRef<HTMLDivElement | null>(null);
	const extraRows = Math.max(0, day.allDay.length - 1);
	/** The start a task's top `y` pixels under the day's top takes. */
	const minuteAt = useCallback((y: number) => scale.start(y), [scale]);
	const drop = useCalendarDrop(minuteAt);
	const slot = useNewSlot();
	const measure = useCalendarZoom(room, foot, fitFoot, extraRows, scale, zoomMost, setMeasured);
	const setRoom = useCallback(
		(element: HTMLDivElement | null) => {
			room.current = element;
			drop.room(element);
			measure(element);
		},
		[drop.room, measure],
	);
	const setCanvas = useCallback(
		(element: HTMLDivElement | null) => {
			drop.canvas(element);
			slot.ref(element);
		},
		[drop.canvas, slot.ref],
	);
	/**
	 * Where the calendar opens, worked out once the room is measured, for the day it opened on: today with the now line at
	 * its share of what a person sees, as far as the day's ends let it (the scroll stops at them: no room is ever kept over
	 * the first hour or under the last); another day on the port's hour. Days turned to by a finger keep the hours where
	 * they stand (the plugin's «заголовок и часы стоят»).
	 */
	const [opened] = useState(() => ({ minute: now.minute, isToday: day.isToday, opensAt: day.opensAt }));
	const opens = useMemo(() => (measured && opened.isToday ? opening(scale.y(opened.minute), DESIGN.dayHours * scale.hourPx, measured.visible) : null), [measured, opened, scale]);
	/** The browser's reveal of a mark: put at the top of the room, less its scroll margin. */
	const reveal = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: "start", inline: "nearest" }), []);
	/** The day drawn: the one this calendar shows; as the days turn, while it changes on the list's landing, the day going out and the one coming in (`dayChange.ts`). */
	const shownDay = turn ? turn.shown : (own ?? dayOffset);
	const change = turn?.change ?? null;
	const outOffset = turn?.out ?? null;
	const inOffset = turn?.in ?? null;
	/** An hour's label gives way to the now line while today is drawn. */
	const todayDrawn = day.isToday;
	const nearNow = (minute: number) => todayDrawn && Math.abs(scale.y(minute) - scale.y(now.minute)) < TimeScale.NEAR_NOW;
	const marks = useMemo(() => scale.marks(), [scale]);
	const canvas = { [PROPERTY.hour]: px(scale.hourPx) } as CSSProperties;
	/** The context is the day's region's React key too: another project draws the calendar's tasks in place (principle 3). */
	const context = useScreen((s) => s.contextSeq);
	const layers = change
		? [<DayItems key={`${change.from}:${context}`} day={change.from} turn={turn} offset={outOffset} scale={scale} deepest={deepest} shown={false} now={now} />, <DayItems key={`${change.to}:${context}`} day={change.to} turn={turn} offset={inOffset} scale={scale} deepest={deepest} shown now={now} />]
		: [<DayItems key={`${shownDay}:${context}`} day={shownDay} turn={turn} offset={null} scale={scale} deepest={deepest} shown now={now} />];
	return (
		<CalendarBlocks ids={ids}>
			<AllDayBand days={change ? [[change.from, outOffset], [change.to, inOffset]] : [[shownDay, null]]} turn={turn} />
			<div className={`tc-timeline${isWholeDay ? " is-whole-day" : ""}`} data-timeline="" data-hour-px={scale.hourPx} data-step={scale.step} style={{ [PROPERTY.allDayExtraRows]: String(extraRows) } as CSSProperties} ref={setRoom}>
				<DeepestLevel room={room} set={setDeepest} />
				<div className="tc-foot-probe" ref={foot} />
				<div className="tc-foot-probe is-fit" ref={fitFoot} />
				<div className="tc-canvas" style={canvas} ref={setCanvas} {...slot.listeners}>
					{day.hours.map((label, hour) => (
						<div key={hour} className="tc-hour-mark">
							<div className={`tc-hour-label${nearNow(hour * 60) ? " is-hidden" : ""}`} style={at(hour * 60, scale)} data-hour={label}>
								{label}
							</div>
							<div className="tc-hour-line" style={at(hour * 60, scale)} />
						</div>
					))}
					{marks.map((mark) => (
						<div key={mark.minute} className="tc-hour-mark">
							{mark.label === null ? null : (
								<div className={`tc-hour-label is-minor${nearNow(mark.minute) ? " is-hidden" : ""}`} style={at(mark.minute, scale)}>
									{mark.label}
								</div>
							)}
							<div className="tc-hour-line is-minor" style={at(mark.minute, scale)} />
						</div>
					))}
					{measured === null ? null : opened.isToday ? (
						<div key="now" className="tc-reveal" style={{ ...at(opened.minute, scale), [PROPERTY.anchorOffset]: px(opens?.above ?? 0) } as CSSProperties} ref={reveal} />
					) : (
						<div key="opens" className="tc-reveal" style={{ ...at(opened.opensAt, scale), [PROPERTY.anchorOffset]: px(DESIGN.labelLift) } as CSSProperties} ref={reveal} />
					)}
					{turn ? layers : <DayContext.Provider value={own}>{layers}</DayContext.Provider>}
				</div>
			</div>
		</CalendarBlocks>
	);
});

/**
 * Tells the calendar how many insets in its width lets a card stand (`deepestLevel`): apart from it, so a divider pulled
 * draws the calendar again only when that number changes, not at every pixel.
 */
function DeepestLevel({ room, set }: { readonly room: RefObject<HTMLElement | null>; readonly set: (deepest: number) => void }) {
	const width = useDrawnBox(room)?.width ?? null;
	const deepest = width === null ? null : deepestLevel(width - DESIGN.itemsLeft - DESIGN.itemsRight - DESIGN.itemInset);
	useLayoutEffect(() => {
		if (deepest !== null) set(deepest);
	}, [deepest, set]);
	return null;
}

/** The day's items laid out: its events, its blocks with the new task's place, and the blocks in one order by id. */
function useDayLayout(day: DayData, extra: number | null, scale: TimeScale, deepest: number) {
	const events = useMemo(() => layEvents(day.events, scale), [day.events, scale]);
	const boxes = useMemo(() => layTasks([...day.blocks.map((b) => ({ start: b.start, length: b.length })), ...(extra === null ? [] : [{ start: extra, length: null }])], events, scale, CARD, deepest), [day.blocks, extra, events, scale, deepest]);
	const hidden = useMemo(() => events.map((event) => titleHiddenBy(event, boxes)), [events, boxes]);
	/**
	 * The blocks drawn in one order whatever their times (by id): each is placed by its own box, and a node the browser moves
	 * among its siblings drops its running glide; which lies over which is its rank in the stack.
	 */
	const drawn = useMemo(() => day.blocks.map((block, index) => ({ block, box: boxes[index] })).sort((a, b) => (a.block.id < b.block.id ? -1 : a.block.id > b.block.id ? 1 : 0)), [day.blocks, boxes]);
	return { events, hidden, boxes, drawn };
}

/**
 * One day's items on the calendar: its events, its tasks stacked, the new task's place on the shown day, and its now line
 * on today. As the days turn they slide through the items' room, each seen only within it, the hours standing still.
 */
const DayItems = memo(function DayItems({ day, turn, offset, scale, deepest, shown, now }: { readonly day: number; readonly turn: DayTurn | null; readonly offset: DayOffset | null; readonly scale: TimeScale; readonly deepest: number; readonly shown: boolean; readonly now: Now }) {
	if (!turn) return <DayItemsOf day={day} offset={null} scale={scale} deepest={deepest} shown={shown} now={now} />;
	return (
		<DayContext.Provider value={day}>
			<DayItemsOf day={day} offset={offset} scale={scale} deepest={deepest} shown={shown} now={now} />
		</DayContext.Provider>
	);
});

/**
 * A new task's place on the shown day's calendar (`shown`; a day drawn beside it has none): the carried plus's minute, else
 * the open field's. It stands in the stack as a card without a length.
 */
function useNewPlace(shown: boolean): { readonly extra: number | null; readonly plusMinute: number | null } {
	const plusMinute = useScreen((s) => (shown ? s.plusMinute : null));
	const field = useScreen((s) => (shown && s.entry && s.entry.renaming === null && !s.entry.stack && s.entry.at.dayOffset === s.dayOffset ? (s.entry.at.at ?? null) : null));
	return { extra: plusMinute ?? field, plusMinute };
}

function DayItemsOf({ day: dayOf, offset, scale, deepest, shown, now }: { readonly day: number; readonly offset: DayOffset | null; readonly scale: TimeScale; readonly deepest: number; readonly shown: boolean; readonly now: Now }) {
	const day = useData((d) => d.day);
	const { extra, plusMinute } = useNewPlace(shown);
	const { events, hidden, boxes, drawn } = useDayLayout(day, extra, scale, deepest);
	/**
	 * What places the blocks, the time scale apart: the tasks' times, the events they stand beside and the new task's place.
	 * A change of it glides them; a change of scale (a zoom, a refit) draws them at once with the hour lines (Decision 196).
	 */
	const order = useMemo(() => [...day.blocks.map((b) => `${b.id}@${b.start}+${b.length}`), ...day.events.map((e) => `${e.id}@${e.start}-${e.end}`), `new@${extra}`].join(" "), [day.blocks, day.events, extra]);
	const top = events.length + boxes.length;
	const shades = useShades(boxes, day.blocks, events.length, top, plusMinute === null);
	const gone = useScreen((s) => s.gone);
	return (
		<>
			<DaySlide day={dayOf} at={null} offset={offset} window="own" className="tc-items">
				{day.events.map((event, i) => (
					<EventItem key={event.id} event={event} box={events[i]} hidden={hidden[i]} scale={scale} />
				))}
				<MovingRows gone={gone}>
					{drawn.map(({ block, box }) => (
						<BlockItem key={block.id} block={block} box={box} shades={shades.get(block.id) ?? NO_SHADES} order={order} z={events.length + box.rank} top={top} scale={scale} />
					))}
				</MovingRows>
				{extra === null ? null : <NewPlace minute={extra} box={boxes[boxes.length - 1]} z={top} field={plusMinute === null} />}
			</DaySlide>
			{day.isToday ? (
				<DaySlide day={dayOf} at={null} offset={offset} window="now" className="tc-now-lane">
					<div className="tc-now" style={at(now.minute, scale)}>
						<span className="tc-now-pill">{now.label}</span>
						<div className="tc-now-line" />
					</div>
				</DaySlide>
			) : null}
		</>
	);
}

/**
 * The all-day rows over the calendar: the band and its line stand; each day's rows slide with its items. The shown day's
 * rows hold the band's height (a shown day without any has no band); a day coming in lies over it.
 */
function AllDayBand({ days, turn }: { readonly days: readonly (readonly [number, DayOffset | null])[]; readonly turn: DayTurn | null }) {
	const rows = useData((d) => d.day.allDay);
	if (!turn || rows.length === 0) return <AllDayRows rows={rows} />;
	return (
		<div className="tc-allday-rows">
			<div className="tc-allday-backing" />
			{days.map(([day, offset], i) => (
				<DayContext.Provider key={day} value={day}>
					<AllDayOf day={day} offset={offset} lying={i < days.length - 1} />
				</DayContext.Provider>
			))}
		</div>
	);
}

function AllDayOf({ day, offset, lying }: { readonly day: number; readonly offset: DayOffset | null; readonly lying: boolean }) {
	const rows = useData((d) => d.day.allDay);
	const open = useOpenMenu();
	return (
		<DaySlide day={day} at={null} offset={offset} window="own" className={`tc-allday-day${lying ? " is-lying" : ""}`}>
			{rows.map((row) => (
				<AllDayRow key={row.id} row={row} open={open} />
			))}
		</DaySlide>
	);
}

const NO_SHADES: readonly Shade[] = [];

/**
 * The shades each block takes from the cards drawn over it (Decision 60), by its id: a card lies higher by its rank in the
 * stack, the selected or resized one and the new task's field over every other; a carried task's dashed place and the
 * new task's place neither cast nor take one.
 */
function useShades(boxes: readonly TaskBox[], blocks: readonly Block[], events: number, top: number, field: boolean): ReadonlyMap<string, readonly Shade[]> {
	const lifted = useScreen((s) => s.lifted);
	const selected = useScreen((s) => s.selected);
	const resizing = useScreen((s) => s.resizing?.id ?? null);
	return useMemo(() => {
		const height = boxes.map((box, i) => {
			const block = blocks[i];
			if (!block) return field ? top : null;
			if (block.id === lifted) return null;
			return block.id === selected || block.id === resizing ? top : events + box.rank;
		});
		const cast = shadesOn(boxes, height);
		return new Map(blocks.map((block, i) => [block.id, cast[i]]));
	}, [boxes, blocks, events, top, field, lifted, selected, resizing]);
}

/** The all-day events, a row each over the calendar (the design's «Строка событий на весь день»); a tap opens the event's menu. */
const AllDayRows = memo(function AllDayRows({ rows }: { readonly rows: readonly AllDayEvent[] }) {
	const open = useOpenMenu();
	if (rows.length === 0) return null;
	return (
		<div className="tc-allday-rows">
			<div className="tc-allday-backing" />
			{rows.map((row) => (
				<AllDayRow key={row.id} row={row} open={open} />
			))}
		</div>
	);
});

function AllDayRow({ row, open }: { readonly row: AllDayEvent; readonly open: (id: string, event: MouseEvent<HTMLElement>) => void }) {
	return (
		<div className={`tc-allday${row.past ? " is-past" : ""}`} data-event={row.id} style={paintStyle(row.paint)} onClick={(e) => open(row.id, e)} onContextMenu={(e) => secondaryClick(e) && open(row.id, e)}>
			<div className="tc-event-bar" />
			<div className="tc-allday-title">{row.title}</div>
		</div>
	);
}

/**
 * The calendar's one way to open a menu: an event's or a task's, standing over `element`, a task's copy in its `look`. A
 * tap brings it into the calendar's sight first, partly out of it as it may be (the design's «Полная карточка»); a hold
 * found it under the finger.
 */
function useCalendarMenu(): (id: string, element: Element, look?: BlockLook | null, held?: boolean) => void {
	const openMenuFrom = useMenuFrom();
	return useCallback(
		(id, element, look = null, held = false) => {
			if (!held) element.scrollIntoView({ block: "nearest" });
			openMenuFrom(id, "calendar", element, look);
		},
		[openMenuFrom],
	);
}

/** A tap on an event opens its menu, from the event's block. */
function useOpenMenu(): (id: string, event: MouseEvent<HTMLElement>) => void {
	const open = useCalendarMenu();
	return (id, event) => open(id, pressedIn(event.currentTarget, ".tc-event-block"));
}

/** An event's title room as a mask: ink where the title shows, none along the stretches it is `hidden` on. */
const showsBeside = (hidden: readonly Stretch[]) => `linear-gradient(to bottom, ${hidden.map(({ from, to }) => `var(--tc-mask-ink) ${px(from)}, transparent ${px(from)} ${px(to)}, var(--tc-mask-ink) ${px(to)}`).join(", ")})`;

/**
 * A read-only event in its calendar's colour, faded once over; a tap opens its menu. In a cluster of overlapping events it
 * stands in its lane, its title past the cluster's last lane; when an earlier title holds the line at its start, its block
 * begins on the next free line and its bar's stem runs up to its start (Decision 52).
 */
const EventItem = memo(function EventItem({ event, box, hidden, scale }: { readonly event: DayEvent; readonly box: EventBox; readonly hidden: readonly Stretch[]; readonly scale: TimeScale }) {
	const open = useOpenMenu();
	const held = box.blockTop > 0;
	const style = {
		[PROPERTY.y]: px(box.top - DESIGN.itemInset),
		[PROPERTY.length]: px(box.drawnHeight + DESIGN.itemGap),
		[PROPERTY.x]: px(box.left),
		[PROPERTY.stackZ]: String(box.layer),
		[PROPERTY.blockTop]: px(box.blockTop),
		[PROPERTY.lanesAfter]: String(box.lanesAfter),
		[PROPERTY.labelRoom]: px(box.labelRoom),
		...(hidden.length > 0 && { [PROPERTY.labelShows]: showsBeside(hidden) }),
		...paintStyle(event.paint),
	} as CSSProperties;
	return (
		<div className={`tc-item tc-event${event.past ? " is-past" : ""}${box.tiny ? " is-tiny" : ""}${held ? " is-held" : ""}`} data-event={event.id} data-own-press="" style={style} onClick={(e) => open(event.id, e)} onContextMenu={(e) => secondaryClick(e) && open(event.id, e)}>
			{held ? <div className="tc-event-stem" /> : null}
			<div className="tc-event-block">
				<div className="tc-event-bar" />
			</div>
			<div className="tc-event-label">
				<div className="tc-event-body">
					<div className="tc-item-title">{event.title}</div>
				</div>
			</div>
		</div>
	);
});

/**
 * A task on the calendar: the card of the lists at its box in the stack, gliding when the box changes, carried by dnd-kit
 * like a card; a tap opens its task's menu and selects it. Selected, it lies over every other (`top`) and its two dots are
 * pinned on it. A folded task's card is named by its next step; on the right, its start in a stack or its length when
 * shorter than the card; while a dot is pulled, the moving edge's time on a pill; carried, its dashed place writes the
 * start it will take.
 */
const BlockItem = memo(function BlockItem({ block, box, shades, order, z, top, scale }: { readonly block: Block; readonly box: TaskBox; readonly shades: readonly Shade[]; readonly order: string; readonly z: number; readonly top: number; readonly scale: TimeScale }) {
	const lifted = useScreen((s) => s.lifted === block.id);
	const fresh = useScreen((s) => s.fresh.has(block.id));
	const selected = useScreen((s) => s.selected === block.id);
	const resizing = useScreen((s) => (s.resizing?.id === block.id ? s.resizing.edge : null));
	const renaming = useScreen((s) => s.entry !== null && s.entry.renaming === block.id && !s.entry.stack && s.entry.at.at !== undefined);
	/**
	 * Its menu's block lifted away from it (Decision 120): its copy no longer over it, its dots, pinned over the menu's
	 * level, go (a pull from a dot needs the task under it, F103); they stay while the block stands over the task.
	 */
	const menuAway = useScreen((s) => layerOf(s.layers, "menu")?.id === block.id && s.menuLifted);
	const api = useScreenApi();
	const open = useCalendarMenu();
	const [element, setElement] = useState<HTMLDivElement | null>(null);
	/** Its box glides (a drop, a resize, Undo, a write read back): its dots follow it every frame meanwhile. */
	const [gliding, setGliding] = useState(false);
	const className = `tc-block${selected ? " is-selected" : ""}${resizing ? " is-resizing" : ""}${renaming ? " is-renaming" : ""}`;
	const look = { corner: box.stacked ? block.startParts : box.shortLength ? block.lengthParts : null, pill: resizing === "start" ? block.clock : resizing === "end" ? (block.endClock ?? block.clock) : null, clock: block.clock };
	return (
		<MovingRow ref={setElement} id={block.id} order={order} carried={lifted} fresh={fresh} box={box} part="block" className={className} style={stackStyle(selected || resizing ? top : z)} onGlide={setGliding}>
			<SortableRow
				id={block.id}
				placed
				onTap={(row, held) => {
					open(block.id, pressedIn(row, "[data-block]"), look, held);
					api.getState().select(block.id);
				}}
			>
				<Card id={block.id} block={look} />
			</SortableRow>
			{/* Rename on the calendar (F108): the block becomes the field over its place, growing down for a long name. */}
			{renaming ? <EntryField className="tc-block-rename" /> : null}
			{shades.length > 0 ? (
				<div className="tc-shades" aria-hidden="true">
					{shades.map((shade, i) => (
						<MovingBox key={i} className="tc-shade" box={shade} order={order} />
					))}
				</div>
			) : null}
			{(selected || resizing) && !lifted && !renaming && !menuAway && element ? <Grips block={block} reference={element} scale={scale} gliding={gliding} /> : null}
		</MovingRow>
	);
});

/** The new task's place on the calendar, carried by the plus or a long press (its start written on it), or its field once let go. */
function NewPlace({ minute, box, z, field }: { readonly minute: number; readonly box: TaskBox; readonly z: number; readonly field: boolean }) {
	const rules = useRules();
	const clock = useMemo(() => rules.clockAt(minute), [rules, minute]);
	const entrySeq = useScreen((s) => s.entrySeq);
	if (field)
		return (
			<div className="tc-block tc-calendar-entry" data-own-press="" style={boxStyle(box, z)} {...pressMark("block")}>
				<EntryField key={entrySeq} depth={0} />
				<span className="tc-field-time">{clock}</span>
			</div>
		);
	return (
		<div className="tc-block is-new-slot" style={boxStyle(box, z)} {...pressMark("block")}>
			<div className="tc-drag-source is-lifted">
				<div className="tc-block-card">
					<span className="tc-slot-time">{clock}</span>
				</div>
			</div>
		</div>
	);
}

/**
 * The selected task's two dots (F102, F103), pinned on it over every layer, the menu's backdrop too, so they can be pulled
 * while its menu is open (pulling one closes it): the top one on its top edge at the right, the bottom one on its bottom
 * edge at the left.
 */
function Grips({ block, reference, scale, gliding }: { readonly block: Block; readonly reference: Element; readonly scale: TimeScale; readonly gliding: boolean }) {
	const { layerRoot } = useHost();
	/** The task moves under its dots: pulled by one, gliding to its new box, or the screen under it slides, zooms or parts at the divider. */
	const moving = useScreen((s) => gliding || s.resizing?.id === block.id || s.gesture === "ribbon" || s.gesture === "zoom" || s.gesture === "divider");
	/**
	 * The task's menu stands its subtasks right under its copy (F107): the bottom dot lies under the stack there, as the
	 * plugin's dot on the copy lies under its stack, so neither covers a card's title (the audit's 13).
	 */
	const stacked = useScreen((s) => {
		const menu = layerOf(s.layers, "menu");
		return menu !== null && (menu.stack?.of === block.id || (menu.id === block.id && menu.model.kind === "task" && (menu.model.subtasks.length > 0 || s.entry?.stack === true)));
	});
	return (
		<>
			<Pinned reference={reference} placement="top-end" into={DESIGN.grip / 2} along={-DESIGN.gripStartRight} root={layerRoot} moving={moving}>
				<Grip block={block} edge="start" scale={scale} />
			</Pinned>
			{stacked ? null : (
				<Pinned reference={reference} placement="bottom-start" into={DESIGN.grip / 2} along={DESIGN.gripEndLeft} root={layerRoot} moving={moving}>
					<Grip block={block} edge="end" scale={scale} />
				</Pinned>
			)}
		</>
	);
}

function Grip({ block, edge, scale }: { readonly block: Block; readonly edge: Edge; readonly scale: TimeScale }) {
	const { haptics } = useHost();
	const bind = useResize(block, edge, scale, () => haptics.tap());
	return <div className="tc-grip" data-own-press="" data-grip={edge} {...bind()} />;
}
