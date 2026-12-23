import type { DragEndEvent } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import type { ListId, Row } from "../port";
import type { Screen } from "../store";
import type { Carry } from "./carry";
import { NEW_SLOT, PLUS } from "./sensors";
import { CALENDAR_TARGET, CANCEL, type CalendarData, containerOf, itemsOf, LIST_TARGET, orderAfter, type Sortable } from "./targets";
import { closedHead, levelAt, levelBetween, type Levels, spotKey, slotOf } from "./tree";

/** An event of the carried plus as dnd-kit gives it. */
interface PlusEvent {
	readonly activatorEvent: Event;
	readonly delta: { readonly x: number; readonly y: number };
	readonly active: Sortable & { readonly rect: { readonly current: { readonly translated: { readonly top: number } | null; readonly initial: { readonly top: number } | null } } };
}

/** The target under the carried plus as dnd-kit gives it. */
type PlusOver = (Sortable & { readonly rect: { readonly top: number; readonly height: number }; readonly data: { readonly current?: unknown } }) | null;

/**
 * The carried plus, or the calendar's new place a long press lifts (F174–F176): it comes into a list the way a card
 * crosses into another (dnd-kit's «multiple containers»), the rows parting around it, or stands at a minute of the
 * calendar; let go, the new task's field opens there, at the level its swipes set.
 */
export class PlusCarry {
	constructor(
		private readonly screen: () => Screen,
		private readonly carry: Carry,
		private readonly rowsOf: (list: string) => readonly Row[],
		private readonly levels: Levels,
		/** The carried thing's level at a place by its sideways swipes there (`SwipeLevel`). */
		private readonly sideLevel: (event: { readonly activatorEvent: Event; readonly delta: { readonly x: number } }, spot: string, allowed: (wanted: number) => number) => number,
	) {}

	/** The level the carried plus's field would take where the plus stands now among its list's rows: drawn by its place. */
	level(plus: Sortable, over: Sortable | null, wanted: number): number | null {
		const container = containerOf(plus);
		if (container === null) return null;
		const rows = this.rowsOf(container);
		const byId = new Map(rows.map((row) => [row.id, row]));
		const order = itemsOf(plus).map((id): Row => byId.get(id) ?? { kind: "task", id, depth: 0 });
		return levelAt(this.levels, order, PLUS, over ? String(over.id) : PLUS, wanted);
	}

	/** The plus over `over`: its place in a list, or its minute on the calendar; over no list, it is no list's row. */
	over(event: PlusEvent, over: PlusOver): void {
		const screen = this.screen();
		if (over?.id === CALENDAR_TARGET) {
			screen.setPlusAt(null);
			/**
			 * The new task's place stands with its top at the plus's top (where the pointer took the plus, as a card's top is
			 * where it took the card), or for a long press on empty time at the pointer: the pointer as the collision detection
			 * last read it, in the window's terms as the canvas's measure is (the event's delta counts the calendar's scroll once
			 * more for something carried in from outside it).
			 */
			const top = this.carry.pointer === null ? undefined : this.carry.pointer.y - (event.active.id === PLUS ? this.carry.grab(event) : 0);
			const minuteAt = (over.data.current as CalendarData | undefined)?.minuteAt;
			if (top !== undefined && minuteAt) screen.setPlusMinute(minuteAt(top - over.rect.top));
			return;
		}
		if (event.active.id === NEW_SLOT) return;
		screen.setPlusMinute(null);
		/** Back over its ring (F176), or over no target, the plus is no list's row. */
		if (!over || over.id === CANCEL) return screen.setPlusAt(null);
		const overId = String(over.id);
		const own = containerOf(event.active);
		const list = overId.startsWith(LIST_TARGET) ? overId.slice(LIST_TARGET.length) : containerOf(over);
		if (list === null || list === own) return;
		if (overId.startsWith(LIST_TARGET)) return screen.setPlusAt({ into: list as ListId, index: this.endOf(list) });
		const order = itemsOf(over).filter((id) => id !== PLUS);
		const pointerY = (getEventCoordinates(event.activatorEvent)?.y ?? 0) + event.delta.y;
		const below = pointerY > over.rect.top + over.rect.height / 2;
		this.carry.justMoved = true;
		screen.setPlusAt({ into: list as ListId, index: Math.min(order.indexOf(overId) + (below ? 1 : 0), this.endOf(list)) });
	}

	/** Where the rows a new task is put among end: at the section nothing is put in, else at the list's end. */
	private endOf(list: string): number {
		const rows = this.rowsOf(list);
		const closed = rows.findIndex((row) => row.id === closedHead(rows));
		return closed < 0 ? rows.length : closed;
	}

	/** The plus let go: the field opens at its minute, or where the rows parted for it at the level its swipes there set; `landed` ticks as it opens. */
	drop(event: DragEndEvent, landed: (write: () => void) => void): void {
		const screen = this.screen();
		const list = containerOf(event.active);
		const order = orderAfter(event.active, event.over);
		const minute = event.over?.id === CANCEL ? null : screen.plusMinute;
		screen.setPlusAt(null);
		screen.setPlusMinute(null);
		screen.release("drag");
		if (minute !== null) return landed(() => this.screen().openEntry({ list: "day", before: null, dayOffset: this.screen().dayOffset, at: minute }));
		/** Let go over its ring (F176) or over nothing (between the columns), the plus opens nothing. */
		if (list === null || event.over === null || event.over.id === CANCEL || event.active.id === NEW_SLOT) return;
		const rows = this.rowsOf(list);
		const index = order.indexOf(PLUS);
		const near = (id: string | undefined) => rows.find((row) => row.id === id);
		const depth = this.sideLevel(event, spotKey(list, order, PLUS), (wanted) => levelBetween(this.levels, near(order[index - 1]), near(order[index + 1]), wanted));
		landed(() => this.screen().openEntry({ list: list as ListId, ...slotOf(rows, order, PLUS), dayOffset: this.screen().dayOffset, depth }));
	}
}
