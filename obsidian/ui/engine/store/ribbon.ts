import { DESIGN } from "../../shared/design";
import { type Stop, Strip } from "../layout/columns";
import type { DividerStop, FunnelModel, LayoutPort, LayoutWidths, ScreenData, ScreenReads, ScreenRules } from "../port";
import { share } from "./share";
import { type Kit, NONE, type Zoom } from "./kit";

/** The day shown and where the columns stand (spec, «Where things stand»): the ribbon's stop, the day and the days drawn beside it, the calendar's zoom, the divider's share. */
export interface RibbonState {
	/**
	 * The days drawn beside the shown one, as they stood, by their offset: the day's pages a turn brings into sight and the
	 * day turned away from, each drawn as it was however fast the strokes came. The few near the shown day only.
	 */
	readonly left: Readonly<Record<number, { readonly shown: ScreenData; readonly read: ScreenData }>>;
	/** The shown day, in days from today. */
	readonly dayOffset: number;
	readonly stop: Stop;
	/** The funnel as the settings stand (the port's, Soon whole or split): the wheel's icons and their names. */
	readonly funnel: FunnelModel;
	/** The ribbon's strip and stops, the core's funnel's: where every gesture, column and the wheel stand. */
	readonly strip: Strip;
	/** The calendar's zoom (spec, «Time scale»): kept on the device by the host. */
	readonly zoom: Zoom;
	/** The day list's share of the columns beside the calendar, as the divider set it (F51–F53): kept on the device by the host. */
	readonly listShare: number;
	/** The divider is dragged and no step into the middle or out of it glides now: the list's width follows the hand at once; else a change glides (F52). */
	readonly listFollow: boolean;
	/** The list's bounds on a phone (the port's): the stylesheet draws a kept share within them as the window changes. */
	readonly listBounds: { readonly min: number; readonly max: number };
	/** The port's slow speed, px/ms: a finger slower than it is careful. */
	readonly slowSpeed: number;
}

export interface RibbonActions {
	/** The ribbon to `stop`; a place of the other Soon (one kept from before the setting changed) is the one it stands for now. */
	setStop(stop: Stop): void;
	/**
	 * The ribbon's place past the calendar as a finger lets it go (`offset` days from today): the day shown from now on, the
	 * day turned away from kept for its page still in sight.
	 */
	showDay(offset: number): void;
	/** A day arrow (F41): the day before or after the shown one, past the calendar where the days turn; the ribbon turns there as a swipe does, a tap while it turns waiting its turn (F46). */
	turnDay(shift: -1 | 1): void;
	/** The day's title tapped (F42): back to today, in one turn from however far (F45); today's title does nothing. */
	backToToday(): void;
	/** Reads the days `offsets` (other than the shown one) for the pages a finger draws into sight, kept as the days turned away from are. */
	peekDays(offsets: readonly number[]): void;
	setZoom(zoom: Zoom): void;
	/** The list's width that puts the divider in the middle of a ribbon `viewWidth` wide (the port's rule). */
	dividerMiddle(viewWidth: number): number;
	/** A still layout's columns' widths at the divider's `share`, in a view `viewWidth` wide (the core's, through the port); null for the ribbon. */
	stillWidths(viewWidth: number, share: number): LayoutWidths | null;
	/**
	 * The divider dragged to stand `wanted` px from the view's left (on the ribbon, the list that wide) at `speed` px/ms:
	 * where the layout's rule (the port's) stands it, the share set to it.
	 */
	dragDivider(wanted: number, viewWidth: number, speed: number): DividerStop;
	followList(follow: boolean): void;
}

/** The store's ribbon part, over its port and the store's one way to change and to write (`Kit`). */
export function ribbonSlice(kit: Kit<ScreenReads & LayoutPort & Pick<ScreenRules, "placeShowing">>, zoom: Zoom, listShare: number): RibbonState & RibbonActions {
	const { port, get, set } = kit;
	const funnel = port.funnel();
	/** Days kept beside the shown one, either way: as many as fast strokes can leave in sight at once. */
	const LEFT_KEPT = 4;
	/** The day `dayOffset` shown: the one turned away from kept for its page still in sight, a day already drawn in sight read again over what it drew. */
	const showDay = (dayOffset: number) => {
		const { dayOffset: from, shown, read, left } = get();
		if (dayOffset === from) return;
		const drawn = left[dayOffset];
		const fresh = port.read(dayOffset);
		const next = drawn ? share(drawn.read, fresh) : fresh;
		const kept = Object.entries(left).filter(([day]) => Math.abs(Number(day) - dayOffset) <= LEFT_KEPT);
		set({ left: { ...Object.fromEntries(kept), [from]: { shown, read } }, dayOffset, read: next, shown: drawn ? share(drawn.shown, next) : next, fresh: NONE, gone: NONE });
	};
	/** The divider's rule in the layout drawn: the ribbon's own list beside the calendar, or a still layout's, the core's `layoutWidths`. */
	const dividerWidths = (viewWidth: number) => {
		const { layout } = get().view;
		return layout.swipe === "pages" ? port.listWidths(get().listShare, viewWidth, DESIGN.dividerWidth) : (port.layoutWidths(layout, get().listShare, viewWidth, DESIGN.dividerWidth)?.divider ?? port.listWidths(get().listShare, viewWidth, DESIGN.dividerWidth));
	};
	const shareAt = (at: number, viewWidth: number): number => {
		const { layout } = get().view;
		return (layout.swipe === "pages" ? null : port.layoutShareAt(layout, at, viewWidth, DESIGN.dividerWidth)) ?? port.listShareOf(at, viewWidth, DESIGN.dividerWidth);
	};
	return {
		left: {},
		dayOffset: 0,
		stop: "calendar",
		funnel,
		strip: new Strip(funnel),
		zoom,
		listShare,
		listFollow: false,
		listBounds: port.listBounds,
		slowSpeed: port.slowSpeed,
		setStop(stop) {
			set({ stop: get().strip.stopFor(stop, port.placeShowing) });
		},
		showDay,
		turnDay(shift) {
			const day = get().dayOffset + shift;
			set({ stop: "calendar" });
			showDay(day);
		},
		backToToday() {
			if (get().dayOffset !== 0) showDay(0);
		},
		peekDays(offsets) {
			const { dayOffset, left } = get();
			const read = offsets
				.filter((day) => day !== dayOffset)
				.map((day): [number, { shown: ScreenData; read: ScreenData }] => {
					const had = left[day];
					const data = had ? share(had.read, port.read(day)) : port.read(day);
					return [day, had && had.read === data && had.shown === data ? had : { shown: data, read: data }];
				});
			if (read.every(([day, kept]) => left[day] === kept)) return;
			set({ left: { ...left, ...Object.fromEntries(read) } });
		},
		setZoom(next) {
			if (get().zoom !== next) set({ zoom: next });
		},
		dividerMiddle(viewWidth) {
			return dividerWidths(viewWidth).center;
		},
		stillWidths(viewWidth, share) {
			return port.layoutWidths(get().view.layout, share, viewWidth, DESIGN.dividerWidth);
		},
		dragDivider(wanted, viewWidth, speed) {
			const stop = port.dividerAt(wanted, dividerWidths(viewWidth), speed);
			const next = shareAt(stop.width, viewWidth);
			if (next !== get().listShare) set({ listShare: next });
			return stop;
		},
		followList(follow) {
			if (get().listFollow !== follow) set({ listFollow: follow });
		},
	};
}
