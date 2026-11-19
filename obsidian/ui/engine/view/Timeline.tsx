import { type CSSProperties, memo, type MouseEvent, useCallback, useMemo, useRef, useState } from "react";
import { DESIGN, PROPERTY } from "../../design";
import { CalendarBlocks, SortableRow, useCalendarDrop, useNewSlot } from "../drag/Drag";
import { type Edge, useResize } from "../gestures/Resize";
import { hourOf, type RoomMeasure, useCalendarZoom } from "../gestures/Zoom";
import { Pinned, useAnchor } from "../layers/Layers";
import { type EventBox, layEvents, layTasks, opening, type Shade, shadesOn, stackEnd, type TaskBox } from "../layout/calendar";
import { TimeScale } from "../layout/timeScale";
import type { Block, CardFace, DayData, DayEvent, EventPaint } from "../port";
import { useData, useScreen, useScreenApi } from "../store";
import { Card } from "./Card";
import { useHost } from "./host";
import { MovingRow } from "./MovingRow";
import { useLeaving } from "./leaving";
import { EntryField } from "./QuickAdd";
import { DaySlides } from "./Slide";

const px = (n: number) => `${n}px`;
const at = (minute: number, scale: TimeScale) => ({ [PROPERTY.y]: px(scale.y(minute)) }) as CSSProperties;
const boxStyle = (box: TaskBox, z: number) => ({ [PROPERTY.y]: px(box.top), [PROPERTY.length]: px(box.height), [PROPERTY.x]: px(box.left), [PROPERTY.stackZ]: String(z) }) as CSSProperties;
/** An event's paint in both themes, as the port gives it: the stylesheet shows the theme's own. */
const paintStyle = (paint: EventPaint) =>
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
	const plusMinute = useScreen((s) => s.plusMinute);
	const entry = useScreen((s) => s.entry);
	const dayOffset = useScreen((s) => s.dayOffset);
	const contextSeq = useScreen((s) => s.contextSeq);
	const { zoomMost } = useHost();
	const [measured, setMeasured] = useState<RoomMeasure | null>(null);
	const scale = useMemo(() => new TimeScale(hourOf(zoom, measured?.fit ?? null, zoomMost)), [zoom, measured, zoomMost]);
	/** A new task's place or field on the calendar stands in the stack as a card without a length. */
	const extra = plusMinute !== null ? plusMinute : entry?.at !== undefined && entry.dayOffset === dayOffset ? entry.at : null;
	const { boxes } = useDayLayout(day, extra, scale);
	const end = stackEnd(boxes);
	const placedBy = usePlacedBy(scale.hourPx, day.blocks, day.events, extra);
	/** The shown day's blocks, by id: dnd-kit's items of the calendar's container. */
	const ids = useMemo(() => day.blocks.map((block) => block.id).sort(), [day.blocks]);
	const room = useRef<HTMLDivElement | null>(null);
	const foot = useRef<HTMLDivElement | null>(null);
	/** The start a task's top `y` pixels under the day's top takes. */
	const minuteAt = useCallback((y: number) => scale.start(y), [scale]);
	const drop = useCalendarDrop(minuteAt);
	const slot = useNewSlot();
	const measure = useCalendarZoom(room, foot, scale, zoomMost, setMeasured);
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
	 * Where the calendar opens, decided by the day it opens on: today with the now line at its share of what a person sees,
	 * as far as the day's ends let it (the scroll stops at them: no room is ever kept over the first hour or under the
	 * last); another day on the hour the port names. A day turned to later keeps the hours where they stand (F44).
	 */
	const [opened] = useState(() => ({ minute: now.minute, today: day.isToday, opensAt: day.opensAt }));
	const opens = useMemo(() => (measured && opened.today ? opening(scale.y(opened.minute), DESIGN.dayHours * scale.hourPx, measured.visible) : null), [measured, opened, scale]);
	/** The browser's reveal of a mark: put at the top of the room, less its scroll margin. */
	const reveal = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: "start", inline: "nearest" }), []);
	const nearNow = (minute: number) => day.isToday && Math.abs(scale.y(minute) - scale.y(now.minute)) < TimeScale.NEAR_NOW;
	const marks = useMemo(() => scale.marks(), [scale]);
	const canvas = { [PROPERTY.hour]: px(scale.hourPx), [PROPERTY.stackEnd]: px(end) } as CSSProperties;
	return (
		<CalendarBlocks ids={ids}>
			<div className="tc-allday-window">
				<DaySlides className="tc-day-allday">{() => <AllDayRows />}</DaySlides>
			</div>
			<div className="tc-timeline" data-timeline="" data-hour-px={scale.hourPx} data-step={scale.step} style={{ [PROPERTY.allDayExtraRows]: String(Math.max(0, day.allDay.length - 1)) } as CSSProperties} ref={setRoom}>
				<div className="tc-foot-probe" ref={foot} />
				<div className={`tc-canvas${placedBy === "scale" ? " is-rescaled" : ""}`} style={canvas} ref={setCanvas} {...slot.listeners}>
					{day.hours.map((label, hour) => (
						<div key={label} className="tc-hour-mark">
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
					{measured === null ? null : opened.today ? (
						<div key="now" className="tc-reveal" style={{ ...at(opened.minute, scale), [PROPERTY.anchorOffset]: px(opens?.above ?? 0) } as CSSProperties} ref={reveal} />
					) : (
						<div key="opens" className="tc-reveal" style={{ ...at(opened.opensAt, scale), [PROPERTY.anchorOffset]: px(DESIGN.labelLift) } as CSSProperties} ref={reveal} />
					)}
					<div className="tc-items-window">
						<DaySlides className="tc-items">{(still) => <DayItems key={contextSeq} scale={scale} still={still} plusMinute={plusMinute} extra={still ? null : extra} />}</DaySlides>
					</div>
					<div className="tc-now-window">
						<DaySlides className="tc-day-now">{() => <NowLine scale={scale} />}</DaySlides>
					</div>
				</div>
			</div>
		</CalendarBlocks>
	);
});

/** A day's events and tasks laid out by the time scale, a new task's place among them (`extra`, a minute). */
function useDayLayout(day: DayData, extra: number | null, scale: TimeScale): { readonly events: readonly EventBox[]; readonly boxes: readonly TaskBox[] } {
	const events = useMemo(() => layEvents(day.events, scale), [day.events, scale]);
	const boxes = useMemo(() => layTasks([...day.blocks.map((b) => ({ start: b.start, length: b.length })), ...(extra === null ? [] : [{ start: extra, length: null }])], events, scale), [day.blocks, extra, events, scale]);
	return { events, boxes };
}

/**
 * A day's events and tasks on the calendar (the day of its region, `DayContext`): the shown day's, or the day beside it
 * while the day slides (`still`: its tasks neither carried nor tapped). A task gone from the calendar fades where it
 * stood; one new on it fades in.
 */
const DayItems = memo(function DayItems({ scale, still, plusMinute, extra }: { readonly scale: TimeScale; readonly still: boolean; readonly plusMinute: number | null; readonly extra: number | null }) {
	const day = useData((d) => d.day);
	const read = useData((d) => d.day.blocks, true);
	const fresh = useScreen((s) => s.fresh);
	const gone = useScreen((s) => s.gone);
	const { events, boxes } = useDayLayout(day, extra, scale);
	const order = useMemo(() => day.blocks.map((b) => `${b.id}@${b.start}+${b.length}`).join(" "), [day.blocks]);
	/**
	 * The blocks drawn in one order whatever their times (by id): each is placed by its own box, and a node the browser moves
	 * among its siblings drops its running glide; which lies over which is its rank in the stack.
	 */
	const drawn = useMemo(() => day.blocks.map((block, index) => ({ id: block.id, block, box: boxes[index] })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), [day.blocks, boxes]);
	const faces = useData((d) => d.cards);
	const { leaving, left } = useLeaving(drawn, read, gone, faces);
	const top = events.length + boxes.length;
	const shades = useShades(boxes, day.blocks, events.length, top, plusMinute === null);
	return (
		<>
			{day.events.map((event, i) => (
				<EventItem key={event.id} event={event} box={events[i]} scale={scale} />
			))}
			{drawn.map(({ block, box }) => (
				<BlockItem key={block.id} block={block} box={box} shades={shades.get(block.id) ?? NO_SHADES} order={order} z={events.length + box.rank} top={top} scale={scale} still={still} fresh={fresh.has(block.id)} />
			))}
			{leaving.map(({ item: { block, box }, faces: kept }) => (
				<BlockItem key={block.id} block={block} box={box} shades={NO_SHADES} order={order} z={events.length + box.rank} top={top} scale={scale} still fresh={false} kept={kept[block.id]} onLeft={() => left(block.id)} />
			))}
			{extra === null ? null : <NewPlace minute={extra} box={boxes[boxes.length - 1]} z={top} field={plusMinute === null} />}
		</>
	);
});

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

/** The now line of the region's day: today only. */
function NowLine({ scale }: { readonly scale: TimeScale }) {
	const isToday = useData((d) => d.day.isToday);
	const now = useScreen((s) => s.now);
	if (!isToday) return null;
	return (
		<div className="tc-now" style={at(now.minute, scale)}>
			<span className="tc-now-pill">{now.label}</span>
			<div className="tc-now-line" />
		</div>
	);
}

/**
 * Why the blocks stand where they are drawn: the scale last changed (a zoom, a refit), or what the day holds (a task
 * dropped, resized, written back, a new task's place, an event that stacks them). A change of scale is no move: drawn by
 * it, the blocks stand on the grid in the same frame as the hour lines, never gliding behind them (Max, 2026-11-19); a
 * change of what the day holds lets them glide again. It holds until the other changes, not for one render only, so a
 * render that changes neither keeps the blocks where the last change put them, without a glide.
 */
function usePlacedBy(hourPx: number, blocks: readonly Block[], events: readonly DayEvent[], extra: number | null): "scale" | "data" {
	const [placed, setPlaced] = useState({ hourPx, blocks, events, extra, by: "data" as "scale" | "data" });
	if (placed.hourPx !== hourPx || placed.blocks !== blocks || placed.events !== events || placed.extra !== extra) {
		const by = placed.hourPx !== hourPx ? "scale" : "data";
		setPlaced({ hourPx, blocks, events, extra, by });
		return by;
	}
	return placed.by;
}

/** The all-day events, a row each over the calendar (the design's «Строка событий на весь день»); a tap opens the event's menu. */
const AllDayRows = memo(function AllDayRows() {
	const rows = useData((d) => d.day.allDay);
	const open = useOpenMenu();
	if (rows.length === 0) return null;
	return (
		<div className="tc-allday-rows">
			<div className="tc-allday-backing" />
			{rows.map((row) => (
				<div key={row.id} className={`tc-allday${row.past ? " is-past" : ""}`} data-event={row.id} style={paintStyle(row.paint)} onClick={(e) => open(row.id, e)}>
					<div className="tc-event-bar" />
					<div className="tc-allday-title">{row.title}</div>
				</div>
			))}
		</div>
	);
});

/** A tap on an event or a task opens its menu, from the element tapped. */
function useOpenMenu(): (id: string, event: MouseEvent<HTMLElement>) => void {
	const api = useScreenApi();
	const anchor = useAnchor();
	return (id, event) => {
		anchor.current = event.currentTarget;
		api.getState().openMenu(id);
	};
}

/**
 * A read-only event in its calendar's colour, faded once over; a tap opens its menu. In a cluster of overlapping events it
 * stands in its lane, its title past the cluster's last lane; when an earlier title holds the line at its start, its block
 * begins on the next free line and its bar's stem runs up to its start (Decision 52).
 */
const EventItem = memo(function EventItem({ event, box, scale }: { readonly event: DayEvent; readonly box: EventBox; readonly scale: TimeScale }) {
	const open = useOpenMenu();
	const held = box.blockTop > 0;
	const style = {
		...at(event.start, scale),
		[PROPERTY.length]: px(box.drawnHeight + DESIGN.itemGap),
		[PROPERTY.x]: px(box.left),
		[PROPERTY.stackZ]: String(box.layer),
		[PROPERTY.blockTop]: px(box.blockTop),
		[PROPERTY.lanesAfter]: String(box.lanesAfter),
		[PROPERTY.labelRoom]: px(box.labelRoom),
		...paintStyle(event.paint),
	} as CSSProperties;
	return (
		<div className={`tc-item tc-event${event.past ? " is-past" : ""}${box.tiny ? " is-tiny" : ""}${held ? " is-held" : ""}`} data-event={event.id} data-own-press="" style={style} onClick={(e) => open(event.id, e)}>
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
const BlockItem = memo(function BlockItem({ block, box, shades, order, z, top, scale, still, fresh, kept, onLeft }: { readonly block: Block; readonly box: TaskBox; readonly shades: readonly Shade[]; readonly order: string; readonly z: number; readonly top: number; readonly scale: TimeScale; readonly still: boolean; readonly fresh: boolean; readonly kept?: CardFace; readonly onLeft?: () => void }) {
	const lifted = useScreen((s) => s.lifted === block.id);
	const selected = useScreen((s) => s.selected === block.id);
	const resizing = useScreen((s) => (s.resizing?.id === block.id ? s.resizing.edge : null));
	const api = useScreenApi();
	const anchor = useAnchor();
	const [element, setElement] = useState<HTMLDivElement | null>(null);
	const className = `tc-block${selected ? " is-selected" : ""}${resizing ? " is-resizing" : ""}`;
	const look = { step: block.step, corner: box.stacked ? block.startParts : box.shortLength ? block.lengthParts : null, pill: resizing === "start" ? block.clock : resizing === "end" ? (block.endClock ?? block.clock) : null, clock: block.clock };
	return (
		<MovingRow ref={setElement} id={block.id} order={order} carried={lifted} fresh={fresh} leaving={onLeft !== undefined} onLeft={onLeft} placed className={className} style={boxStyle(box, selected || resizing ? top : z)}>
			<SortableRow
				id={block.id}
				placed
				still={still}
				onTap={(target) => {
					anchor.current = target;
					api.getState().openMenu(block.id);
					api.getState().select(block.id);
				}}
			>
				<Card id={block.id} block={look} kept={kept} />
			</SortableRow>
			{shades.length > 0 ? (
				<div className="tc-shades" aria-hidden="true">
					{shades.map((shade, i) => (
						<div key={i} className="tc-shade" style={{ [PROPERTY.y]: px(shade.top), [PROPERTY.x]: px(shade.left), [PROPERTY.length]: px(shade.height) } as CSSProperties} />
					))}
				</div>
			) : null}
			{(selected || resizing) && !lifted && !still && element ? <Grips block={block} reference={element} scale={scale} /> : null}
		</MovingRow>
	);
});

/** The new task's place on the calendar, carried by the plus or a long press (its start written on it), or its field once let go. */
function NewPlace({ minute, box, z, field }: { readonly minute: number; readonly box: TaskBox; readonly z: number; readonly field: boolean }) {
	const clock = useScreen((s) => s.clockOf(minute));
	const entrySeq = useScreen((s) => s.entrySeq);
	if (field)
		return (
			<div className="tc-block tc-calendar-entry" data-own-press="" style={boxStyle(box, z)}>
				<EntryField key={entrySeq} depth={0} />
				<span className="tc-field-time">{clock}</span>
			</div>
		);
	return (
		<div className="tc-block is-new-slot" style={boxStyle(box, z)}>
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
function Grips({ block, reference, scale }: { readonly block: Block; readonly reference: Element; readonly scale: TimeScale }) {
	const { layerRoot } = useHost();
	return (
		<>
			<Pinned reference={reference} placement="top-end" into={DESIGN.grip / 2} along={-DESIGN.gripStartRight} root={layerRoot}>
				<Grip block={block} edge="start" scale={scale} />
			</Pinned>
			<Pinned reference={reference} placement="bottom-start" into={DESIGN.grip / 2} along={DESIGN.gripEndLeft} root={layerRoot}>
				<Grip block={block} edge="end" scale={scale} />
			</Pinned>
		</>
	);
}

function Grip({ block, edge, scale }: { readonly block: Block; readonly edge: Edge; readonly scale: TimeScale }) {
	const { haptics } = useHost();
	const bind = useResize(block, edge, scale, () => haptics.tap());
	return <div className="tc-grip" data-own-press="" data-grip={edge} {...bind()} />;
}
