import { useGesture } from "@use-gesture/react";
import { animate, type AnimationPlaybackControls, motion, type MotionValue, useMotionValue, useTransform } from "motion/react";
import { type CSSProperties, createContext, type ReactNode, type RefObject, useContext, useEffect, useMemo, useRef } from "react";
import { LAYOUT, PROPERTY } from "../../design";
import { edgeGive, placeOf, ribbonFrame, stepFrom, stopDistance } from "../layout/columns";
import { type ScreenStore, useScreenApi } from "../store";
import { PointerSpeed, swipeStep } from "./swipeStep";
import { WheelStrokes } from "./wheelStrokes";

/**
 * The ribbon's gestures (spec, «Gestures that are not drag»; docs/plugin/screen.md, «Свайп по экрану и дни»). Under a
 * finger the screen follows it, never past the next screen, and let go it lands by the plugin's rule (`swipeStep`): on
 * the strip from stop to stop, past the calendar from day to day (the day's list and its calendar's day slide, the
 * titles and the hours stand), past Inbox it gives (`edgeGive`). On the trackpad each stroke of the fingers turns it one
 * place at once (`WheelStrokes`, stage 0 round six). Either way the store says where the screen stands; this owner draws
 * it there, in the plugin's time and curve, and a finger that comes down while it runs catches it where it is seen.
 */

/** A whole place's travel once let go, in seconds (the plugin's `--tc-duration-slide`); a part of it takes its share. */
const SLIDE_S = 0.3;
/** The plugin's curve for a screen let go: it runs on fast and slows to a stop (`1 - (1 - t)³`). */
const EASE_OUT: [number, number, number, number] = [0.33, 1, 0.68, 1];

/**
 * Where the ribbon is drawn, as numbers Motion animates: the strip's place (`at`, places from Inbox), the day's slide
 * (`turn`, in columns: the shown day stands `turn` of its column to the right, the companion at `turn + side`), and the
 * divider's share of the columns beside the calendar.
 */
export interface RibbonMotion {
	readonly at: MotionValue<number>;
	readonly turn: MotionValue<number>;
	readonly share: MotionValue<number>;
}

const RibbonMotionContext = createContext<RibbonMotion | null>(null);

/** The ribbon's numbers, for a part of it that moves with them; null where the screen has no ribbon (a stand's step, a note). */
export function useRibbonMotion(): RibbonMotion | null {
	return useContext(RibbonMotionContext);
}

/** `value` run to `to` in the plugin's time for the share of a whole place it has left to go; `then` once it stands. */
function settle(value: MotionValue<number>, to: number, then?: () => void): AnimationPlaybackControls {
	const left = Math.min(1, Math.abs(to - value.get()));
	return animate(value, to, { duration: SLIDE_S * left, ease: EASE_OUT, onComplete: then });
}

/** What a finger draws: the screen's offset from where it stands, px (positive: drawn right, back), and its speed. */
interface Hold {
	/** The offset the finger caught the screen at, when it came down while the screen still ran. */
	readonly from: number;
	readonly speed: PointerSpeed;
	/** A day's column under the finger: how far the day travels to the next one. */
	readonly lane: number;
	/** The strip's step: half the window and a divider. */
	readonly step: number;
	readonly width: number;
	/** What the finger draws now: the strip (to another stop, or giving past Inbox) or the day. */
	track: "strip" | "edge" | "day" | null;
	dx: number;
}

/** A field being typed in, the divider: a finger there edits or resizes, it does not swipe (the plugin's `swipeStartsAt`). */
const NOT_SWIPED = ".tc-quick-row, [data-own-swipe]";

/** The ribbon's gestures over the element `ribbon`, the pointer followed on the view's window `win`. */
export function useRibbon(ribbon: RefObject<HTMLElement | null>, win: Window): RibbonMotion {
	const api = useScreenApi();
	const at = useMotionValue(placeOf(api.getState().stop));
	const turn = useMotionValue(0);
	const share = useMotionValue(api.getState().share);
	const motion = useMemo(() => ({ at, turn, share }), [at, turn, share]);
	const strip = useRef<AnimationPlaybackControls | null>(null);
	const day = useRef<AnimationPlaybackControls | null>(null);
	const hold = useRef<Hold | null>(null);
	const strokes = useRef(new WheelStrokes());
	const wheeled = useRef<WheelEvent | null>(null);

	useEffect(() => followStore(api, motion, strip, day, hold), [api, motion]);
	/** The day's title names whichever day stands nearer, as the slide passes half way (the plugin's `onNearer`), whatever slides it. */
	useEffect(
		() =>
			motion.turn.on("change", (turned) => {
				const s = api.getState();
				s.nameDay(s.companion !== null && Math.abs(turned) * 2 > 1 ? s.companion.day : null);
			}),
		[api, motion],
	);
	useEffect(
		() => () => {
			strip.current?.stop();
			day.current?.stop();
		},
		[],
	);

	useGesture(
		{
			onDrag: ({ first, last, movement: [mx], event, cancel, tap, timeStamp }) => {
				/** A tap while the screen still runs leaves it running to its place, and goes to what it hit (F37). */
				if (tap || (event as PointerEvent).pointerType === "mouse") return;
				const screen = api.getState();
				const x = (event as PointerEvent).clientX;
				if (first) {
					if ((event.target as Element | null)?.closest?.(NOT_SWIPED) || !screen.claim("ribbon")) return cancel();
					hold.current = catchScreen(api, motion, strip, day, event.target as Element | null, ribbon.current?.clientWidth ?? 0, x, timeStamp);
				}
				const held = hold.current;
				if (!held) return;
				if (api.getState().gesture !== "ribbon") {
					hold.current = null;
					land(api, motion, strip, day, held, 0);
					return cancel();
				}
				held.speed.update(x, timeStamp);
				draw(api, motion, held, held.from + mx);
				if (!last) return;
				hold.current = null;
				api.getState().release("ribbon");
				land(api, motion, strip, day, held, tap ? 0 : held.speed.velocity);
			},
			onWheel: ({ event }) => {
				/**
				 * @use-gesture calls the handler once more when the wheel goes quiet (after a pause on the clock), with the last
				 * event again: the pager reads each event of the fingers once, so a pause never doubles one (Decision 67).
				 */
				if (event === wheeled.current) return;
				wheeled.current = event;
				const pinch = event.ctrlKey || event.metaKey;
				/** Sideways the fingers are the ribbon's, never a scroll of what is under them (the plugin's `Swipe`). */
				if (!pinch && Math.abs(event.deltaX) > Math.abs(event.deltaY)) event.preventDefault();
				const step = strokes.current.feed({ dx: event.deltaX, dy: event.deltaY, t: event.timeStamp, ctrl: pinch });
				if (step !== 0 && api.getState().gesture === null) api.getState().step(step);
			},
		},
		{
			/**
			 * On the ribbon's own element, its listeners not passive, as the plugin's: a sideways stroke's default is prevented,
			 * and the browser hands the page every wheel event as it comes, never merging those that wait for a busy page
			 * (React's own wheel listener is passive).
			 */
			target: ribbon,
			eventOptions: { passive: false },
			window: win,
			drag: {
				/** The pointer is followed on the view's window, not captured by the card under the finger: a long press there can hand it to the drag mid-swipe, and the ribbon's gesture still ends. */
				pointer: { capture: false },
				axis: "x",
				filterTaps: true,
				threshold: LAYOUT.pressTolerance,
			},
		},
	);
	return motion;
}

/**
 * The store's word drawn: a new stop runs the strip there from where it is drawn; a day turned to (`arrival`) comes in
 * from its side (the shown day's copy put where the companion stood, so nothing jumps) and runs to its place, the day
 * it turned from sliding out, then the store hears that it landed. A finger holding the screen draws it itself.
 */
function followStore(api: ScreenStore, motion: RibbonMotion, strip: { current: AnimationPlaybackControls | null }, day: { current: AnimationPlaybackControls | null }, hold: { current: Hold | null }): () => void {
	return api.subscribe((s, was) => {
		if (s.stop !== was.stop && !hold.current) {
			strip.current?.stop();
			strip.current = settle(motion.at, placeOf(s.stop));
		}
		if (s.arrival.seq !== was.arrival.seq) {
			day.current?.stop();
			motion.turn.set(motion.turn.get() + s.arrival.way);
			day.current = settle(motion.turn, 0, () => api.getState().settleDay());
		}
		if (s.share !== was.share && s.gesture !== "divider") motion.share.set(s.share);
	});
}

/**
 * A finger comes down on the ribbon: whatever runs stops where it is seen (a scroll catching its glide, F47), and the
 * finger draws on from there; turns of the day that waited are dropped.
 */
function catchScreen(api: ScreenStore, motion: RibbonMotion, strip: { current: AnimationPlaybackControls | null }, day: { current: AnimationPlaybackControls | null }, target: Element | null, width: number, x: number, time: number): Hold {
	strip.current?.stop();
	day.current?.stop();
	api.getState().dropTurns();
	const step = stopDistance(width);
	const lane = target?.closest?.(".tc-stage-col")?.clientWidth || width / 2;
	const turned = motion.turn.get();
	const from = turned !== 0 ? turned * lane : (placeOf(api.getState().stop) - motion.at.get()) * step;
	return { from, speed: new PointerSpeed(x, time), lane, step, width, track: null, dx: from };
}

/**
 * The screen drawn `dx` px from where it stands (positive: right, back): on the track the way it goes (the strip to the
 * next stop, the day to the next day, the strip giving past Inbox), never past the next screen; the other track stands.
 */
function draw(api: ScreenStore, motion: RibbonMotion, held: Hold, dx: number): void {
	const s = api.getState();
	const shift = dx < 0 ? 1 : -1;
	const to = dx === 0 ? null : stepFrom(s.stop, s.shown.day.isToday, shift);
	const track = dx === 0 ? held.track : to === null ? "edge" : to.kind === "day" ? "day" : "strip";
	if (track !== "day" && s.companion !== null) {
		motion.turn.set(0);
		s.settleDay();
	}
	if (track === "day") {
		if (motion.at.get() !== placeOf(s.stop)) motion.at.set(placeOf(s.stop));
		const side = shift;
		if (s.companion?.side !== side) s.peek(s.dayOffset + side, side);
		motion.turn.set(Math.max(-1, Math.min(1, dx / held.lane)));
	} else if (track === "edge") motion.at.set(placeOf(s.stop) - edgeGive(dx, held.width) / held.step);
	else if (track === "strip") motion.at.set(placeOf(s.stop) - Math.max(-1, Math.min(1, dx / held.step)));
	held.track = track;
	held.dx = dx;
}

/**
 * The finger let go going `velocity` px per ms: the screen goes on to the next one if it came half the way or was flicked
 * there, else back (`swipeStep`); one swipe is one place at most. The strip runs to its stop; the day comes in or goes back.
 */
function land(api: ScreenStore, motion: RibbonMotion, strip: { current: AnimationPlaybackControls | null }, day: { current: AnimationPlaybackControls | null }, held: Hold, velocity: number): void {
	const s = api.getState();
	const shift = held.dx < 0 ? 1 : -1;
	if (held.track === "day") {
		const moved = swipeStep(-held.dx, held.lane, -velocity);
		if (moved === shift && s.companion?.side === shift) return s.arrive();
		day.current?.stop();
		day.current = settle(motion.turn, 0, () => api.getState().settleDay());
		return;
	}
	const to = held.track === "strip" ? stepFrom(s.stop, s.shown.day.isToday, shift) : null;
	if (to?.kind === "stop" && swipeStep(-held.dx, held.step, -velocity) === shift) return s.setStop(to.stop);
	strip.current?.stop();
	strip.current = settle(motion.at, placeOf(s.stop));
}

/**
 * The ribbon's window and its strip of columns, drawn where the gestures put them: the stylesheet lays the columns out
 * from the strip's place and the day list's share (`ribbonFrame`, `--tc-list-share`), nothing measured.
 */
export function RibbonFrame({ motion: ribbonMotion, ribbon, children }: { readonly motion: RibbonMotion; readonly ribbon: RefObject<HTMLDivElement | null>; readonly children: ReactNode }) {
	const shift = useTransform(ribbonMotion.at, (at) => ribbonFrame(at).shift);
	const dayList = useTransform(ribbonMotion.at, (at) => ribbonFrame(at).dayList);
	const style = { [PROPERTY.ribbonShift]: shift, [PROPERTY.ribbonDayList]: dayList, [PROPERTY.listShare]: ribbonMotion.share } as unknown as CSSProperties;
	return (
		<RibbonMotionContext.Provider value={ribbonMotion}>
			<motion.div className="tc-ribbon" ref={ribbon} style={style}>
				<div className="tc-ribbon-track">{children}</div>
			</motion.div>
		</RibbonMotionContext.Provider>
	);
}
