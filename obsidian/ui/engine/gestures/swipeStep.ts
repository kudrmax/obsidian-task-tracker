/** A finger let go this fast, px per ms, sends the screen the way it went, however little of the way it was drawn. */
export const FLICK_SPEED = 0.3;

/**
 * Where a screen let go after a finger's swipe lands: a step on (1), back (-1) or none (0), never further than the next
 * screen (CLAUDE.md, «Behaviours Max had to ask for twice»: one swipe is one place). `moved` is how far the finger drew it
 * towards the next screen on (negative: back), `distance` how far that screen stands, `speed` the finger's speed as it
 * let go, px per ms, the same way round. A flick the way it was drawn arrives and one against it springs back; a slower
 * finger arrives once the screen has come half the way. The plugin's rule (the core's `swipeLanding`), carried into the
 * engine.
 */
export function swipeStep(moved: number, distance: number, speed: number): -1 | 0 | 1 {
	if (moved === 0) return 0;
	const shift = moved > 0 ? 1 : -1;
	if (Math.abs(speed) >= FLICK_SPEED) return Math.sign(speed) === shift ? shift : 0;
	return distance > 0 && Math.abs(moved) * 2 >= distance ? shift : 0;
}

/** The pace so far fades over about this long, so one jerk of the finger doesn't swing it, and a pause wipes it. */
const SMOOTHING_MS = 30;

/**
 * How fast a pointer travels along one axis, px per ms, smoothed over its last moves (the plugin's `PointerSpeed`): the
 * swipe's flick and the divider's slow approach to the middle read it.
 */
export class PointerSpeed {
	private current = 0;
	private signed = 0;

	constructor(
		private x: number,
		private time: number,
	) {}

	get value(): number {
		return this.current;
	}

	/** The pace with its way: negative going left. */
	get velocity(): number {
		return this.signed;
	}

	update(x: number, time: number): void {
		const elapsed = time - this.time;
		if (elapsed <= 0) return;
		const weight = 1 - Math.exp(-elapsed / SMOOTHING_MS);
		this.current = weight * (Math.abs(x - this.x) / elapsed) + (1 - weight) * this.current;
		this.signed = weight * ((x - this.x) / elapsed) + (1 - weight) * this.signed;
		this.x = x;
		this.time = time;
	}
}
