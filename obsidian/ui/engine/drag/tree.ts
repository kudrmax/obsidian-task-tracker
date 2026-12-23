import { arrayMove } from "@dnd-kit/sortable";
import type { LevelRange, Row } from "../port";
import { LONG_PRESS_TOLERANCE_PX } from "./sensors";

/** How far a sideways swipe goes for one level deeper or shallower (Max, 2026-11-18: «try 20»). */
export const SWIPE_STEP = 20;
/** How long the hand rests on a new spot before its sideways moves count as swipes: the way there is no swipe. */
export const SWIPE_REST_MS = 100;
/**
 * A hand rests while it stays this near where it stopped, as a long press counts it still: a finger on glass never stops
 * dead, its touch trembles a pixel or two (Max, 2026-11-29: on the phone no card dragged could be made a subtask).
 */
export const SWIPE_STILL_PX = LONG_PRESS_TOLERANCE_PX;

/**
 * The carried card's level by sideways swipes, not by where the hand is (Max, 2026-11-18). On a new spot the card is a
 * task of the row below it (its own level on its own spot). Once the hand has rested there a moment, each `SWIPE_STEP`
 * swiped right is one level deeper, left one shallower, as far as the spot allows (`allowed`, the levels between the rows
 * around it); the moves that brought the hand there count for nothing. Resting is staying within `SWIPE_STILL_PX` of where
 * the hand stopped, not standing dead still. A swipe past what the spot allows builds up nothing: from there one step back
 * is one level back.
 */
export class SwipeLevel {
	private spot: string | null;
	private level: number;
	private moved = 0;
	private resting = false;
	/** Where the hand last stopped: moves within `SWIPE_STILL_PX` of it are a resting hand's. */
	private still: number;

	/**
	 * `home`: the card's own spot, where it keeps its own `depth` (null for the plus); `from`, `lastMove`: where and when it
	 * was lifted, so the moves on its own spot count from there.
	 */
	constructor(
		private readonly home: string | null,
		private readonly depth: number,
		private from: number,
		private lastMove: number,
	) {
		this.spot = home;
		this.level = depth;
		this.still = from;
	}

	/** The level at the pointer's `x` at time `now` (ms) on `spot` (a key naming the place: a new key is a new place). */
	at(x: number, now: number, spot: string, allowed: (wanted: number) => number): number {
		if (spot !== this.spot) {
			this.spot = spot;
			this.moved = 0;
			this.resting = false;
			this.lastMove = now;
			this.still = x;
			this.level = allowed(spot === this.home ? this.depth : 0);
		}
		const dx = x - this.from;
		this.from = x;
		if (!this.resting && now - this.lastMove >= SWIPE_REST_MS) this.resting = true;
		if (Math.abs(x - this.still) > SWIPE_STILL_PX) {
			this.still = x;
			this.lastMove = now;
		}
		if (!this.resting) return this.level;
		this.moved += dx;
		while (Math.abs(this.moved) >= SWIPE_STEP) {
			const way = Math.sign(this.moved);
			const next = allowed(this.level + way);
			if (next === this.level) {
				this.moved = 0;
				break;
			}
			this.level = next;
			this.moved -= way * SWIPE_STEP;
		}
		if (this.moved !== 0 && allowed(this.level + Math.sign(this.moved)) === this.level) this.moved = 0;
		return this.level;
	}
}

/** The key of the spot `id` stands at in `order` of `list`: its neighbours. */
export function spotKey(list: string, order: readonly string[], id: string): string {
	const at = order.indexOf(id);
	return `${list}|${order[at - 1] ?? ""}|${order[at + 1] ?? ""}`;
}

/** Where a card stands in a list's order of rows: the section it is in (null: none), and the task right after it (null: none, it ends its section). */
export interface Slot {
	readonly section: string | null;
	readonly before: string | null;
}

/**
 * The slot of `id` in `order` (a list's row ids, `id` among them), by the rows around it: the section of the header (or
 * nothing) above it, and the task right below it, if a task comes before the next header.
 */
export function slotOf(rows: readonly Row[], order: readonly string[], id: string): Slot {
	const kinds = new Map(rows.map((row) => [row.id, row]));
	const at = order.indexOf(id);
	let section: string | null = null;
	for (let i = at - 1; i >= 0; i--) {
		const row = kinds.get(order[i]);
		if (row?.kind === "section") {
			section = row.section;
			break;
		}
	}
	const next = at >= 0 ? kinds.get(order[at + 1] ?? "") : undefined;
	return { section, before: next?.kind === "task" ? next.id : null };
}

/** The core's nesting, asked through the port: the levels a card may take between a card at `above` and one at `below` (null: none or a header). */
export type Levels = (above: number | null, below: number | null) => LevelRange;

/** A row's level as the nesting reads it: a task's depth; null for none or a section's header. */
const levelOf = (row: Row | undefined): number | null => (row?.kind === "task" ? row.depth : null);

/** The level a card asking for `wanted` takes between the row `above` and the row `below` its place: as near `wanted` as the core's nesting allows. */
export function levelBetween(levels: Levels, above: Row | undefined, below: Row | undefined, wanted: number): number {
	const { min, max } = levels(levelOf(above), levelOf(below));
	return Math.max(min, Math.min(max, Math.max(0, wanted)));
}

/** The level the carried card `activeId` takes when it stands where `overId` is now, asking for `wanted`. */
export function levelAt(levels: Levels, rows: readonly Row[], activeId: string, overId: string, wanted: number): number {
	const from = rows.findIndex((row) => row.id === activeId);
	if (from < 0) return 0;
	const found = rows.findIndex((row) => row.id === overId);
	const to = found < 0 ? from : found;
	const moved = arrayMove([...rows], from, to);
	return levelBetween(levels, moved[to - 1], moved[to + 1], wanted);
}

/** The core's subtree, asked through the port: where the subtree of the row at `at` ends among rows at `levels` (null: a section's header). */
export type Subtree = (levels: readonly (number | null)[], at: number) => number;

/** The rows under `id` (its subtasks, theirs…; a header's, its section's cards): they fold away while it is carried and travel with it. */
export function descendantsOf(subtree: Subtree, rows: readonly Row[], id: string): ReadonlySet<string> {
	const at = rows.findIndex((row) => row.id === id);
	if (at < 0) return new Set();
	return new Set(rows.slice(at + 1, subtree(rows.map(levelOf), at)).map((row) => row.id));
}

/** The rows as drawn while `id` is carried (dnd-kit's «Sortable tree», its `removeChildrenOf`): its subtasks folded away under it, travelling with it; the same rows when it has none. */
export function foldedUnder(subtree: Subtree, rows: readonly Row[], id: string | null): readonly Row[] {
	const under = id === null ? null : descendantsOf(subtree, rows, id);
	return !under || under.size === 0 ? rows : rows.filter((row) => !under.has(row.id));
}

/** The list's order once the carried card (at `activeIndex` of `ids`) is let go where it stands now (`overIndex`), as dnd-kit's sortable list puts it. */
export function finalOrder(ids: readonly string[], activeIndex: number, overIndex: number): readonly string[] {
	return arrayMove([...ids], activeIndex, overIndex < 0 ? activeIndex : overIndex);
}

/** The header of the section nothing is put in (`SectionRow.closed`), the list's last; null without one. */
export const closedHead = (rows: readonly { readonly id: string; readonly kind: string; readonly closed?: boolean }[]): string | null => rows.find((row) => row.closed)?.id ?? null;

/** `order` with the task `id` let go in the closed section `closed` at `level` where the port puts it: right above that section; under a task of it (a deeper level), and anywhere else, as it stands. */
export function aboveClosed(order: readonly string[], closed: string | null, id: string, level: number): readonly string[] {
	const head = closed === null ? -1 : order.indexOf(closed);
	const at = order.indexOf(id);
	return head < 0 || level > 0 || at < head ? order : arrayMove([...order], at, head);
}

/**
 * How far each row moves for the carried card to stand where `final` puts it: the room the rows before it take in the
 * final order less the room they take now, the rows in flow one under another. `heightAt` gives the height of the row at
 * an index of `ids`; each is read once, so a list of n rows costs n steps, not n per row (issue #52).
 */
export function shiftsOf(ids: readonly string[], final: readonly string[], heightAt: (index: number) => number): ReadonlyMap<string, number> {
	const index = new Map(ids.map((id, i) => [id, i]));
	const heights = ids.map((_, i) => heightAt(i));
	const shifts = new Map<string, number>();
	let now = 0;
	ids.forEach((id, i) => {
		shifts.set(id, -now);
		now += heights[i];
	});
	let then = 0;
	for (const id of final) {
		shifts.set(id, (shifts.get(id) ?? 0) + then);
		then += heights[index.get(id) ?? -1] ?? 0;
	}
	return shifts;
}

/**
 * The list's order once the lifted section (its header at `activeIndex` of `ids`, its rows folded away) is let go over the
 * header at `overIndex` (the design's «Поднятая секция»: it goes only between groups): carried up, before that header;
 * carried down, after that header's whole group, before the next header or at the list's end.
 */
export function sectionOrder(ids: readonly string[], sections: ReadonlySet<string>, activeIndex: number, overIndex: number): readonly string[] {
	if (overIndex < 0 || overIndex === activeIndex || !sections.has(ids[overIndex])) return ids;
	if (overIndex < activeIndex) return arrayMove([...ids], activeIndex, overIndex);
	let next = overIndex + 1;
	while (next < ids.length && !sections.has(ids[next])) next++;
	return arrayMove([...ids], activeIndex, next - 1);
}

/** The header the lifted section `id` stands before in `order`; null for the list's end. */
export function sectionBefore(order: readonly string[], sections: ReadonlySet<string>, id: string): string | null {
	return order.slice(order.indexOf(id) + 1).find((other) => sections.has(other)) ?? null;
}
