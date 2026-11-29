import { closestCenter, type Collision, type CollisionDetection, getFirstCollision, pointerWithin, rectIntersection, type UniqueIdentifier } from "@dnd-kit/core";
import type { Carry } from "./carry";
import { NEW_SLOT, PLUS } from "./sensors";
import { CALENDAR_ROOM, CALENDAR_TARGET, CANCEL, LIST_TARGET, liftedNode, SCREEN_ROOM, type Sortable, TITLE_TARGET, type TitleData, TREE_ROOM, TREE_ROW } from "./targets";

type Args = Parameters<CollisionDetection>[0];

/** A target under the pointer as dnd-kit reports it, with the sortable list its row stands in. */
interface Hit {
	readonly id: UniqueIdentifier;
	readonly data?: { readonly droppableContainer?: { readonly data: { readonly current?: { readonly sortable?: { readonly containerId: UniqueIdentifier } } } } };
}

/** What the collision detection asks the screen: the lifted section's list, whether a title takes the lifted card. */
export interface CollisionScreen {
	readonly sectionsOf: (list: string) => ReadonlySet<string>;
	readonly liftedSection: (lifted: Sortable) => string | null;
	readonly titleTakes: (lifted: Args["active"], data: TitleData | undefined) => boolean;
}

/** One kind of target's rule: its collisions, or undefined when the pointer is not that kind's and the next rule decides. */
type Rule = (args: Args, under: readonly Hit[], carry: Carry, screen: CollisionScreen) => Collision[] | undefined;

/** Its target, kept as the pointer's last. */
const over = (carry: Carry, id: UniqueIdentifier | null): Collision[] => {
	carry.lastOver = id;
	return id === null ? [] : [{ id }];
};

/** A lifted project in the tree has no target: its gap is the rows' (the tree's carry reads it). */
const project: Rule = (args) => (liftedNode(args.active.id) !== null ? [] : undefined);

/** Over the tree a card's target is the row under it, the plus's the tree; the calendar's new place stays the calendar's. */
const tree: Rule = (args, under, carry) => {
	const hit = under.find((h) => String(h.id).startsWith(TREE_ROW)) ?? under.find((h) => h.id === TREE_ROOM);
	if (!hit || args.active.id === NEW_SLOT) return undefined;
	carry.lastOver = null;
	return [{ id: args.active.id === PLUS ? TREE_ROOM : hit.id }];
};

/** A stack over the plus's place, its ring with a cross: let go there, every task goes back (F169). */
const cancel: Rule = (_, under, carry) => (under.some((h) => h.id === CANCEL) ? over(carry, CANCEL) : undefined);

/** A card over a column's title that takes it is over the title (F159); off it, the title is no longer the target. */
const title: Rule = (args, under, carry, screen) => {
	const hit = under.find((h) => String(h.id).startsWith(TITLE_TARGET));
	if (hit && screen.titleTakes(args.active, hit.data?.droppableContainer?.data.current as TitleData | undefined)) return over(carry, hit.id);
	if (String(carry.lastOver ?? "").startsWith(TITLE_TARGET)) carry.lastOver = null;
	return undefined;
};

/** Over the calendar the target is the calendar itself: the card's place there is at the minute under its top, among no rows. */
const calendar: Rule = (_, under, carry) => (under.some((h) => h.id === CALENDAR_TARGET || h.id === CALENDAR_ROOM) ? over(carry, CALENDAR_TARGET) : undefined);

/**
 * The plus back over its ring (where the button stood as it was lifted) is over nothing: let go there, nothing opens (the
 * old plugin's F176); the calendar's new place, off the calendar, stands where it last stood there; the plus over no list
 * is no list's row.
 */
const plus: Rule = (args, under) => {
	const ring = args.active.rect.current.initial;
	const at = args.pointerCoordinates;
	if (args.active.id === PLUS && ring && at && at.x >= ring.left && at.x <= ring.right && at.y >= ring.top && at.y <= ring.bottom) return [];
	if (args.active.id === NEW_SLOT) return [];
	if (args.active.id === PLUS && under.length === 0) return [];
	return undefined;
};

/**
 * A list's row, as dnd-kit's «multiple containers» example decides it: what is under the pointer, in the card's own list
 * first (where two lists meet, the pointer is in both: the card stays in its own until the pointer has left it), else
 * what the card overlaps in its own list; over a list itself, its row nearest the carried card. Under no list at all the
 * target stays as it was.
 */
const list: Rule = (args, under, carry) => {
	const own = String(args.active.data.current?.sortable?.containerId ?? "");
	const ofOwn = (hit: Hit) => hit.id === `${LIST_TARGET}${own}` || hit.data?.droppableContainer?.data.current?.sortable?.containerId === own;
	const inOwn = under.filter(ofOwn);
	const hits = (inOwn.length > 0 ? inOwn : under.length > 0 ? under : rectIntersection(args).filter(ofOwn)) as Collision[];
	let overId = getFirstCollision(hits, "id");
	if (overId !== null) {
		const items = args.droppableContainers.find((c) => c.id === overId)?.data.current?.items as readonly string[] | undefined;
		if (items && items.length > 0) overId = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => c.id !== overId && items.includes(String(c.id))) })[0]?.id ?? overId;
		return over(carry, overId);
	}
	if (carry.justMoved) carry.lastOver = args.active.id;
	return carry.lastOver !== null ? [{ id: carry.lastOver }] : [];
};

/** The rules in their order: the first that knows the pointer's target decides. */
const RULES: readonly Rule[] = [project, tree, cancel, title, calendar, plus, list];

/**
 * Which target the pointer is over (dnd-kit's custom collision detection, composed of its own algorithms per kind of
 * target): a lifted section goes only between groups of its own list, the header nearest it the target (the design's
 * «Поднятая секция»); anything else by the first rule of its kind (`RULES`). The screen's own room only measures its
 * left edge (F222), never a place a card is let go at; a list's row counts only inside its list's room: a row drawn past
 * the list's scrolled edge (TanStack Virtual's overscan) is clipped there, though its box still lies over the list below
 * it (Backlog under Inbox).
 */
export function collisionOf(carry: Carry, screen: CollisionScreen): CollisionDetection {
	return (args) => {
		carry.pointer = args.pointerCoordinates;
		carry.rects = args.droppableRects;
		const section = screen.liftedSection(args.active);
		if (section !== null) {
			const heads = screen.sectionsOf(section);
			return over(carry, closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => heads.has(String(c.id))) })[0]?.id ?? args.active.id);
		}
		const at = args.pointerCoordinates;
		const inRoom = (hit: Hit) => {
			const of = hit.data?.droppableContainer?.data.current?.sortable?.containerId;
			const room = of === undefined ? undefined : args.droppableRects.get(`${LIST_TARGET}${of}`);
			return !room || !at || (at.y >= room.top && at.y <= room.bottom);
		};
		const under = pointerWithin(args).filter((hit) => hit.id !== SCREEN_ROOM && inRoom(hit));
		for (const rule of RULES) {
			const found = rule(args, under, carry, screen);
			if (found) return found;
		}
		return [];
	};
}
