import { useDraggable } from "@dnd-kit/core";
import { SortableContext, type SortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type CSSProperties, memo, type ReactNode, useCallback, useMemo, useRef } from "react";
import { ROW_PX } from "../layout/columns";
import type { ShownList } from "../port";
import { secondaryClick, useFocusWhen } from "../layers/Layers";
import { useScreen } from "../store";
import { PLUS } from "./sensors";
import { aboveClosed, finalOrder, sectionOrder, shiftsOf } from "./tree";
export { PLUS } from "./sensors";
import { CALENDAR } from "./targets";

/**
 * The rows dnd-kit carries (spec, «Drag and drop»): a list's sortable rows and its sorting strategy, the calendar's
 * blocks standing at their minutes, and the plus.
 */

/** The calendar's blocks as dnd-kit's «multiple containers» container: its items stand still, each block placed by its minute. */
export function CalendarBlocks({ ids, children }: { readonly ids: readonly string[]; readonly children: ReactNode }) {
	return (
		<SortableContext id={CALENDAR} items={ids as string[]} strategy={STAND_STILL}>
			{children}
		</SortableContext>
	);
}


/** A placed row never animates a change of its index: its own box glides. */
export const STAY = () => false;


/** The calendar's blocks never part: each stands at its minute. */
export const STAND_STILL: SortingStrategy = () => null;


/** A list's sortable tasks: `ids` keeps its identity between draws, or dnd-kit stops gliding (stage 0, finding 4). `closed`: the header of the section nothing is put in. */
export function SortableList({ list, ids, sections, closed, children }: { readonly list: ShownList; readonly ids: readonly string[]; readonly sections: ReadonlySet<string>; readonly closed: string | null; readonly children: ReactNode }) {
	const level = useScreen((s) => (closed === null ? 0 : (s.liftedDepth ?? 0)));
	const strategy = useMemo(() => finalOrderStrategy(ids, sections, closed, level), [ids, sections, closed, level]);
	return (
		<SortableContext id={list} items={ids as string[]} strategy={strategy}>
			{children}
		</SortableContext>
	);
}


/** What a carried row tells dnd-kit besides its place (its sortable `data`): how it opens its menu, from the row pressed, held or tapped. */
/** The keys held with a mouse's click on a row: ⌘ (Ctrl elsewhere) and Shift pick cards (F138). */
interface TapKeys {
	readonly mod: boolean;
	readonly shift: boolean;
}


/** A row's tap: the row, whether a held press let go unmoved, and the keys held with a mouse's click. */
export type RowTap = (row: Element, held: boolean, keys?: TapKeys) => void;


export interface RowData {
	readonly press?: RowTap;
}


/**
 * A row of a list in dnd-kit's sortable list: the thin wrapper dnd-kit draws again around the memoized card (stage 0,
 * second round). A task's card is carried by it; lifted, it stays where the card will land, as the gap (spec, «Decided»).
 * A section's header moves aside like cards but is not carried (`onTap` absent): a card goes after it into its section.
 * A calendar's block is `placed`: its box says where it stands, so dnd-kit never moves it (its box glides by CSS).
 */
export const SortableRow = memo(function SortableRow({ id, onTap, lifts = onTap !== undefined, gap = false, placed = false, children }: { readonly id: string; readonly onTap?: RowTap; readonly lifts?: boolean; readonly gap?: boolean; readonly placed?: boolean; readonly children: ReactNode }) {
	/** Carried unless it says not: a section's header that can't move, a card of Done (F257), tapped only. */
	const carried = lifts;
	const data = useMemo((): RowData => ({ press: onTap }), [onTap]);
	const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id, data, disabled: { draggable: !carried, droppable: false }, animateLayoutChanges: placed ? STAY : undefined });
	const style: CSSProperties = placed ? {} : { transform: CSS.Translate.toString(transform), transition };
	/** The card takes the focus back when the store asks (a rename ended by a key, Decision 58). */
	const node = useRef<HTMLDivElement | null>(null);
	useFocusWhen(node, useScreen((s) => (carried && s.focusCard?.id === id ? s.focusCard.seq : null)));
	const hold = useCallback(
		(el: HTMLDivElement | null) => {
			node.current = el;
			setNodeRef(el);
		},
		[setNodeRef],
	);
	return (
		<div ref={hold} className={`tc-drag-source${isDragging || gap ? " is-lifted" : ""}`} style={style} {...(carried ? attributes : {})} {...(carried ? listeners : {})} onClick={onTap ? (event) => onTap(event.currentTarget, false, { mod: event.metaKey || event.ctrlKey, shift: event.shiftKey }) : undefined} onContextMenu={onTap ? (event) => secondaryClick(event) && onTap(event.currentTarget, false) : undefined}>
			{children}
		</div>
	);
});


/**
 * The plus as dnd-kit carries it: dragged it moves at once; tapped, it does what its `onTap` says. While it is carried, its
 * own place shows as a dashed ring (the old plugin's F176), and let go back over it nothing opens.
 */
export function CarriedPlus({ onTap, children, ring, hidden = false }: { readonly onTap: () => void; readonly children: ReactNode; readonly ring: ReactNode; readonly hidden?: boolean }) {
	const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: PLUS });
	return (
		<>
			{isDragging ? ring : null}
			<button ref={setNodeRef} type="button" data-plus="" className={`tc-btn is-round is-accent tc-plus${isDragging || hidden ? " is-hidden" : ""}`} {...attributes} {...listeners} onClick={onTap}>
				{children}
			</button>
		</>
	);
}


/**
 * dnd-kit's sorting strategy for a list, as its strategies are written (`SortingStrategy`): each row moves to where the
 * list's final order puts it once the carried card is let go where it stands (`finalOrder`), the rows in flow one under
 * another, so what the rows show while the card is held is what the list will be. Headers move aside like cards: under
 * an empty section's header the card's place opens as it does anywhere; carried at `level` over the section `closed`, it
 * opens above that section (`aboveClosed`), but for the card's own place there.
 */
export function finalOrderStrategy(ids: readonly string[], sections: ReadonlySet<string>, closed: string | null = null, level = 0): SortingStrategy {
	let key = "";
	let measured: unknown = null;
	let shifts: ReadonlyMap<string, number> = new Map();
	return ({ activeIndex, overIndex, index, rects, activeNodeRect }) => {
		if (activeIndex < 0) return null;
		const nextKey = `${activeIndex}:${overIndex}:${activeNodeRect?.height ?? ""}`;
		/** Worked out once per place and measure for every row of the list (dnd-kit asks each row in turn), never once per row. */
		if (nextKey !== key || rects !== measured) {
			key = nextKey;
			measured = rects;
			const final = sections.has(ids[activeIndex]) ? sectionOrder(ids, sections, activeIndex, overIndex) : overIndex < 0 || overIndex === activeIndex ? ids : aboveClosed(finalOrder(ids, activeIndex, overIndex), closed, ids[activeIndex], level);
			shifts = shiftsOf(ids, final, (at) => rects[at]?.height ?? (at === activeIndex ? activeNodeRect?.height : undefined) ?? ROW_PX);
		}
		const y = shifts.get(ids[index]) ?? 0;
		return y === 0 ? null : { x: 0, y, scaleX: 1, scaleY: 1 };
	};
}

