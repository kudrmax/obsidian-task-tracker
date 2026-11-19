import { useDrag } from "@use-gesture/react";
import { animate, type AnimationPlaybackControls, type MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import { dividerAt, listShareOf, listWidths } from "../layout/columns";
import { useScreenApi } from "../store";
import { PointerSpeed } from "./swipeStep";

/** The step into the middle and out of it glides this long (the plugin's `--tc-duration-snap`), on the lists' curve (`--tc-ease-out`). */
const SNAP_S = 0.12;
const EASE_OUT: [number, number, number, number] = [0.2, 0.8, 0.2, 1];

interface Press {
	readonly width: number;
	readonly view: number;
	readonly speed: PointerSpeed;
	snapped: boolean;
	/** Until when (ms, the event clock) a step into or out of the middle still glides: a width set meanwhile becomes where it goes. */
	gliding: number;
}

/**
 * The divider between the day's list and its calendar (F51–F53; the plugin's `Divider`): dragged, it sets the list's width;
 * brought slowly near the middle of the window it holds to it with a light tap, and lets go of it the same way, each step
 * gliding (`dividerAt`, the core's rule); a fast drag passes by. It holds the gesture slot while it runs, so the ribbon
 * never swipes under it. Let go, the share is the screen's (`setShare`), which the host keeps on the device. `view` reads
 * the ribbon's width as the drag begins, as the ribbon's own gesture does.
 */
export function useDivider(share: MotionValue<number>, view: () => number, onSnap: () => void) {
	const api = useScreenApi();
	const press = useRef<Press | null>(null);
	const glide = useRef<AnimationPlaybackControls | null>(null);
	useEffect(
		() => () => {
			glide.current?.stop();
			if (press.current) api.getState().release("divider");
		},
		[api],
	);

	/** The list drawn `width` wide: at once, or gliding on while a step into or out of the middle runs. */
	const show = (held: Press, width: number, stepped: boolean, time: number) => {
		const to = listShareOf(width, held.view);
		if (stepped) held.gliding = time + SNAP_S * 1000;
		const left = (held.gliding - time) / 1000;
		glide.current?.stop();
		if (left > 0) glide.current = animate(share, to, { duration: left, ease: EASE_OUT });
		else share.set(to);
	};

	return useDrag(
		({ first, last, movement: [mx], event, cancel, timeStamp, tap }) => {
			event.stopPropagation();
			const x = (event as PointerEvent).clientX;
			if (first) {
				if (!api.getState().claim("divider")) return cancel();
				const width = view();
				const widths = listWidths(share.get(), width);
				press.current = { width: widths.width, view: width, speed: new PointerSpeed(x, timeStamp), snapped: widths.width === widths.center, gliding: 0 };
			}
			const held = press.current;
			if (!held) return;
			held.speed.update(x, timeStamp);
			const stop = dividerAt(held.width + (tap ? 0 : mx), listWidths(0, held.view), held.speed.value);
			if (stop.snapped && !held.snapped) onSnap();
			const stepped = stop.snapped !== held.snapped;
			held.snapped = stop.snapped;
			show(held, stop.width, stepped, timeStamp);
			if (!last) return;
			press.current = null;
			const kept = listShareOf(stop.width, held.view);
			const done = () => {
				api.getState().setShare(kept);
				api.getState().release("divider");
			};
			if (glide.current && held.gliding > timeStamp) void glide.current.finished.then(done);
			else done();
		},
		{ pointer: { capture: true }, threshold: 0 },
	);
}
