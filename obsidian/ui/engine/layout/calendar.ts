import { DESIGN, LAYOUT } from "../../shared/design";
import { TimeScale } from "./timeScale";

/**
 * Where the calendar's tasks and events stand (spec, «Where things stand», «Time scale»): the design's «Задачи на
 * таймлайне» and «События внахлёст» laid out by the one time scale. Tasks never share the width: by start, each card on
 * its own time or one gap under the head of the one before (a stack, its start then written on the right); a card that
 * starts on a long card's body or on an event lies over it, further in. Events never share the width either: overlapping
 * ones stand in narrow lanes, their titles in lines one under another. The port says what stands where in minutes; this
 * lays it out.
 */

/** A task on the calendar in minutes from the day's start: where it is drawn, and its length (null: none, a card's height). */
export interface TaskSpan {
	readonly start: number;
	readonly length: number | null;
}

/** An event in minutes from the day's start. */
export interface EventSpan {
	readonly start: number;
	readonly end: number;
}

/** A task card's box in the calendar's items: its top and height, its left edge, and what it shows on the right. */
export interface TaskBox {
	readonly top: number;
	readonly height: number;
	readonly left: number;
	/** In a stack pushed off its times: the card writes its start. */
	readonly stacked: boolean;
	/** Its length is shorter than a card at this zoom: the card writes its length. */
	readonly shortLength: boolean;
	/** Its place in the stack, from 0: a card lying over another is drawn over it. */
	readonly rank: number;
}

/**
 * An event's box. What it spans: its top and height at its true times, how deep it lies over others (`level`, which the
 * tasks over it are indented by) and how high it lies (`layer`). How it is drawn (Max's rule of 2026-11-19, Decision 52):
 * its lane's left edge, the lanes right of it in its cluster (its title stands past them), where its block starts under
 * its top (`blockTop`: 0, or lower when an earlier title's text of the cluster reaches its start; its bar still starts at
 * its top), how tall it is drawn from its top, the room its title has under the block's top, and whether it is tiny.
 */
export interface EventBox {
	readonly top: number;
	readonly height: number;
	readonly level: number;
	readonly layer: number;
	readonly lane: number;
	readonly left: number;
	readonly lanesAfter: number;
	readonly blockTop: number;
	readonly drawnHeight: number;
	readonly labelRoom: number;
	readonly tiny: boolean;
}

/** A card's height and the gap between cards (the design's tokens at the default card size). */
export interface CardMeasure {
	readonly height: number;
	readonly gap: number;
}

export const CARD: CardMeasure = { height: DESIGN.cardHeight, gap: DESIGN.cardGap };

/** Under half a pixel off its time a card still stands on it. */
const STACK_SLACK = 0.5;

const overlayLeft = (level: number): number => (level === 0 ? DESIGN.itemInset : level * LAYOUT.overlayInset);

/** Under half a pixel below its top a block still starts on its own line. */
const LINE_SLACK = 0.5;

/** How far under its block's top an event title's text ends. */
const TITLE_TEXT = DESIGN.eventTitlePad + DESIGN.eventTitleLine;

/** The title's padding under its text less the micro gap: a title's room ends this far over its block's bottom. */
const TITLE_UNDER = DESIGN.eventTitlePad - DESIGN.eventTextGap;

/**
 * Each event's box, in the order given (Max, 2026-11-19, Decision 52). By start, the longer first on a tie, events
 * overlapping form a cluster: each one starting before the cluster's last end joins it. In a cluster the events stand in
 * lanes by start, lane i's left edge i lanes (a bar and its gap) in, the later lying higher; every title of the cluster
 * starts right of its last lane, so no title is ever covered. In start order a block starts at its event's start, or
 * lower only as far as the earlier title's text and a micro gap under it need (Max, 2026-11-19, Decision 54); its bar
 * still starts at the true start (the view draws the bar's stem above the block), and the block reaches its end or its
 * title's bottom, whichever is lower. A title's text may reach, the micro gap under it, the next block of the cluster or
 * its own block's bottom less its padding.
 * An event of no length stands at its start as tall as a tiny line (#149), no lower than the day's end.
 * A lone event is drawn as ever, tiny when shorter than a line; in a cluster every title has its whole line.
 */
export function layEvents(events: readonly EventSpan[], scale: TimeScale): EventBox[] {
	const order = events.map((span, index) => ({ span: drawnSpan(span, scale), index })).sort((a, b) => a.span.start - b.span.start || b.span.end - a.span.end);
	const levels = new Map<number, number>();
	const placed: (EventSpan & { readonly level: number })[] = [];
	for (const { span, index } of order) {
		const under = placed.filter((p) => p.start <= span.start && span.start < p.end).pop();
		const level = under ? under.level + 1 : 0;
		levels.set(index, level);
		placed.push({ ...span, level });
	}
	const clusters: { readonly members: { span: EventSpan; index: number }[]; end: number }[] = [];
	for (const item of order) {
		const last = clusters[clusters.length - 1];
		if (last && item.span.start < last.end) {
			last.members.push(item);
			last.end = Math.max(last.end, item.span.end);
		} else clusters.push({ members: [item], end: item.span.end });
	}
	const boxes: EventBox[] = new Array(events.length);
	let layer = 0;
	for (const { members } of clusters) {
		const clustered = members.length > 1;
		const drawn: { index: number; top: number; height: number; blockTop: number; bottom: number }[] = [];
		let free = -Infinity;
		for (const { span, index } of members) {
			const top = scale.y(span.start) + DESIGN.itemInset;
			const height = scale.y(span.end - span.start) - DESIGN.itemGap;
			const blockAt = clustered ? Math.max(top, free) : top;
			const blockTop = blockAt - top > LINE_SLACK ? blockAt - top : 0;
			const bottom = clustered ? Math.max(top + height, top + blockTop + DESIGN.eventLabel) : top + height;
			free = top + blockTop + TITLE_TEXT + DESIGN.eventTextGap;
			drawn.push({ index, top, height, blockTop, bottom });
		}
		drawn.forEach(({ index, top, height, blockTop, bottom }, lane) => {
			const next = drawn[lane + 1];
			const labelBottom = next ? Math.min(next.top + next.blockTop, bottom - TITLE_UNDER) : bottom - TITLE_UNDER;
			boxes[index] = {
				top,
				height,
				level: levels.get(index) ?? 0,
				layer: layer++,
				lane,
				left: DESIGN.itemInset + lane * DESIGN.eventLane,
				lanesAfter: drawn.length - 1 - lane,
				blockTop,
				drawnHeight: bottom - top,
				labelRoom: labelBottom - (top + blockTop),
				tiny: !clustered && height < LAYOUT.tinyItemHeight,
			};
		});
	}
	return boxes;
}

/** What an event takes of the day as drawn: its own minutes; of no length, a moment's height from its start. */
function drawnSpan(span: EventSpan, scale: TimeScale): EventSpan {
	if (span.end > span.start) return span;
	const length = (LAYOUT.momentHeight + DESIGN.itemGap) / scale.y(1);
	const start = Math.min(span.start, TimeScale.DAY - length);
	return { start, end: start + length };
}

/** How many overlay insets in a card may stand in items `width` wide and keep its least width. */
export function deepestLevel(width: number): number {
	return Math.max(0, Math.floor((width - DESIGN.itemInset - LAYOUT.cardLeastWidth) / LAYOUT.overlayInset));
}

/**
 * Each task card's box, in the order given (ties in that order): the stack of the design's «Задачи на таймлайне». However
 * many things a card lies over, it goes no further in than `deepest` insets (`deepestLevel`), so a narrow calendar's
 * crowded day keeps its titles (#153).
 */
export function layTasks(tasks: readonly TaskSpan[], events: readonly EventBox[], scale: TimeScale, card: CardMeasure = CARD, deepest = Infinity): TaskBox[] {
	const order = tasks.map((task, index) => ({ task, index })).sort((a, b) => a.task.start - b.task.start || a.index - b.index);
	const boxes: { -readonly [K in keyof TaskBox]: TaskBox[K] }[] = new Array(tasks.length);
	const bodies: { readonly top: number; readonly bottom: number; readonly left: number }[] = [];
	let previous: (typeof boxes)[number] | null = null;
	let headBottom = -Infinity;
	/** Nothing runs past the day's end (#62): a card or a length reaching past it stops at it, so the whole day never scrolls. */
	const floor = scale.y(TimeScale.DAY) - DESIGN.itemInset;
	for (const [rank, { task, index }] of order.entries()) {
		const natural = scale.y(task.start) + DESIGN.itemInset;
		const top = Math.min(Math.max(natural, headBottom + card.gap), floor - card.height);
		const end = task.length === null ? null : Math.min(floor, scale.y(task.start + task.length) - DESIGN.itemInset);
		const height = end === null ? card.height : Math.max(card.height, end - top);
		headBottom = top + card.height;
		const parent = bodies.filter((b) => top < b.bottom && top + card.height > b.top).pop();
		const under = events.filter((e) => top < e.top + e.height && top + height > e.top);
		const eventLeft = under.length > 0 ? overlayLeft(Math.max(...under.map((e) => e.level)) + 1) : DESIGN.itemInset;
		const furthest = Math.max(DESIGN.itemInset, deepest * LAYOUT.overlayInset);
		const left = Math.min(furthest, Math.max(parent ? parent.left + LAYOUT.overlayInset : DESIGN.itemInset, eventLeft));
		if (height > card.height) bodies.push({ top: top + card.height, bottom: top + height, left });
		const stacked = top - natural > STACK_SLACK;
		if (stacked && previous) previous.stacked = true;
		const shortLength = task.length !== null && scale.y(task.length) - DESIGN.itemGap < card.height;
		previous = boxes[index] = { top, height, left, stacked, shortLength, rank };
	}
	return boxes;
}

/** A stretch of an event's title room, down from the room's top. */
export interface Stretch {
	readonly from: number;
	readonly to: number;
}

/**
 * Where a card lying on an event leaves only a sliver of its title in sight, no wider than an overlay inset (#159): the
 * title, holding to the calendar's top as it scrolls, doesn't show there. A card further in leaves the title readable, and
 * it shows beside the card as ever. Down from the title room's top, in order, apart.
 */
export function titleHiddenBy(event: EventBox, cards: readonly TaskBox[]): Stretch[] {
	const top = event.top + event.blockTop;
	const text = event.left + event.lanesAfter * DESIGN.eventLane + DESIGN.eventBar + DESIGN.eventTitleSide;
	const hidden: { from: number; to: number }[] = [];
	const over = cards.filter((card) => card.left - text <= LAYOUT.overlayInset && card.top + card.height > top && card.top < top + event.labelRoom).sort((a, b) => a.top - b.top);
	for (const card of over) {
		const from = Math.max(0, card.top - top);
		const to = card.top + card.height - top;
		const last = hidden[hidden.length - 1];
		if (last && from <= last.to) last.to = Math.max(last.to, to);
		else hidden.push({ from, to });
	}
	return hidden;
}

/** A card lying on another, in that card's own box: where the shade it casts on it is drawn (Decision 60). */
export interface Shade {
	readonly top: number;
	readonly left: number;
	readonly height: number;
}

/**
 * The shades cast on each card (Max, 2026-11-19, Decision 60: «снизу под ней чуть темнее»): every card drawn higher
 * (`height`, its z; null: it neither casts nor takes one, as a dashed place) that crosses its time lies on it, and casts
 * its shade on it alone, never on the ground or an event. The cards share their right edge, so crossing in time is lying on it.
 */
export function shadesOn(boxes: readonly TaskBox[], height: readonly (number | null)[]): Shade[][] {
	return boxes.map((under, i) => {
		const z = height[i];
		if (z === null) return [];
		return boxes.flatMap((over, j) => {
			const above = height[j];
			if (above === null || above <= z || over.top >= under.top + under.height || under.top >= over.top + over.height) return [];
			return [{ top: over.top - under.top, left: over.left - under.left, height: over.height }];
		});
	});
}

/** Where today opens: how far under the room's top the now line stands (the reveal's scroll margin). */
export interface Opening {
	readonly above: number;
}

/**
 * Today opens with the now line at its share of what a person sees of the calendar (`visible`, above the screen's foot),
 * the day `dayHeight` tall and the line `y` down it; near the day's first or last hour the scroll stops at the day's end,
 * no room is kept over or under it (Max, 2026-11-19: the day's ends are the calendar's edges at every zoom); a day that
 * fits stands at its top.
 */
export function opening(y: number, dayHeight: number, visible: number): Opening {
	if (dayHeight + 2 * DESIGN.labelLift <= visible) return { above: DESIGN.labelLift + y };
	return { above: LAYOUT.nowFraction * visible };
}
