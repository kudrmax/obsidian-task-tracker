import type { Virtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useRef } from "react";
import { inReach, inSight, NO_HOLD, type Placed, revealing, type ScrollHold, scrollHold, type Stand, standing } from "./listStand";

/** A row as the list draws it: what `useListScroll` needs of it. */
export interface ScrollRow {
	readonly kind: string;
	readonly id: string;
}

export interface ListScroll {
	readonly drawn: readonly ScrollRow[];
	/** The room its rows show in is the list's height less this foot. */
	readonly foot: number;
	/** The top's fade: a row brought into sight stands under it. */
	readonly fade: number;
	/** The field open in this list: which one (`entrySeq`) and the task it renames; null without one. */
	readonly field: { readonly seq: number; readonly renaming: string | null } | null;
	/** A card or the plus is carried: the rows make room under the finger, and the scroll is the drag's. */
	readonly carried: boolean;
}

/** A field open, or just closed: how the list stood before it, and where the field was. */
interface Typing {
	readonly seq: number;
	readonly at: number;
	readonly size: number;
	/** The room the list showed its rows in: a phone's keyboard takes most of it (#192). */
	readonly view: number;
	readonly before: Stand;
	/** Gone on after Enter: the task written comes in over it, a moment after the field moved on. */
	readonly on: boolean;
	/** The rows as the field closed: the task written comes into its slot a moment later. */
	readonly closed: ReadonlySet<string> | null;
}

interface Last {
	readonly drawn: readonly ScrollRow[];
	readonly stand: Stand;
	readonly carried: boolean;
	readonly typing: Typing | null;
	readonly hold: ScrollHold;
}

interface Aim {
	readonly to: number;
	readonly smooth: boolean;
	readonly typing: Typing | null;
}

const NOTHING: Last = { drawn: [], stand: { rows: [], offset: 0 }, carried: false, typing: null, hold: NO_HOLD };

/** The rows without the room a field takes: `field` stands as tall as the card it renames, or not at all. */
function withoutField(rows: readonly Placed[], at: number, renamed: Placed | undefined): readonly Placed[] {
	if (at < 0) return rows;
	const extra = rows[at].size - (renamed?.size ?? 0);
	return rows.flatMap((row, i) => (i < at ? [row] : i > at ? [{ ...row, start: row.start - extra }] : renamed ? [{ ...renamed, start: row.start }] : []));
}

export interface ListStands {
	readonly height: number;
	/** A finger or a wheel scrolls the list: told by the list's own events, so the editor's scroll after its caret is never taken for it (#182). */
	readonly onFinger: () => void;
}

/**
 * The one owner of where a list stands scrolled as its rows change (spec, «Scroll»; #131, #169, #170, #181, #182), by
 * three rules (`listStand`):
 * - the cards in sight that stay in the list stay where they are on the screen (`standing`);
 * - with none of them left the list comes to its end, never to an empty screen (`inReach`);
 * - a field is followed as it opens, grows and goes on after Enter (`revealing`), always from the place the list stood at
 *   before it: closed, the list is back there, the task written in sight; gone on after Enter, the place is the new one.
 * The finger's own scroll is its own: it moves the place the list goes back to. Returns the height the list draws, its rows'
 * and the room held under them (`scrollHold`) while cards stand over it.
 */
export function useListScroll(virtualizer: Virtualizer<HTMLDivElement, Element>, { drawn, foot, fade, field, carried }: ListScroll): ListStands {
	const last = useRef<Last>(NOTHING);
	/** The scroll of a draw not committed yet: drawn again, it starts from the same place. */
	const drawing = useRef<{ readonly last: Last; readonly offset: number } | null>(null);
	const view = (virtualizer.scrollRect?.height ?? Number.POSITIVE_INFINITY) - foot;
	/** The list's own smooth scroll, until it rests: `on`, whether it has set off. */
	const gliding = useRef<{ readonly to: number; readonly on: boolean } | null>(null);
	const finger = useRef(false);
	const onFinger = useCallback(() => void (finger.current = true), []);
	const glides = (): boolean => gliding.current !== null;
	const places = (): readonly Placed[] => {
		virtualizer.getTotalSize();
		return drawn.map(({ id, kind }, i) => ({ id, card: kind === "task", start: virtualizer.measurementsCache[i]?.start ?? 0, size: virtualizer.measurementsCache[i]?.size ?? 0 }));
	};

	const aim = (offset: number, rows: readonly Placed[]): Aim => {
		const { drawn: had, stand, carried: wasCarried, typing: was } = last.current;
		/** What the finger scrolled since the last draw moves the place before the field with it. */
		const moved = glides() || !finger.current ? 0 : offset - stand.offset;
		/** The editor scrolled the list itself, to its caret. */
		const strayed = !glides() && !finger.current && offset !== stand.offset;
		const typing = was && moved !== 0 ? { ...was, before: { ...was.before, offset: Math.max(0, was.before.offset + moved) } } : was;
		if (carried || wasCarried || !Number.isFinite(view)) return { to: offset, smooth: false, typing: null };
		if (field) {
			const at = drawn.findIndex((row) => row.kind === "entry");
			if (at < 0) return { to: offset, smooth: false, typing };
			const { size } = rows[at];
			const open = typing && !typing.closed ? typing : null;
			const before = open?.before ?? { rows: stand.rows, offset };
			const next: Typing = { seq: field.seq, at, size, view, before, on: open !== null && (open.on || open.seq !== field.seq), closed: null };
			if (open && open.seq === field.seq && open.at === at && open.size === size && open.view === view && !strayed) {
				return { to: drawn === had ? offset : standing({ rows: stand.rows, offset }, rows, view), smooth: false, typing: next };
			}
			if (open && open.seq === field.seq && size > view) {
				/** Taller than the room: its end is followed while it was in sight, else it stands where the editor's caret is. */
				const was = stand.rows[open.at];
				const atEnd = (open.size !== size || open.view !== view) && was !== undefined && was.start + was.size <= stand.offset + open.view + 1;
				const within = offset < rows[at].start + size && offset + view > rows[at].start;
				return { to: !atEnd && within ? offset : rows[at].start + size - view, smooth: false, typing: next };
			}
			const renamed = field.renaming === null ? undefined : before.rows.find((row) => row.id === field.renaming);
			const without = withoutField(rows, at, renamed);
			const to = revealing(standing(before, without, view), rows[at], view, fade);
			if (!open || !next.on || (open.seq === field.seq && open.at === at)) return { to, smooth: false, typing: next };
			/** Gone on after Enter: the place to go back to is the new one, with the task just written in sight. */
			const end = Math.max(0, virtualizer.getTotalSize() - (rows[at].size - (renamed?.size ?? 0)) - view);
			return { to, smooth: open.seq !== field.seq && to < offset, typing: { ...next, before: { rows: without, offset: Math.min(to, end) } } };
		}
		if (!typing) return { to: drawn === had ? offset : inReach(standing({ rows: stand.rows, offset }, rows, view), rows, virtualizer.getTotalSize(), view), smooth: false, typing: null };
		const written = drawn[typing.at];
		const known = typing.closed ?? new Set([...had, ...typing.before.rows].map((row) => row.id));
		const came = written !== undefined && written.kind === "task" && !known.has(written.id);
		if (typing.closed && drawn === had) return { to: offset, smooth: false, typing };
		if (typing.closed && !came) return { to: inReach(standing({ rows: stand.rows, offset }, rows, view), rows, virtualizer.getTotalSize(), view), smooth: false, typing: null };
		const back = standing(typing.before, rows, view);
		const to = inReach(came ? revealing(back, rows[typing.at], view, fade) : back, rows, virtualizer.getTotalSize(), view);
		/** A short way back glides; a far one is there at once, as it went, so the next tap finds its card standing. */
		return { to, smooth: to !== offset && Math.abs(to - offset) <= view / 2, typing: came ? null : { ...typing, closed: known } };
	};

	const from = drawing.current?.last === last.current ? drawing.current.offset : (virtualizer.scrollOffset ?? 0);
	const rows = places();
	const drawnAim = aim(from, rows);
	/** Drawn at once at its new place: the rows in sight there are the ones mounted, so none leaves and comes back. */
	drawing.current = { last: last.current, offset: from };
	if (!drawnAim.smooth && drawnAim.to !== from) virtualizer.scrollOffset = drawnAim.to;
	const holdFor = ({ to, smooth }: Aim, placed: readonly Placed[]): ScrollHold => {
		const offset = smooth ? from : to;
		const stands = smooth || glides() || field !== null || placed.some((row) => inSight(row, offset, view));
		return scrollHold(last.current.hold, virtualizer.getTotalSize(), offset, view, stands);
	};
	const hold = holdFor(drawnAim, rows);

	useLayoutEffect(() => {
		/** The rows just mounted are measured by now: the place is reckoned again from their own heights. */
		const measured = places();
		const { to, smooth, typing } = aim(from, measured);
		const glide = gliding.current;
		if (glide) gliding.current = Math.abs(glide.to - from) < 1 || (glide.on && !virtualizer.isScrolling) ? null : { ...glide, on: glide.on || virtualizer.isScrolling };
		if (to !== from) {
			gliding.current = smooth ? { to, on: false } : null;
			virtualizer.scrollToOffset(to, { behavior: smooth ? "smooth" : "auto" });
			if (!smooth) virtualizer.scrollOffset = to;
		}
		last.current = { drawn, stand: { rows: measured, offset: smooth ? from : to }, carried, typing, hold };
		drawing.current = null;
		if (!virtualizer.isScrolling) finger.current = false;
	});
	/** While a field is open its growth is this hook's alone: the virtualizer would take it for a row gone off the top and scroll on past it (#191). */
	virtualizer.shouldAdjustScrollPositionOnItemSizeChange = field ? (item) => item.key !== "entry" && item.end <= (virtualizer.scrollOffset ?? 0) : undefined;
	return { height: Math.max(hold.total, hold.floor), onFinger };
}
