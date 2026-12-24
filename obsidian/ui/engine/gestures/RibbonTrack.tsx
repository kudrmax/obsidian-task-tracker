import { motion, type MotionValue, useMotionValueEvent, useSpring, useTransform } from "motion/react";
import { type CSSProperties, type HTMLAttributes, type ReactNode, type Ref, useLayoutEffect } from "react";
import { LANDING } from "./followPager";
import { PROPERTY } from "../../shared/design";

/**
 * The strip of columns, `width` percent of the window, each column `share` percent of it, standing where the ribbon puts it.
 * Its place is its own `transform`, not Motion's `x`: Motion, measuring a moving card inside the strip, takes the `x` of
 * the card's ancestors off (`resetTransform`, «none») and puts it back at its next render, which a card measured as a
 * stroke begins left to the next frame, so the strip stood at Inbox for a frame (Decision 126). Its place is also
 * `--tc-ribbon-at`, by which the column at the window's left edge makes the folder button its room.
 */
export function RibbonTrack({ at, className, width, share, shown, children }: { readonly at: MotionValue<number>; readonly className: string; readonly width: number; readonly share: number; readonly shown: number; readonly children: ReactNode }) {
	const transform = useTransform(at, (columns) => `translateX(${-columns * share}%)`);
	return (
		<motion.div className={className} style={{ transform, width: `${width}%`, [PROPERTY.ribbonAt]: at, [PROPERTY.ribbonWindow]: `${shown}%` } as unknown as CSSProperties}>
			{children}
		</motion.div>
	);
}

/** A column of the strip whose width goes with the ribbon's place (`widthAt`, the layout's): drawn by Motion each frame, React drawing nothing while it moves. */
export function StripColumn({ at, widthAt, className, style, children }: { readonly at: MotionValue<number>; readonly widthAt: (at: number) => string; readonly className: string; readonly style: CSSProperties; readonly children: ReactNode }) {
	const width = useTransform(at, widthAt);
	return (
		<motion.section className={className} style={{ ...style, width } as unknown as CSSProperties}>
			{children}
		</motion.section>
	);
}

/** A divider of the strip that stands off its place by the ribbon's place (`leftAt`, the layout's): drawn by Motion each frame. */
export function StripRule({ at, leftAt, children }: { readonly at: MotionValue<number>; readonly leftAt: (at: number) => string; readonly children: ReactNode }) {
	const left = useTransform(at, leftAt);
	return (
		<motion.div className="tc-rule" style={{ left } as unknown as CSSProperties}>
			{children}
		</motion.div>
	);
}

/**
 * The wheel at the screen's foot, turning with the ribbon (the design's «Колёсико»: «лента колёсика крутится синхронно»):
 * its place, `--tc-wheel-at` (0 Inbox–Soon to `last` the calendar; the days past it stand at the calendar; Done at Inbox,
 * the window narrowed by `--tc-wheel-done`), drawn by Motion
 * from the ribbon's place each frame. While a finger holds it, it stands where the finger has it (`held`); let go towards
 * `landing`, it lands there from where the finger left it by the ribbon's own spring (`LANDING`), and follows the ribbon
 * again once both stand there (`onLanded`): no second curve, no wait on a stylesheet's glide.
 */
export function StripWheel({ ref, at, last, held, landing, onLanded, className, children, ...rest }: { readonly ref?: Ref<HTMLDivElement>; readonly at: MotionValue<number>; readonly last: number; readonly held: number | null; readonly landing: { readonly from: number; readonly to: number } | null; readonly onLanded: () => void; readonly className: string; readonly children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, "className" | "children">) {
	const turned = useTransform(at, (columns) => Math.min(last, Math.max(0, columns)));
	/** Done stands before the wheel's first icon (F257): the window narrows to Inbox as the ribbon goes there, the icons stay. */
	const done = useTransform(at, (columns) => Math.min(1, Math.max(0, -columns)));
	const lands = useSpring(turned.get(), LANDING);
	const landed = useTransform(lands, (columns) => Math.max(0, columns));
	useLayoutEffect(() => {
		if (!landing) return;
		lands.jump(landing.from);
		lands.set(landing.to);
	}, [landing, lands]);
	const arrived = () => landing !== null && Math.abs(lands.get() - landing.to) < ARRIVED && Math.abs(turned.get() - landing.to) < ARRIVED;
	useMotionValueEvent(lands, "change", () => arrived() && onLanded());
	useMotionValueEvent(turned, "change", () => arrived() && onLanded());
	return (
		<motion.div ref={ref} className={className} style={{ [PROPERTY.wheelAt]: held === null ? (landing ? landed : turned) : Math.max(0, held), [PROPERTY.wheelDone]: done, [PROPERTY.wheelLast]: last } as unknown as CSSProperties} {...(rest as object)}>
			{children}
		</motion.div>
	);
}

/** The ribbon and the wheel stand at the wheel's place once this near it. */
const ARRIVED = 0.01;
