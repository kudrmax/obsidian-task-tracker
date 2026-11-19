import { motion } from "motion/react";
import { type CSSProperties, forwardRef, type ReactNode } from "react";
import { DESIGN } from "../../design";
import { useScreen } from "../store";

/**
 * Rows that move (spec, «The owners»): a row glides to its new place whatever moved it, a drag, a command, Sync, a new
 * task, Undo. Motion's `layout="position"` keyed by the task's id, as stage 0 settled it («Integration findings» 2–3,
 * «Drop flicker» 3): the layout is measured only when the order *as read* changes (`order`), never on the drag's own
 * reorder; the carried row has no layout and no layout id; no crossfade. A task moved to another list glides there by its
 * layout id. A task new in its region comes in (`fresh`): it grows from nothing, fading in, the rows under it sliding
 * down as it grows; a task gone from its region (`leaving`) fades where it stands, then folds away as the rows under it
 * close up, and `onLeft` hears it is gone (the plugin's `Motion.enter` and `Motion.leave`). A row of the day sliding
 * beside the shown one (`still`) moves by its region alone. No `LayoutGroup`: a list's rows already measure together (one
 * `order`), and a group would make a row going away at a drop measure every other row in the middle of the drop.
 */
export const MovingRow = forwardRef<HTMLDivElement, MovingRowProps>(function MovingRow({ id, order, carried, fresh, leaving = false, onLeft, still = false, placed = false, className, style, index, children }, ref) {
	const fixed = carried || placed || still || leaving;
	/** A task's rows of one context share a layout id; a new context's rows take new ones, so nothing glides from the old (F23). */
	const context = useScreen((s) => s.contextSeq);
	/** A block is placed by its own box: it fades in and out where it stands, never folding. */
	const enter = placed ? { opacity: 0 } : GROWN_FROM;
	const shown = placed ? { opacity: 1 } : GROWN;
	return (
		<motion.div
			ref={ref}
			data-index={leaving ? undefined : index}
			data-leaving={leaving || undefined}
			className={className}
			style={fresh || leaving ? { ...style, overflow: "hidden" } : style}
			layout={fixed ? false : "position"}
			layoutId={fixed ? undefined : `row-${context}-${id}`}
			layoutDependency={order}
			layoutCrossfade={false}
			initial={fresh ? enter : false}
			animate={leaving ? (placed ? FADED : FOLDED) : shown}
			transition={leaving ? LEAVE : MOVE}
			onAnimationComplete={leaving ? onLeft : undefined}
		>
			{children}
		</motion.div>
	);
});

export interface MovingRowProps {
	readonly id: string;
	/** The order of its list as read: a change measures the rows and glides them. */
	readonly order: string;
	readonly carried: boolean;
	/**
	 * Placed by its own box in CSS (a calendar's block: its top, height and lane), so it glides by that box's CSS transition,
	 * size and all, and Motion measures nothing.
	 */
	readonly placed?: boolean;
	/** Its task is new in its region in the last read: it comes in. */
	readonly fresh: boolean;
	/** Its task is gone from its region: it leaves, then `onLeft`. */
	readonly leaving?: boolean;
	readonly onLeft?: () => void;
	/** In the day drawn beside the shown one while the day slides: it moves with its region only. */
	readonly still?: boolean;
	readonly className?: string;
	readonly style?: CSSProperties;
	/** Its index for the list's virtualizer, which measures it; a row leaving has none (it is no row of the list any more). */
	readonly index?: number;
	readonly children: ReactNode;
}

/** Every row that changes place glides there the same way (stage 0's spring). */
const GLIDE = { type: "spring", stiffness: 520, damping: 42, mass: 0.9 } as const;
/** A row comes in and goes in the plugin's time (`--tc-duration-collapse`) and curve (`--tc-ease-out`). */
const COLLAPSE = { duration: 0.15, ease: [0.2, 0.8, 0.2, 1] } as const;
const MOVE = { ...GLIDE, opacity: COLLAPSE, height: COLLAPSE, marginBottom: COLLAPSE } as const;
/** It fades first, then folds: twice the time, the fold in its second half. */
const LEAVE = { opacity: COLLAPSE, height: { ...COLLAPSE, delay: COLLAPSE.duration }, marginBottom: { ...COLLAPSE, delay: COLLAPSE.duration } } as const;
/** A row of no height gives back the gap under it too (the plugin folds the margin to minus the gap). */
const GROWN_FROM = { opacity: 0, height: 0, marginBottom: -DESIGN.cardGap };
const GROWN = { opacity: 1, height: "auto", marginBottom: 0 };
const FOLDED = { opacity: 0, height: 0, marginBottom: -DESIGN.cardGap };
const FADED = { opacity: 0 };
