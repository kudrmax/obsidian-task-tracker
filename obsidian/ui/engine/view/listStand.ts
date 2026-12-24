/** A drawn row as the virtualizer places it: a task's card is what the eye holds on to; the field, a header, the plus are not. */
export interface Placed {
	readonly id: string;
	readonly card: boolean;
	readonly start: number;
	readonly size: number;
}

/** A list as it stood: its rows' places and its scroll. */
export interface Stand {
	readonly rows: readonly Placed[];
	readonly offset: number;
}

/** Whether a card stands in the room the list shows, `view` tall, scrolled `offset`. */
export const inSight = (row: Placed, offset: number, view: number): boolean => row.card && row.start + row.size > offset && row.start < offset + view;

/**
 * The scroll at which a changed list stands as it stood (#181, #182): the cards that were in sight and are still in it
 * keep their place on the screen, held by the cards and never by the pixels. While one of them has not moved in the list the
 * scroll stays; else it goes with the topmost of them. With none of them left it stays too, for `inReach` to bring to
 * the list's end. A list at its top stays at its top: what comes in there is seen.
 */
export function standing(was: Stand, now: readonly Placed[], view: number): number {
	if (was.offset <= 0) return was.offset;
	const starts = new Map(now.map((row) => [row.id, row.start]));
	const kept = was.rows.filter((row) => inSight(row, was.offset, view) && starts.has(row.id));
	if (kept.length === 0 || kept.some((row) => starts.get(row.id) === row.start)) return was.offset;
	return Math.max(0, was.offset + starts.get(kept[0].id)! - kept[0].start);
}

/** The scroll nearest to `offset` with `row` whole in sight, clear of the top's `fade`; a row taller than the view shows its end, where it is typed. */
export function revealing(offset: number, row: Placed, view: number, fade: number): number {
	if (row.start + row.size > offset + view) return row.start + row.size - view;
	if (row.start < offset + fade) return Math.max(0, row.start - fade);
	return offset;
}

/** `offset`, or the list's end when no card would be in sight there: a list with cards never looks empty (#169, #181). */
export function inReach(offset: number, rows: readonly Placed[], total: number, view: number): number {
	return rows.some((row) => inSight(row, offset, view)) ? offset : Math.min(offset, Math.max(0, total - view));
}

/** What a list keeps of its last draw to hold its room: its rows' total height, and the room it holds while scrolled `at`. */
export interface ScrollHold {
	readonly total: number;
	readonly floor: number;
	readonly at: number;
}

export const NO_HOLD: ScrollHold = { total: 0, floor: 0, at: 0 };

/**
 * Room kept under a scrolled list's last row when rows go away at its end (F66; the plugin's `ScrollHold`): the browser
 * would pull the scroll up to the shorter list's end, and every card under the finger would jump down. The list's height
 * stays what it was while the scroll needs it, and gives the room back as the list is scrolled up. Pure: fed the hold of
 * the last draw and the virtualizer's own measures, its rows' total height, its scroll offset and `view`, the room its
 * rows show in (the list's height less its foot); the same hold back when nothing changes. The height drawn is
 * `Math.max(total, floor)`.
 *
 * The room held never passes what keeps the scroll where it stands, `offset + view` (#76): more would only let the list
 * scroll on past its last card, until every card is gone off its top. At the top nothing is held, nor where no card
 * `stands` in sight over it (#181).
 */
export function scrollHold(was: ScrollHold, total: number, offset: number, view = Number.POSITIVE_INFINITY, stands = true): ScrollHold {
	let { floor, at } = was;
	if (total < was.total && offset > 0) {
		floor = Math.max(floor, was.total);
		at = offset;
	}
	if (offset < at) {
		floor -= at - offset;
		at = offset;
	}
	floor = Math.min(floor, offset + Math.max(0, view));
	if (!stands || offset <= 0 || floor <= total) floor = 0;
	return was.total === total && was.floor === floor && was.at === at ? was : { total, floor, at };
}
