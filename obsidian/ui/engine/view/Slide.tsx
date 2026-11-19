import { motion, type MotionValue, useTransform } from "motion/react";
import { memo, type ReactNode } from "react";
import { useRibbonMotion } from "../gestures/Ribbon";
import { DayContext, useScreen } from "../store";

/**
 * Regions that slide (spec, «The owners»): the day's region of a column (its list, its calendar's day, its all-day rows)
 * as the day turns. The shown day stands `turn` of the column off its place (`useRibbonMotion`), the day beside it (the
 * one going out, or the next one a finger draws in) a whole column further on its side; each is seen only within its
 * column, as through a window. One number moves them both: a finger draws it, the arrows and the trackpad run it, so the
 * day comes in the same way whatever turned it (F43, F44). What the column draws for every day (its title, its hours)
 * stands outside the region and stays. Each copy draws its own day (`DayContext`); the copy beside is `still`: nothing in
 * it is a place to drop or a thing to carry.
 */
export function DaySlides({ className, children }: { readonly className: string; readonly children: (still: boolean) => ReactNode }) {
	const turn = useRibbonMotion()?.turn ?? null;
	const shown = useScreen((s) => s.dayOffset);
	const companion = useScreen((s) => (turn === null ? null : s.companion));
	if (turn === null)
		return (
			<div className={className} data-day={shown}>
				<DayContext.Provider value={shown}>{children(false)}</DayContext.Provider>
			</div>
		);
	const copies = companion === null ? [{ day: shown, side: 0 }] : [{ day: shown, side: 0 }, companion];
	return (
		<>
			{copies
				.slice()
				.sort((a, b) => a.day - b.day)
				.map(({ day, side }) => (
					<DayCopy key={day} day={day} side={side} turn={turn} className={className}>
						{children(side !== 0)}
					</DayCopy>
				))}
		</>
	);
}

const DayCopy = memo(function DayCopy({ day, side, turn, className, children }: { readonly day: number; readonly side: number; readonly turn: MotionValue<number>; readonly className: string; readonly children: ReactNode }) {
	const x = useTransform(turn, (t) => `${(t + side) * 100}%`);
	return (
		<motion.div className={className} style={{ x }} data-day={day} aria-hidden={side !== 0 || undefined}>
			<DayContext.Provider value={day}>{children}</DayContext.Provider>
		</motion.div>
	);
});
