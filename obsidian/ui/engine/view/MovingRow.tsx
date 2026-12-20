import { AnimatePresence, motion, useInstantLayoutTransition, useIsPresent } from "motion/react";
import { createContext, type CSSProperties, type ForwardedRef, forwardRef, type ReactNode, useCallback, useContext, useEffect, useRef } from "react";
import { PROPERTY } from "../../shared/design";
import { EASE_OUT, GLIDE, LAYER_MS } from "../layers/motion";
import { type PressPart, pressMark } from "../layers/press";

/**
 * Rows that move (spec, «The owners»; principle 3): a row glides to its new place whatever moved it, a drag, a command,
 * Sync, a new task, Undo. Motion's `layout="position"` keyed by the task's id, as stage 0 settled it («Integration
 * findings» 2–3, «Drop flicker» 3): the layout is measured only when the order *as read* changes (`order`), never on the
 * drag's own reorder; the carried row has no layout and no layout id; no crossfade. A task new on the screen comes in
 * (`fresh`), the rows under it gliding aside; a task moved to another region glides there by its layout id (`context`
 * keeps a new context's rows apart from the old one's, Decision 132). A row leaves inside `MovingRows`. No
 * `LayoutGroup`: a list's rows already measure together (one `order`), and a group would make a row going away at a drop
 * measure every other row in the middle of the drop, without the place dnd-kit has them at, so they would glide back from
 * where they stood before the drag.
 *
 * A row placed by its own `box` (a calendar's block, Decision 196) is animated by Motion to that box, its size too, by
 * the same rule as a list's layout: it glides when `order` changed, and stands at its box at once otherwise (a change of
 * the time scale, a refit) and while carried.
 */
export const MovingRow = forwardRef<HTMLDivElement, MovingRowProps>(function MovingRow({ id, order, context = 0, carried, fresh, box, className, style, index, measure, onGlide, part, children }, ref) {
	const screen = useContext(RowScreen);
	const placed = box !== undefined;
	const still = carried || placed;
	const present = useIsPresent();
	const setElement = useMeasured(ref, measure, present);
	const glides = useChanged(order) && !carried;
	const at = placed ? boxValues(box) : null;
	return (
		<motion.div
			ref={setElement}
			data-index={present ? index : NO_INDEX}
			{...(part ? pressMark(part) : {})}
			className={present ? className : `${className ?? ""} is-leaving`}
			style={style}
			layout={still ? false : "position"}
			layoutId={still ? undefined : `row-${screen}-${context}-${id}`}
			layoutDependency={order}
			layoutCrossfade={false}
			initial={fresh ? (at ? { ...FADED, ...at } : COME_IN) : false}
			animate={at ? { ...SHOWN, ...at } : SHOWN}
			variants={{ leave: (gone: ReadonlySet<string>) => (!gone.has(id) ? AT_ONCE : placed ? { ...FADED, transition: LEAVE } : { ...COME_IN, transition: LEAVE }) }}
			exit="leave"
			transition={at && !glides ? BOX_AT_ONCE : GLIDE}
			onAnimationStart={onGlide && (() => onGlide(true))}
			onAnimationComplete={onGlide && (() => onGlide(false))}
		>
			{children}
		</motion.div>
	);
});

/**
 * A box drawn inside a placed row and moving with it (a card's shade, Decision 60): animated to its box by the row's own
 * rule, gliding when `order` changed, at once otherwise.
 */
export function MovingBox({ box, order, className }: { readonly box: Box; readonly order: string; readonly className: string }) {
	const glides = useChanged(order);
	return <motion.div className={className} initial={false} animate={boxValues(box)} transition={glides ? GLIDE : BOX_AT_ONCE} />;
}

/** Where a placed row or box stands, in its parent's pixels: the stylesheet places it by these properties. */
export interface Box {
	readonly top: number;
	readonly height: number;
	readonly left: number;
}

const boxValues = (box: Box) => ({ [PROPERTY.y]: `${box.top}px`, [PROPERTY.length]: `${box.height}px`, [PROPERTY.x]: `${box.left}px` });

/**
 * Whether `value` differs from the one of the last render the screen drew: Motion's `layoutDependency` rule for what it
 * animates by values.
 */
function useChanged(value: string): boolean {
	const drawn = useRef(value);
	useEffect(() => {
		drawn.current = value;
	});
	return drawn.current !== value;
}

/**
 * Another context drawn in place (principle 3, Decision 132): the old context's rows unmount and the new one's mount with
 * other layout ids, so nothing glides from one to the other. A row with a layout id takes Motion's snapshot of itself as
 * it unmounts (a forced style and layout for every row), all wasted here; Motion's instant layout transition skips the
 * measures of the commit that swaps the contexts (#44, Decision 182's leftover). Called in the render that sees the new
 * `context`, before React's commit unmounts the old rows; the next commit's update lifts the block.
 */
export function useDrawnInPlace(context: number): void {
	const instant = useInstantLayoutTransition();
	const drawn = useRef(context);
	if (drawn.current === context) return;
	drawn.current = context;
	instant();
}

/**
 * The screen a row belongs to (Decision 139): Motion keeps one register of layout ids for the whole window, so a note's
 * block and the main screen showing the same task would take each other's row for one (the older hidden). Each mounted
 * screen gives its rows its own name.
 */
export const RowScreen = createContext("");

/** Whether the row drawing this is leaving: its card keeps the face it had, the screen's data no longer has it. */
export const useLeaving = (): boolean => !useIsPresent();

/**
 * The row's element to the presence (its pop) and, while the row is present, to the list's virtualizer (`measure`): a row
 * leaving is no row of the list any more, so it is never measured again, and its index is none the virtualizer counts.
 */
function useMeasured(ref: ForwardedRef<HTMLDivElement>, measure: ((element: HTMLDivElement | null) => void) | undefined, present: boolean) {
	const presentNow = useRef(present);
	presentNow.current = present;
	return useCallback(
		(element: HTMLDivElement | null) => {
			if (typeof ref === "function") ref(element);
			else if (ref) ref.current = element;
			if (element === null || presentNow.current) measure?.(element);
		},
		[ref, measure],
	);
}

/**
 * The rows of a region as they come and go (Motion's `AnimatePresence`, `popLayout`, Decision 132): a row whose task is
 * `gone` from the screen (done, deleted, sent where the screen doesn't show it) fades where it stands, out of the flow at
 * once, so the rows under it glide up into its place by their layout; a row that only went out of sight (scrolled past,
 * its task moved to another region, which glides there) goes at once. The rows drawn as the region mounts come in
 * without motion: a new context draws in place.
 */
export function MovingRows({ gone, children }: { readonly gone: ReadonlySet<string>; readonly children: ReactNode }) {
	return (
		<AnimatePresence mode="popLayout" initial={false} custom={gone}>
			{children}
		</AnimatePresence>
	);
}

export interface MovingRowProps {
	readonly id: string;
	/** The order of its list as read: a change measures the rows and glides them. */
	readonly order: string;
	/** The context the screen is drawn in (Decision 132), or the region apart from the lists (a menu's stack): a task's row of another context is another row. */
	readonly context?: number | string;
	readonly carried: boolean;
	/**
	 * Placed by its own box (a calendar's block: its top, height and lane): Motion animates it to the box, size and all, and
	 * measures no layout; it comes and goes by fading where it stands.
	 */
	readonly box?: Box;
	/** Its task is new in the last read: it comes in. */
	readonly fresh: boolean;
	readonly className?: string;
	readonly style?: CSSProperties;
	/** Its index for the list's virtualizer, and the virtualizer's measure of it; a row leaving has neither. */
	readonly index?: number;
	readonly measure?: (element: HTMLDivElement | null) => void;
	/** The row starts or ends an animation (Motion's own events): a placed row's box gliding, its fade. */
	readonly onGlide?: (gliding: boolean) => void;
	/** What a press on it counts as to the screen (`press.ts`): a calendar's block keeps its selection. */
	readonly part?: PressPart;
	readonly children: ReactNode;
}

const COME_IN = { opacity: 0, scale: 0.96 };
const FADED = { opacity: 0 };
const SHOWN = { opacity: 1, scale: 1 };
/** A row leaves in the design's `--tc-duration-collapse` on its `--tc-ease-out`, as a layer closes (F296, F297). */
const LEAVE = { duration: LAYER_MS.close / 1000, ease: EASE_OUT } as const;
const AT_ONCE = { opacity: 0, transition: { duration: 0 } };
/** A placed row's box drawn at once, its fade still gliding. */
const BOX_AT_ONCE = { default: GLIDE, [PROPERTY.y]: { duration: 0 }, [PROPERTY.length]: { duration: 0 }, [PROPERTY.x]: { duration: 0 } };
/** The index of a row leaving: out of every list's range, so the virtualizer ignores it. */
const NO_INDEX = -1;
