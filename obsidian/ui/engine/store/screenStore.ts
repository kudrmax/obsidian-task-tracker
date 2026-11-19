import { DESIGN } from "../../design";
import { createStore, type StoreApi } from "zustand/vanilla";
import { DEFAULT_SHARE, type Stop, STOPS, stepFrom } from "../layout/columns";
import type { Destination, Edge, ListId, MenuItem, Now, ScreenContext, ScreenData, ScreenPort } from "../port";
import { share } from "./share";

export { type Stop, STOPS };

/** The one gesture that holds the pointer (spec, «Which gesture holds the pointer»). */
export type Gesture = "drag" | "ribbon" | "divider" | "resize" | "zoom";

/**
 * What was asked for while the day still slides, waiting for the slide to land (F46): a day's turn by the arrows, back to
 * today by the title, or a step of the ribbon (a stroke, a key), which is read where it leads only when its turn comes
 * (from today a step back leads to Soon, from another day to the day before).
 */
export type DayTurn = -1 | 1 | "today" | { readonly step: -1 | 1 };

/** A day the screen draws besides the shown one, as it stood: the day sliding out, or the next one drawn in under a finger. */
export interface DayCopy {
	readonly shown: ScreenData;
	readonly read: ScreenData;
}

/** Where the calendar was zoomed to: an hour's height, or the whole day whatever the calendar's height. */
export type Zoom = number | "wholeDay";

/** An open layer (spec, «Layers and focus»): the task's menu, with what the port offers in it. */
export type Layer = { readonly kind: "menu"; readonly id: string; readonly items: readonly MenuItem[] };

export interface ScreenState {
	/** What the screen draws: the last read, or a drop's preview until its write is read back. */
	readonly shown: ScreenData;
	/** The last read: the order the rows glide by (Motion's `layoutDependency`, stage 0 «Integration findings» 3). */
	readonly read: ScreenData;
	/** The shown day, in days from today: the day's list and its calendar show it. */
	readonly dayOffset: number;
	/**
	 * The day drawn beside the shown one while the day slides (F43, F44): the day going out, or the next one a finger draws
	 * in; `side`, where it stands from the shown day in columns (1: right of it). Null while the day stands.
	 */
	readonly companion: { readonly day: number; readonly side: -1 | 1 } | null;
	/** The companion's data, by its day. */
	readonly days: Readonly<Record<number, DayCopy>>;
	/** Each time the shown day turns: the way it came from (1: from the right), counted, so the slide runs once per turn. */
	readonly arrival: { readonly seq: number; readonly way: -1 | 1 };
	/** Turns asked for while the day slides, in order (F46). */
	readonly queue: readonly DayTurn[];
	/** The day the day's title names while a finger draws the next one in: whichever stands nearer (null: the shown day). */
	readonly titleDay: number | null;
	readonly stop: Stop;
	/** The day list's share beside the calendar as the divider was let go (kept on the device by the host). */
	readonly share: number;
	/** What the screen is read with: the chosen project. A change is a change of context, drawn in place (F23). */
	readonly context: ScreenContext;
	/** Counts the contexts: the lists are keyed by it, so a new one mounts without motion. */
	readonly contextSeq: number;
	readonly gesture: Gesture | null;
	/** The task carried now. */
	readonly lifted: string | null;
	/** The level the carried task would take where it stands now (its swipes there, `SwipeLevel`); null: its own. */
	readonly liftedDepth: number | null;
	/** Data came while a drag or its write held the screen still: read once they end. */
	readonly pending: boolean;
	/** The present minute from today's start, ticking each minute (spec, «Time»). */
	readonly now: Now;
	readonly layer: Layer | null;
	/** The new task's field: where it stands (the slot a typed task is written to), open while not null. */
	readonly entry: Destination | null;
	/** Where the carried plus would open the field: a list and the index among its rows, where they part for it. */
	readonly plusAt: { readonly into: ListId; readonly index: number } | null;
	/** Where the carried plus would open the field on the calendar: a minute of the shown day, where its place stands. */
	readonly plusMinute: number | null;
	/**
	 * Whether a carried card may scroll the room it is over (F162, the plugin's `AutoScroll`): only once it has headed into
	 * the room's edge and stayed there a quarter second; heading away, it stops.
	 */
	readonly scrollArmed: boolean;
	/** The calendar's zoom (spec, «Time scale»): kept on the device by the host. */
	readonly zoom: Zoom;
	/** The calendar's selected task: its two dots show, to resize it (F102); a tap elsewhere lets it go. */
	readonly selected: string | null;
	/** The task being resized by a dot, and which: its moving edge's time shows on a pill. */
	readonly resizing: { readonly id: string; readonly edge: "start" | "end" } | null;
	/** Counts the fields opened: each new one (after Enter) is a fresh, empty field. */
	readonly entrySeq: number;
	/**
	 * Tasks new in a region in the last read (a list's rows, the calendar's blocks): their rows come in; a row merely
	 * scrolled into sight does not, nor one that moved from one list to another (it glides).
	 */
	readonly fresh: ReadonlySet<string>;
	/** Tasks gone from a region in the last read (done, moved to another day or onto the calendar, taken back): their rows leave. */
	readonly gone: ReadonlySet<string>;
	/** A task to bring into sight in its list, once per `seq`. */
	readonly reveal: { readonly id: string; readonly seq: number } | null;
}

export interface ScreenActions {
	/** The ribbon one stop on (1) or back (-1); past the day's calendar, the days (a key, a trackpad's stroke). */
	step(shift: -1 | 1): void;
	setStop(stop: Stop): void;
	/** The day one on (1) or back (-1), as the title's arrows turn it; while the day slides, it waits its turn (F46). */
	turnDay(shift: -1 | 1): void;
	/** Back to today in one slide from wherever the day is, as a tap on the day's title (F42, F45). */
	toToday(): void;
	/** The day `day` drawn beside the shown one at `side` (a finger drawing it in). */
	peek(day: number, side: -1 | 1): void;
	/** The companion becomes the shown day; the shown day stays beside it, sliding out (`arrival` counts it). */
	arrive(): void;
	/** The slide has landed: the companion goes, and a turn that waited runs. */
	settleDay(): void;
	/** A finger caught the day mid-slide: the turns that waited are dropped (F47). */
	dropTurns(): void;
	/** The day the title names while a finger draws (null: the shown day). */
	nameDay(day: number | null): void;
	/** The divider let go at `share`. */
	setShare(share: number): void;
	/** Another context (a project chosen, or none): read again and drawn in place. */
	setContext(context: ScreenContext): void;
	/** Takes the last action back (F267). */
	undo(): void;
	/** Takes the pointer for `gesture` unless another holds it; whether it got it. A drag takes it from the ribbon (its long press already proved the ribbon still, dnd-kit's activation constraint), never from a pinch or a resize. */
	claim(gesture: Gesture): boolean;
	release(gesture: Gesture): void;
	lift(id: string): void;
	/** The carried task's level where it would land, as its swipes there set it. */
	setLiftedDepth(depth: number | null): void;
	/** The carried task drawn in another list while carried: the port's preview of it there (dnd-kit's «multiple containers»). */
	carryInto(id: string, to: Destination): void;
	/** Whether `to` takes the carried task (the port's answer): a place that refuses opens no place. */
	takes(id: string, to: Destination): boolean;
	/** The carried task's place back where it was taken: the screen as read, as over a place that refuses it. */
	carryHome(): void;
	/** The carried task let go at `to` (null: cancelled, or let go where nothing takes it). */
	drop(id: string, to: Destination | null): void;
	openMenu(id: string): void;
	closeLayer(): void;
	act(id: string, item: string): void;
	setPlusAt(at: { readonly into: ListId; readonly index: number } | null): void;
	setPlusMinute(minute: number | null): void;
	setZoom(zoom: Zoom): void;
	/** The edge the carried card heads into (`room:edge`; null: none): a new one waits a quarter second before it may scroll. */
	scrollToward(edge: string | null): void;
	/** A minute of the day as the clock writes it (the port's): «14:15». */
	clockOf(minute: number): string;
	/** Selects a task on the calendar (null: none). */
	select(id: string | null): void;
	/** A dot taken: the menu closes and the task is drawn as the port stretches it while the dot is pulled (`resizeTo`). */
	startResize(id: string, edge: Edge): void;
	resizeTo(id: string, edge: Edge, minute: number): void;
	/**
	 * The dot let go at `minute` (null: the pull cancelled, the task put back): what the port says it writes, written;
	 * `least`, the minutes of the shortest length kept. Whether anything was written.
	 */
	endResize(id: string, edge: Edge, minute: number | null, least: number): boolean;
	/** Opens the new task's field at `at`, or at the port's place for new tasks; null closes it. */
	openEntry(at?: Destination | null): void;
	/** The field one level deeper (1) or shallower (-1), as Tab and Shift+Tab do. */
	indentEntry(by: -1 | 1): void;
	/**
	 * The typed text written as a task where the field stands. With `next`, a new empty field opens right under it (batch
	 * typing); empty text ends typing instead (a subtask's field steps one level out first).
	 */
	commitEntry(text: string, next: boolean): Promise<void>;
	/** Starts following the port and the clock; returns the stop. Called by the screen as it mounts. */
	start(): () => void;
}

export type Screen = ScreenState & ScreenActions;
export type ScreenStore = StoreApi<Screen>;

const MINUTE_MS = 60_000;
/** How long a carried card stays at a room's edge it headed into before the room scrolls under it (F162: a quarter second). */
const SCROLL_DWELL_MS = 250;
/** What the ribbon starts with: where it stood and the divider's share, as the host kept them on the device (F26, F53). */
export interface Kept {
	readonly zoom?: Zoom;
	readonly stop?: Stop;
	readonly share?: number;
}

/** The task rows of a screen's lists, by id. */
const listed = (data: ScreenData): Set<string> => new Set(Object.values(data.lists).flatMap((list) => list.rows.flatMap((row) => (row.kind === "task" ? [row.id] : []))));
const blocked = (data: ScreenData): Set<string> => new Set(data.day.blocks.map((block) => block.id));
const without = (a: ReadonlySet<string>, b: ReadonlySet<string>): string[] => [...a].filter((id) => !b.has(id));
const EMPTY: ReadonlySet<string> = new Set();

/** Gestures during which data that arrives waits (spec, principle 5): what the finger holds stays still under it. */
const HOLDING: readonly (Gesture | null)[] = ["drag", "resize"];

/** One store per mounted screen, over its port (spec, «Screen state»); what the host kept on the device (`kept`). */
export function createScreenStore(port: ScreenPort, kept: Kept = {}): ScreenStore {
	/** Writes of the screen's own not yet read back: their reads come together once the last is in. */
	let writing = 0;
	/** The screen as it stood when the carried task was lifted: its place's home, a drop's in-flight write drawn in it. */
	let home: ScreenData | null = null;
	/** The edge a carried card heads into, and the wait before its room may scroll. */
	let scrollEdge: string | null = null;
	let scrollWait = 0;
	const first = port.read(0);
	return createStore<Screen>()((set, get) => {
		/** The port's data again; held while a drag or a drop's write keeps the screen still (spec, principle 5). */
		const refresh = () => {
			const s = get();
			if (HOLDING.includes(s.gesture) || writing > 0) {
				if (!s.pending) set({ pending: true });
				return;
			}
			const next = share(s.read, port.read(s.dayOffset, s.context));
			/** Nothing changed: what came in and what left last time stays the last change's. */
			if (next === s.read) {
				if (s.pending || s.shown !== s.read) set({ shown: s.read, pending: false });
				return;
			}
			const [wasListed, isListed, wasBlocked, isBlocked] = [listed(s.read), listed(next), blocked(s.read), blocked(next)];
			const fresh = new Set([...without(isListed, wasListed), ...without(isBlocked, wasBlocked)]);
			const gone = new Set([...without(wasListed, isListed), ...without(wasBlocked, isBlocked)]);
			set({ read: next, shown: share(s.shown, next), pending: false, fresh, gone });
		};

		const write = (done: Promise<unknown>) => {
			writing++;
			void done.finally(() => {
				writing--;
				refresh();
			});
		};

		/** The day `day` turned to in one slide from the side `way` says (1: it comes in from the right). */
		const slideTo = (day: number, way: -1 | 1) => {
			get().peek(day, way);
			get().arrive();
		};

		/** A turn now, or once the slide under way has landed. */
		const turn = (wanted: DayTurn) => {
			const s = get();
			if (s.companion !== null) return set({ queue: [...s.queue, wanted] });
			if (typeof wanted === "object") {
				const to = stepFrom(s.stop, s.shown.day.isToday, wanted.step);
				if (to?.kind === "day") slideTo(s.dayOffset + wanted.step, wanted.step);
				else if (to) set({ stop: to.stop });
				return;
			}
			if (wanted !== "today") return slideTo(s.dayOffset + wanted, wanted);
			if (s.dayOffset !== 0) slideTo(0, s.dayOffset > 0 ? -1 : 1);
		};

		return {
			shown: first,
			read: first,
			dayOffset: 0,
			companion: null,
			days: {},
			arrival: { seq: 0, way: 1 },
			queue: [],
			titleDay: null,
			stop: kept.stop ?? "calendar",
			share: kept.share ?? DEFAULT_SHARE,
			context: { project: null },
			contextSeq: 0,
			gone: EMPTY,
			gesture: null,
			lifted: null,
			liftedDepth: null,
			pending: false,
			now: port.now(),
			layer: null,
			entry: null,
			entrySeq: 0,
			plusAt: null,
			plusMinute: null,
			zoom: kept.zoom ?? DESIGN.hourPx,
			scrollArmed: false,
			scrollToward(edge) {
				if (edge === scrollEdge) return;
				scrollEdge = edge;
				window.clearTimeout(scrollWait);
				if (get().scrollArmed) set({ scrollArmed: false });
				if (edge !== null) scrollWait = window.setTimeout(() => set({ scrollArmed: true }), SCROLL_DWELL_MS);
			},
			selected: null,
			resizing: null,
			setPlusMinute(plusMinute) {
				if (get().plusMinute !== plusMinute) set({ plusMinute });
			},
			setZoom(next) {
				if (get().zoom !== next) set({ zoom: next });
			},
			clockOf(minute) {
				return port.clockAt(minute);
			},
			select(id) {
				if (get().selected !== id) set({ selected: id });
			},
			startResize(id, edge) {
				home = get().shown;
				set({ resizing: { id, edge }, layer: null });
			},
			resizeTo(id, edge, minute) {
				set({ shown: share(get().shown, port.stretched(id, get().dayOffset, edge, minute, get().context)) });
			},
			endResize(id, edge, minute, least) {
				const to = minute === null ? null : port.resized(id, get().dayOffset, edge, minute, least);
				if (to) {
					set({ shown: share(get().shown, port.preview(id, to, get().context)) });
					write(port.move(id, to));
				} else get().carryHome();
				home = null;
				set({ resizing: null });
				get().release("resize");
				return to !== null;
			},
			setPlusAt(at) {
				const was = get().plusAt;
				if (was === at || (was && at && was.into === at.into && was.index === at.index)) return;
				set({ plusAt: at });
			},
			fresh: EMPTY,
			reveal: null,

			step(shift) {
				turn({ step: shift });
			},
			setStop(stop) {
				if (get().stop !== stop) set({ stop });
			},
			turnDay(shift) {
				turn(shift);
			},
			toToday() {
				turn("today");
			},
			peek(day, side) {
				const s = get();
				if (s.companion?.day === day && s.companion.side === side) return;
				const data = s.days[day] ?? (() => {
					const read = port.read(day, s.context);
					return { shown: read, read };
				})();
				set({ companion: { day, side }, days: { [day]: data } });
			},
			arrive() {
				const s = get();
				const to = s.companion;
				if (!to) return;
				const copy = s.days[to.day] ?? { shown: port.read(to.day, s.context), read: port.read(to.day, s.context) };
				set({
					dayOffset: to.day,
					shown: copy.shown,
					read: copy.read,
					companion: { day: s.dayOffset, side: -to.side as -1 | 1 },
					days: { [s.dayOffset]: { shown: s.shown, read: s.read } },
					arrival: { seq: s.arrival.seq + 1, way: to.side },
					titleDay: null,
					fresh: EMPTY,
					gone: EMPTY,
				});
			},
			settleDay() {
				const s = get();
				if (s.companion === null && s.queue.length === 0) return;
				set({ companion: null, days: {}, titleDay: null });
				const [next, ...rest] = s.queue;
				if (next === undefined) return;
				set({ queue: rest });
				turn(next);
			},
			dropTurns() {
				if (get().queue.length > 0) set({ queue: [] });
			},
			nameDay(day) {
				if (get().titleDay !== day) set({ titleDay: day });
			},
			setShare(next) {
				if (get().share !== next) set({ share: next });
			},
			setContext(context) {
				const s = get();
				if (s.context.project === context.project) return;
				const read = port.read(s.dayOffset, context);
				set({ context, contextSeq: s.contextSeq + 1, read, shown: read, fresh: EMPTY, gone: EMPTY, companion: null, days: {}, queue: [] });
			},
			undo() {
				if (get().read.canUndo) write(port.undo());
			},
			claim(gesture) {
				const held = get().gesture;
				/** A drag takes the pointer from the ribbon (its long press proved the ribbon still), never from a pinch or a resize. */
				if (held !== null && held !== gesture && (gesture !== "drag" || held === "zoom" || held === "resize")) return false;
				if (held !== gesture) set({ gesture });
				return true;
			},
			release(gesture) {
				if (get().gesture !== gesture) return;
				if (gesture === "drag") get().scrollToward(null);
				set({ gesture: null });
				if (get().pending) refresh();
			},
			lift(id) {
				home = get().shown;
				set({ lifted: id, liftedDepth: null, layer: null, selected: null });
			},
			setLiftedDepth(liftedDepth) {
				if (get().liftedDepth !== liftedDepth) set({ liftedDepth });
			},
			takes(id, to) {
				return port.takes(id, to);
			},
			carryHome() {
				const back = home ?? get().read;
				if (get().shown !== back) set({ shown: back });
			},
			carryInto(id, to) {
				set({ shown: share(get().shown, port.preview(id, to, get().context)) });
			},
			drop(id, to) {
				if (to) {
					set({ shown: share(get().shown, port.preview(id, to, get().context)) });
					write(port.move(id, to));
				} else get().carryHome();
				home = null;
				set({ lifted: null, liftedDepth: null });
				get().release("drag");
			},
			openMenu(id) {
				set({ layer: { kind: "menu", id, items: port.menu(id) }, selected: null });
			},
			closeLayer() {
				if (get().layer) set({ layer: null });
			},
			act(id, item) {
				set({ layer: null });
				write(port.act(id, item));
			},
			openEntry(at) {
				set({ entry: at === null ? null : (at ?? port.newTaskPlace(get().dayOffset)), entrySeq: get().entrySeq + 1, layer: null });
			},
			indentEntry(by) {
				const entry = get().entry;
				if (entry) set({ entry: { ...entry, depth: Math.max(0, (entry.depth ?? 0) + by) } });
			},
			async commitEntry(text, next) {
				const entry = get().entry;
				if (!entry) return;
				if (text.trim() === "") {
					const depth = entry.depth ?? 0;
					set({ entry: next && depth > 0 ? { ...entry, depth: depth - 1 } : null });
					return;
				}
				/** A field on the calendar takes one task: its minute is that task's. */
				const again = next && entry.at === undefined;
				set({ entry: again ? entry : null, entrySeq: get().entrySeq + 1 });
				const added = port.add(text, entry);
				write(added);
				await added;
			},
			start() {
				const off = port.subscribe(refresh);
				let timer = 0;
				/** Each minute the clock moves and the screen reads again: what rides the now line moves with it, what is over fades. */
				const tick = () => {
					set({ now: port.now() });
					refresh();
					timer = window.setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS));
				};
				tick();
				return () => {
					off();
					window.clearTimeout(timer);
				};
			},
		};
	});
}
