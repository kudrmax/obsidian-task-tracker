import type { Destination, Edge, ListId, PicksPort, ScreenReads, DragPort } from "../port";
import { share } from "./share";
import { type Gesture, type Home, type Kit } from "./kit";
import { picksOf, setPicks } from "./picks";

/** How long a carried card stays at a room's edge it headed into before the room scrolls under it (F162: a quarter second). */
const SCROLL_DWELL_MS = 250;

/** What the finger holds (spec, «Drag and drop», «Which gesture holds the pointer», principle 5): the one gesture slot, the carried card and its stack, the carried plus's place, a block stretched by a dot, the calendar's selection, the auto-scroll's wait. */
export interface DragState {
	readonly gesture: Gesture | null;
	/** The task carried now. */
	readonly lifted: string | null;
	/** The other picked tasks carried with it as a stack (F149): they wait in their places and go where it lands, in one write. */
	readonly along: readonly string[];
	/** The level the carried task would take where it stands now (its swipes there, `SwipeLevel`); null: its own. */
	readonly liftedDepth: number | null;
	/** Where the carried plus would open the field: a list and the index among its rows, where they part for it. */
	readonly plusAt: { readonly into: ListId; readonly index: number } | null;
	/** Where the carried plus would open the field on the calendar: a minute of the shown day, where its place stands. */
	readonly plusMinute: number | null;
	/**
	 * Whether a carried card may scroll the room it is over (F162, the plugin's `AutoScroll`): only once it has headed into
	 * the room's edge and stayed there a quarter second; heading away, it stops.
	 */
	readonly scrollArmed: boolean;
	/** The calendar's selected task: its two dots show, to resize it (F102); a tap elsewhere lets it go. */
	readonly selected: string | null;
	/** The task being resized by a dot, and which: its moving edge's time shows on a pill. */
	readonly resizing: { readonly id: string; readonly edge: "start" | "end" } | null;
}

export interface DragActions {
	/** Takes the pointer for `gesture` unless another holds it; whether it got it. A drag takes it from the ribbon (its long press already proved the ribbon still, dnd-kit's activation constraint), never from a pinch or a resize. */
	claim(gesture: Gesture): boolean;
	release(gesture: Gesture): void;
	lift(id: string): void;
	/** The carried task's level where it would land, as its swipes there set it. */
	setLiftedDepth(depth: number | null): void;
	/** The carried task drawn in another list while carried: the port's preview of it there (dnd-kit's «multiple containers»). */
	carryInto(id: string, to: Destination): void;
	/** The carried task's place as it stands now (the port readies its preview). */
	aim(id: string, to: Destination): void;
	/** Whether `to` takes the carried task (the port's answer): a place that refuses opens no place. */
	takes(id: string, to: Destination): boolean;
	/** The carried task's place back where it was taken: the screen as read, as over a place that refuses it. */
	carryHome(): void;
	/** The carried task let go at `to` (null: cancelled, or let go where nothing takes it). */
	drop(id: string, to: Destination | null): void;
	/**
	 * The lifted section `id` of `list` let go before the header `to.before` (null: the list's end; `to` null: cancelled or
	 * let go where it was): drawn there at once by the port's preview and written (F63).
	 */
	dropSection(list: ListId, id: string, to: { readonly before: string | null } | null): void;
	setPlusAt(at: { readonly into: ListId; readonly index: number } | null): void;
	setPlusMinute(minute: number | null): void;
	/** The edge the carried card heads into (`room:edge`; null: none): a new one waits a quarter second before it may scroll. */
	scrollToward(edge: string | null): void;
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
}

/** The store's drag part, over its port and the store's one way to change and to write (`Kit`). */
export function dragSlice(kit: Kit<DragPort & PicksPort & ScreenReads>, home: Home): DragState & DragActions {
	const { port, get, set, write, settle, shutting } = kit;
	/** The edge a carried card heads into, and the wait before its room may scroll. */
	let scrollEdge: string | null = null;
	let scrollWait = () => undefined as void;
	/** A carried or stretched task let go: drawn at `to` and written there, or back where it was taken (null). */
	const letGo = (id: string, to: Destination | null) => {
		if (to) {
			set({ shown: share(get().shown, port.preview(id, to)) });
			write(port.move(id, to));
		} else get().carryHome();
		home.data = null;
	};
	return {
		gesture: null,
		lifted: null,
		along: [],
		liftedDepth: null,
		plusAt: null,
		plusMinute: null,
		scrollArmed: false,
		selected: null,
		resizing: null,
		claim(gesture) {
			const held = get().gesture;
			/** A drag takes the pointer from the ribbon (its long press proved the ribbon still), never from a pinch, a resize or the divider. */
			if (held !== null && held !== gesture && (gesture !== "drag" || held !== "ribbon")) return false;
			if (held !== gesture) set({ gesture });
			return true;
		},
		release(gesture) {
			if (get().gesture !== gesture) return;
			if (gesture === "drag") get().scrollToward(null);
			set({ gesture: null });
			settle();
		},
		lift(id) {
			home.data = get().shown;
			const along = get().carriedWith(id);
			/** A card not picked carried alone lets the ⌘-picks go; Select tasks keeps its picks (F145, the port's `liftedPicks`). */
			setPicks(get, set, port.liftedPicks(picksOf(get()), id));
			set({ lifted: id, along, liftedDepth: null, ...shutting("menu"), selected: null });
		},
		setLiftedDepth(liftedDepth) {
			if (get().liftedDepth !== liftedDepth) set({ liftedDepth });
		},
		carryInto(id, to) {
			set({ shown: share(get().shown, port.preview(id, to)) });
		},
		aim(id, to) {
			const along = get().along;
			port.ready(id, to);
			if (along.length > 0) port.ready(id, { ...to, along });
		},
		takes(id, to) {
			const along = get().along;
			return port.takes(id, along.length > 0 ? { ...to, along } : to);
		},
		carryHome() {
			const back = home.data ?? get().read;
			if (get().shown !== back) set({ shown: back });
		},
		drop(id, to) {
			const along = get().along;
			letGo(id, to && along.length > 0 ? { ...to, along } : to);
			set({ lifted: null, along: [], liftedDepth: null });
			/** A carry that landed ends Select tasks, however many it carried (the core's `endsSelection`). */
			if (port.endsPicking(to !== null)) get().clearPicks();
			get().release("drag");
		},
		dropSection(list, id, to) {
			const { dayOffset, shown } = get();
			/** The screen's header rows by their own ids, the port's sections by who they are. */
			const sectionOf = (row: string): string | null => {
				const found = shown.lists[list].rows.find((r) => r.id === row);
				return found?.kind === "section" ? found.section : null;
			};
			const section = sectionOf(id);
			const before = to && to.before !== null ? sectionOf(to.before) : null;
			if (to && section !== null && port.sectionMoves(list, dayOffset, section, before)) {
				set({ shown: share(shown, port.previewSection(list, dayOffset, section, before)) });
				write(port.moveSection(list, dayOffset, section, before));
			} else get().carryHome();
			home.data = null;
			set({ lifted: null, liftedDepth: null });
			get().release("drag");
		},
		setPlusAt(at) {
			const was = get().plusAt;
			if (was === at || (was && at && was.into === at.into && was.index === at.index)) return;
			set({ plusAt: at });
		},
		setPlusMinute(plusMinute) {
			if (get().plusMinute !== plusMinute) set({ plusMinute });
		},
		scrollToward(edge) {
			if (edge === scrollEdge) return;
			scrollEdge = edge;
			scrollWait();
			if (get().scrollArmed) set({ scrollArmed: false });
			if (edge !== null) scrollWait = port.wait(SCROLL_DWELL_MS, () => set({ scrollArmed: true }));
		},
		select(id) {
			if (get().selected !== id) set({ selected: id });
		},
		startResize(id, edge) {
			home.data = get().shown;
			set({ resizing: { id, edge }, ...shutting("menu") });
		},
		resizeTo(id, edge, minute) {
			set({ shown: share(get().shown, port.stretched(id, get().dayOffset, edge, minute)) });
		},
		endResize(id, edge, minute, least) {
			const to = minute === null ? null : port.resized(id, get().dayOffset, edge, minute, least);
			letGo(id, to);
			set({ resizing: null });
			get().release("resize");
			return to !== null;
		},
	};
}
