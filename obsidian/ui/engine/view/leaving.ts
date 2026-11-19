import { useCallback, useState } from "react";
import type { CardFace } from "../port";

/** A row whose task left its region, drawn where it stood (after the row `after`, null: first) until it is gone. */
export interface Leaving<T> {
	readonly item: T;
	readonly after: string | null;
	/** What its row was drawn with as it left (its card's face): the screen's data no longer has it. */
	readonly faces: Readonly<Record<string, CardFace>>;
}

/**
 * The rows of a region that leave (a list's rows, the calendar's blocks): when the data is read anew (`read` changes), a
 * row drawn before and gone now whose task the store counts as gone from the region (`gone`: done, moved to another day,
 * taken back) stays drawn where it stood, leaving, until `left` hears it has; one that merely moved to another list is
 * not (it glides there). A row that comes back while it leaves stays. `items` must keep its identity between draws;
 * `faces`, the cards' faces they are drawn with, which a row leaving keeps.
 */
export function useLeaving<T extends { readonly id: string }>(items: readonly T[], read: unknown, gone: ReadonlySet<string>, faces: Readonly<Record<string, CardFace>>): { readonly leaving: readonly Leaving<T>[]; readonly left: (id: string) => void } {
	const [seen, setSeen] = useState({ items, read, faces });
	const [leaving, setLeaving] = useState<readonly Leaving<T>[]>([]);
	let now = leaving;
	if (seen.read !== read || seen.items !== items || seen.faces !== faces) {
		if (seen.read !== read) {
			const ids = new Set(items.map((item) => item.id));
			const kept = leaving.filter((row) => !ids.has(row.item.id));
			const added = seen.items.flatMap((item, i) => (!ids.has(item.id) && gone.has(item.id) && !kept.some((row) => row.item.id === item.id) ? [{ item, after: seen.items[i - 1]?.id ?? null, faces: seen.faces }] : []));
			now = added.length === 0 && kept.length === leaving.length ? leaving : [...kept, ...added];
			if (now !== leaving) setLeaving(now);
		}
		setSeen({ items, read, faces });
	}
	const left = useCallback((id: string) => setLeaving((rows) => rows.filter((row) => row.item.id !== id)), []);
	return { leaving: now, left };
}

/** `items` with the rows leaving put back where they stood: each after the row it followed, or first. */
export function withLeaving<T extends { readonly id: string }>(items: readonly T[], leaving: readonly Leaving<T>[]): readonly (T | Leaving<T>)[] {
	if (leaving.length === 0) return items;
	const known = new Set([...items.map((item) => item.id), ...leaving.map((row) => row.item.id)]);
	const out: (T | Leaving<T>)[] = [];
	const followers = (id: string | null) => {
		for (const row of leaving.filter((r) => (id === null ? r.after === null || !known.has(r.after) : r.after === id))) {
			out.push(row);
			followers(row.item.id);
		}
	};
	followers(null);
	for (const item of items) {
		out.push(item);
		followers(item.id);
	}
	return out;
}
