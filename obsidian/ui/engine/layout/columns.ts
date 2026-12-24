import { type RefObject, useEffect, useState } from "react";
import { DESIGN } from "../../shared/design";
import type { FunnelList, FunnelModel, FunnelPlace, FunnelSpot, ListId, ShownList, StripColumn, ViewLayout } from "../port";
import type { Screen } from "../store";

/** Where the ribbon stands: one of the funnel's places the core gives (`FunnelModel.places`); Done–Inbox while the search keeps Done in sight (F257). */
export type Stop = FunnelSpot;
/** Done's place: a column left of the strip's first (the design's «Колонка Done»: the whole strip one column on). */
const DONE = -1;

/** Where a screen is mounted: Obsidian's leaf (the main screen, a pop-out) or a note's block. */
export type Place = "leaf" | "note";

/** A row counts as this tall until it is drawn and measured, by the virtualizer and the drag alike: a card and its gap at the default size. */
export const ROW_PX = DESIGN.cardHeight + DESIGN.cardGap;

/** A column of the strip the ribbon slides, left to right (the core's `FunnelModel.strip`); Done stands left of it. */
export type Column = StripColumn | "done";

/** The ribbon's window shows two columns side by side. */
const SHOWN = 2;

/** The funnel's strip and stops as the ribbon walks them: the core's `FunnelModel`, never listed here. */
type StripModel = Pick<FunnelModel, "strip" | "stops"> & Partial<Pick<FunnelModel, "names">>;

/** A funnel's place that is also a list the core names (`FunnelModel.names`): Inbox and every Soon's. */
type NamedPlace = Extract<FunnelPlace, keyof FunnelModel["names"]>;

/**
 * The ribbon's strip as the core gives it (`FunnelModel`, Soon whole or split): its columns left to right, its stops,
 * where each stands and what it shows. The one place the screen reads the strip; every gesture, column and the wheel go
 * through it.
 */
export class Strip {
	/** The strip's columns left to right, Done not among them. */
	readonly columns: readonly Column[];
	/** The stops a swipe and the wheel walk, left to right. */
	readonly stops: readonly FunnelPlace[];
	/** The strip's width, in percent of the ribbon's window, and each column's, in percent of the strip. */
	readonly width: number;
	readonly share: number;
	/** The ribbon's window, in percent of the strip: the two columns a stop shows (#128: 40 % with Split Soon's five columns). */
	readonly window: number;
	/** The ribbon's last stop, the day and its calendar, in places: past it the places are the days, one a day. */
	readonly calendar: number;
	/** The last stop whose two columns split the window in half: the day list goes from half to the divider's width from it to the calendar. */
	private readonly lastHalf: number;

	constructor(private readonly model: StripModel) {
		this.columns = model.strip;
		this.stops = model.stops.map((stop) => stop.place);
		this.width = (this.columns.length / SHOWN) * 100;
		this.share = 100 / this.columns.length;
		this.window = SHOWN * this.share;
		this.calendar = this.offsetOf("calendar");
		this.lastHalf = Math.max(...model.stops.filter((stop) => stop.halves).map((stop) => this.offsetOf(stop.place)));
	}

	/** The two columns a stop shows, left and right; a stop the strip has not is its calendar's. */
	shownAt(stop: Stop): readonly [Column, Column] {
		if (stop === "done") return ["done", this.columns[0]];
		return (this.model.stops.find((one) => one.place === stop) ?? this.model.stops[this.model.stops.length - 1]).columns;
	}

	/** How far the strip stands from its start at a stop, in columns: where the ribbon's gestures take it. */
	offsetOf(stop: Stop): number {
		return stop === "done" ? DONE : this.columns.indexOf(this.shownAt(stop)[0]);
	}

	/** The stop the ribbon stands at at `place`: Done's, a stop's, the calendar's past it. */
	stopAt(place: number): Stop {
		if (place === DONE) return "done";
		return this.stops.find((stop) => this.offsetOf(stop) === Math.min(place, this.calendar)) ?? "calendar";
	}

	/** A step on or back as a swipe takes it (the keys ← and →): the stops, the day's calendar, then a day a step; back from today's calendar or an earlier day to the stop before it. */
	stepped(stop: Stop, day: number, shift: -1 | 1): { readonly stop: Stop; readonly day: number } {
		if (stop === "calendar" && (shift > 0 || day > 0)) return { stop, day: day + shift };
		const at = Math.min(Math.max(0, this.stops.indexOf(stop as FunnelPlace) + shift), this.stops.length - 1);
		return { stop: this.stops[at], day: 0 };
	}

	/**
	 * The day list's column at `at` (places, the strip's stops): half the ribbon at every stop of lists, as they split it
	 * (CLAUDE.md, «Behaviours Max had to ask for twice»); at the calendar the list's width the divider set and its half of
	 * the divider; between the last stop of halves and the calendar each width mixed by the way gone (the design's
	 * «Переход»). The calendar keeps the width it has at the calendar all the way (the stylesheet's `.is-timeline`).
	 */
	dayColumnWidth(at: number): string {
		const toward = Math.min(1, Math.max(0, at - this.lastHalf));
		return `calc(${this.share}% + ${toward} * (var(--tc-ribbon-list-width) + var(--tc-divider) / 2 - ${this.share}%))`;
	}

	/**
	 * Where the divider after the strip's column `column` stands off its meeting point, at the ribbon's place `at`: in the
	 * middle of the window at the place that shows both its columns, whole past the window's edge where only one of them
	 * shows, and between the two with the strip (the design's «Переход»: at the last list stop the divider beside the
	 * calendar waits past the right edge and comes in to the list's width).
	 */
	ruleShift(column: number): (at: number) => string {
		return (at) => `calc(${Math.min(1, Math.max(-1, column - at))} * var(--tc-divider) / 2)`;
	}

	private pxOf(place: number, w: PlaceWidths): number {
		return place <= this.calendar ? place * w.stop : this.calendar * w.stop + (place - this.calendar) * w.day;
	}

	private placeOfPx(px: number, w: PlaceWidths): number {
		return px <= this.calendar * w.stop ? px / w.stop : this.calendar + (px - this.calendar * w.stop) / w.day;
	}

	/**
	 * The place `px` of fingers on from `base`, each place as wide as it is drawn, so the columns and the day's pages stay
	 * under the fingers on either side of the calendar, whatever width the divider gave the list. On one side it is the
	 * pager's own count, `base + px / width`.
	 */
	placesAfter(base: number, px: number, w: PlaceWidths): number {
		const edge = this.calendar * w.stop;
		const from = this.pxOf(base, w);
		const to = from + px;
		if (from <= edge && to <= edge) return base + px / w.stop;
		if (from >= edge && to >= edge) return base + px / w.day;
		return this.placeOfPx(to, w);
	}

	/** The px a place counts for a landing from `from` to `to`: a day's past the calendar, else a stop's. */
	landingWidth(from: number, to: number, w: PlaceWidths): number {
		return Math.max(from, to) > this.calendar ? w.day : w.stop;
	}

	/** The engine's lists the ribbon's two columns at `stop` draw, as the core's layout fills its columns; Done's own column holds none of them. */
	listsAt(stop: Stop, layout: ViewLayout): readonly ListId[] {
		return this.shownAt(stop).flatMap((id) => layout.columns.find((column) => column.id === id)?.lists.map((one) => one.list) ?? []);
	}

	/**
	 * What each stop shows (the one place it is said): the lists a screen mounted at `place` shows at `stop`; a note's block
	 * shows the list of its own view's layout (By project's one); a layout that doesn't swipe, every list its columns draw at
	 * once.
	 */
	columnsOf(place: Place, stop: Stop, layout: ViewLayout): readonly ListId[] {
		return place === "leaf" && layout.swipe === "pages" ? this.listsAt(stop, layout) : listsOf(layout);
	}

	/** The lists a screen mounted at `place` can bring into sight: the ribbon turns to any; a note's block shows its own. */
	reachOf(place: Place, layout: ViewLayout): readonly ListId[] {
		return [...new Set(this.stops.flatMap((stop) => this.columnsOf(place, stop, layout)))];
	}

	/**
	 * The stop that brings `list` into sight from `stop`, in the ribbon's `layout`: Done's own for Done, and Done kept while
	 * its Inbox column shows the list; By project's list where it stands; a list of the funnel where the core says
	 * (`placeShowing`: the same stop while it shows it, else the nearest that does, Done counted as Inbox).
	 */
	stopShowing(stop: Stop, list: ShownList, layout: ViewLayout, placeShowing: PlaceShowing): Stop {
		if (list === "done") return "done";
		if (stop === "done" && this.listsAt(stop, layout).includes(list)) return stop;
		if (list === "projects") return stop;
		return placeShowing(list, stop);
	}

	/**
	 * The stop of this strip that stands for `stop`, one of the other Soon's (kept from before Split Soon turned, or set
	 * from outside): itself while the strip has it; a Soon's place is the list of the same name, so the core's
	 * `placeShowing` of that list from that place is the place showing it now (Soon's near part split, Soon whole).
	 */
	stopFor(stop: Stop, placeShowing: PlaceShowing): Stop {
		if (stop === "done" || this.stops.includes(stop)) return stop;
		return this.namesList(stop) ? placeShowing(stop, stop) : "calendar";
	}

	/** Whether `place` is a list the core's model names (its `names`), so the core can say where that list shows now. */
	private namesList(place: FunnelPlace): place is NamedPlace {
		return this.model.names !== undefined && place in this.model.names;
	}

	/** The first place the ribbon may stand at from `stop`: Done's while it stands there, else Inbox's; a swipe from Done leaves it for good. */
	firstPlace(stop: Stop): number {
		return stop === "done" ? DONE : 0;
	}
}

/**
 * Soon whole, as the core's funnel stands with Split Soon off: the strip the guarded tests of «one swipe, one place» and
 * «halves at Inbox and Soon» read through the free functions below (CLAUDE.md, «Behaviours Max had to ask for twice»).
 * The screen never draws it: it draws the core's (`Screen.strip`). It is written out here because those tests call the
 * free functions without a strip and the engine runs no code of the core, so it cannot ask the core's `funnelModel` for
 * it; `tests/ui/engine/stripModel.test.ts` checks it is the core's model with Split Soon off.
 */
export const WHOLE = new Strip({
	strip: ["inbox", "soon", "day", "timeline"],
	stops: [
		{ place: "inbox", columns: ["inbox", "soon"], lists: ["inbox", "backlog", "soon"], halves: true },
		{ place: "soon", columns: ["soon", "day"], lists: ["soon", "day"], halves: true },
		{ place: "calendar", columns: ["day", "timeline"], lists: ["day"], halves: false },
	],
});

export const STRIP_WIDTH = WHOLE.width;
export const COLUMN_SHARE = WHOLE.share;
export const shownAt = (stop: Stop): readonly [Column, Column] => WHOLE.shownAt(stop);
export const offsetOf = (stop: Stop): number => WHOLE.offsetOf(stop);
export const CALENDAR = WHOLE.calendar;
export const stepped = (stop: Stop, day: number, shift: -1 | 1) => WHOLE.stepped(stop, day, shift);
export const dayColumnWidth = (at: number): string => WHOLE.dayColumnWidth(at);
export const ruleShift = (stop: Stop) => WHOLE.ruleShift(WHOLE.offsetOf(stop));
export const placesAfter = (base: number, px: number, w: PlaceWidths): number => WHOLE.placesAfter(base, px, w);
export const landingWidth = (from: number, to: number, w: PlaceWidths): number => WHOLE.landingWidth(from, to, w);

/** The engine's lists a still layout's columns draw, left to right and top to bottom (the core's `ViewLayout`): By project's its one list. */
const listsOf = (layout: ViewLayout): readonly ListId[] => layout.columns.flatMap((column) => column.lists.map((one) => one.list));

/** The core's rule of the funnel's place that brings a list into sight (`funnelPlaceShowing`), asked through the port. */
export type PlaceShowing = (list: FunnelList, at: FunnelSpot) => FunnelPlace;

/**
 * The stop a tap on the wheel's icon of `list` turns to from `stop` (`showing`, the store's `stopShowing`); the
 * calendar's own for none. From Done the wheel leaves it, as Inbox's own stop does (F257).
 */
export function wheelStop(stop: Stop, list: ListId | null, showing: (from: Stop, list: ListId) => Stop): Stop {
	if (list === null) return "calendar";
	return showing(stop === "done" ? "inbox" : stop, list);
}

/**
 * Where each day stands on the ribbon past the calendar (Decision 146): the stops, then one place a day from `origin`, the
 * day at the calendar's own place (today, or an earlier day the arrows went back to). For one turn a far day may stand
 * beside the day turned to (`alias`), so going back to today from a far day, or to a day picked far ahead, is one page,
 * not a run through the days between. A line stands as it should (`plain`) once the ribbon rests.
 */
export class DayLine {
	private constructor(
		/** The strip the line runs along: its stops before the calendar, the days past it. */
		readonly strip: Strip,
		private readonly origin: number,
		private readonly alias: { readonly day: number; readonly at: number } | null,
	) {}

	/** The line the ribbon rests on with `day` shown: today at the calendar, or a day before it there. */
	static plain(day: number, strip: Strip = WHOLE): DayLine {
		return new DayLine(strip, Math.min(0, day), null);
	}

	/** Whether this is the line `plain(day)` gives, on `strip` (its own while none is named). */
	isPlain(day: number, strip: Strip = this.strip): boolean {
		return strip === this.strip && this.alias === null && this.origin === Math.min(0, day);
	}

	/** How many days past the calendar `day`'s page stands. */
	pos(day: number): number {
		return this.alias?.day === day ? this.alias.at : day - this.origin;
	}

	/** Where the ribbon stands, in places, at `stop` showing `day`. */
	placeOf(stop: Stop, day: number): number {
		return stop === "calendar" ? this.strip.calendar + this.pos(day) : this.strip.offsetOf(stop);
	}

	/**
	 * Where the day's pages stand at the ribbon's `place`, in pages from the calendar's own: past the calendar one a place;
	 * at Inbox and Soon today's page, whose day list they show; between Soon and the calendar from today's page to the
	 * calendar's own with the strip, so a line that starts before today turns the visible page as the strip moves, never in
	 * a frame (on the plain line today's page is the calendar's own, and nothing turns).
	 */
	laneAt(place: number): number {
		const calendar = this.strip.calendar;
		return place >= calendar ? place - calendar : Math.min(1, calendar - place) * this.pos(0);
	}

	/** The day a place shows: past the calendar its page's, at Inbox and Soon today. */
	dayAt(place: number): number {
		if (place < this.strip.calendar) return 0;
		const at = Math.round(place - this.strip.calendar);
		return this.alias?.at === at ? this.alias.day : at + this.origin;
	}

	/** The ribbon stood at `place` (never before the first): the stop, and past the calendar the day, the screen shows from now on. */
	standAt(screen: Pick<Screen, "stop" | "setStop" | "showDay">, place: number): void {
		const at = Math.max(this.strip.firstPlace(screen.stop), place);
		screen.setStop(this.strip.stopAt(at));
		screen.showDay(this.dayAt(at));
	}

	/**
	 * The line a turn from the ribbon's place `from` to `stop` and `day` runs on: an earlier day than the calendar's own
	 * becomes it; a day further than the next from where the ribbon stands is drawn beside it, the one way it lies. To
	 * Inbox or Soon the line stays as it is until the ribbon rests, so no page changes its day under the eye.
	 */
	toward(from: number, stop: Stop, day: number): DayLine {
		if (stop !== "calendar") return this;
		const base = new DayLine(this.strip, Math.min(this.origin, day), null);
		const shown = from >= this.strip.calendar ? this.dayAt(from) : null;
		if (shown === null) return base.pos(day) > 1 ? new DayLine(this.strip, base.origin, { day, at: 1 }) : base;
		const apart = base.pos(day) - base.pos(shown);
		return Math.abs(apart) > 1 ? new DayLine(this.strip, base.origin, { day: shown, at: base.pos(day) - Math.sign(apart) }) : base;
	}

	/** `place` on this line as it stands on `next`: the same day at the same fraction of the way to the next. */
	moved(place: number, next: DayLine): number {
		const calendar = this.strip.calendar;
		if (place < calendar) return place;
		const at = Math.round(place - calendar);
		return next.placeOf("calendar", this.dayAt(place)) + (place - calendar - at);
	}
}

/** The ribbon stood at a stop's place of `strip` (the wheel's tap and turn): that stop, today's list beside it, on the line it rests on. */
export const standAt = (strip: Strip, screen: Pick<Screen, "stop" | "setStop" | "showDay">, place: number): void => DayLine.plain(0, strip).standAt(screen, place);

/**
 * The ribbon's and its calendar's widths as the browser draws them, read as a gesture needs them (as @use-gesture's pager
 * example reads the window's): the one place the screen reads them. Before the calendar is drawn, half the ribbon.
 */
export function drawnWidths(ribbon: HTMLElement | null, calendar: HTMLElement | null): { readonly view: number; readonly calendar: number } {
	const view = ribbon?.clientWidth ?? 0;
	return { view, calendar: calendar?.clientWidth ?? view / 2 };
}

/** A box as the browser draws it, px. */
export interface DrawnBox {
	readonly width: number;
	readonly height: number;
}

/**
 * The box the browser draws `el` in, as it changes (a `ResizeObserver` of its own window, named in the owners' guard):
 * a still layout's columns are the core's widths for its width; a list's foot is the room a revealed card keeps clear
 * of. Null before it is drawn.
 */
export function useDrawnBox(el: RefObject<HTMLElement | null>): DrawnBox | null {
	const [box, setBox] = useState<DrawnBox | null>(null);
	useEffect(() => {
		const node = el.current;
		const view = node?.ownerDocument.defaultView;
		if (!node || !view) return;
		const observer = new view.ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
		observer.observe(node);
		return () => observer.disconnect();
	}, [el]);
	return box;
}

/** How wide a place is drawn, px: a stop's step is half the ribbon; past the calendar a day is the day list's column. */
export interface PlaceWidths {
	readonly stop: number;
	readonly day: number;
}
