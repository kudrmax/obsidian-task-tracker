import type { UniqueIdentifier } from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { EdgeHeading } from "./edgeHeading";
import { SwipeLevel } from "./tree";

/** A target's box as dnd-kit measured it. */
export interface TargetBox {
	readonly top: number;
	readonly bottom: number;
	readonly height: number;
	readonly left: number;
}

/**
 * What the drag knows of the carry under way, from the lift to the drop (the glue dnd-kit leaves to the app: its events
 * carry no memory of the gesture). One object per screen's drag, its lift facts set afresh by `lift` as each carry
 * begins; the pointer and the targets' boxes are dnd-kit's last measure, told to the collision detection each time.
 */
export class Carry {
	/** Where the pointer is and where the targets stand, as dnd-kit gives them to the collision detection. */
	pointer: { readonly x: number; readonly y: number } | null = null;
	rects: ReadonlyMap<UniqueIdentifier, TargetBox> = new Map();
	/**
	 * The target the pointer was over last: right after the card moved into another list, the target stays as it was until
	 * that list is drawn (`justMoved`), so the card never swings back and forth between two lists at their border.
	 */
	lastOver: UniqueIdentifier | null = null;
	/** The card (or the plus) was just drawn into another list: until it is, the pointer doesn't decide again. */
	justMoved = false;
	/** The edge of a room the carried card heads into (F162). */
	heading = new EdgeHeading();
	/** The carried task went further than a long press's tolerance since it was lifted: let go, it is a drop, not a hold. */
	moved = false;
	/** The minute the carried card's place stands at on the calendar, while it stands there. */
	carriedAt: number | null = null;
	/** A block's start when it was lifted. */
	liftAt: number | null = null;
	/** How far under the carried task's top the pointer took it, once dnd-kit has measured the task. */
	grabbedAt: number | null = null;
	/** The minute a lifted block's top read where it was taken (null until first read over the calendar). */
	homeTop: number | null = null;
	/** The carried card is over a place that refuses it: its place is home, its level its own, and let go it flies back. */
	refused = false;
	/** The carried card's (or plus's) level on the place it stands at, by its sideways swipes there. */
	swipe = new SwipeLevel(null, 0, 0, 0);

	/** How far under the carried thing's top the pointer took it, read once dnd-kit has measured it. */
	grab(event: { readonly activatorEvent: Event; readonly active: { readonly rect: { readonly current: { readonly initial: { readonly top: number } | null } } } }): number {
		const initial = event.active.rect.current.initial?.top;
		if (this.grabbedAt === null && initial !== undefined) this.grabbedAt = (getEventCoordinates(event.activatorEvent)?.y ?? 0) - initial;
		return this.grabbedAt ?? 0;
	}

	/** A carry begins, the pointer at `x` at the gesture's time `now`: nothing of the last one stays. */
	lift(x: number, now: number): void {
		this.justMoved = false;
		this.lastOver = null;
		this.refused = false;
		this.grabbedAt = null;
		this.heading = new EdgeHeading();
		this.moved = false;
		this.carriedAt = null;
		this.liftAt = null;
		this.homeTop = null;
		this.swipe = new SwipeLevel(null, 0, x, now);
	}
}
