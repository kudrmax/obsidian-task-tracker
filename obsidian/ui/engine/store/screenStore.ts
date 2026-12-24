import { DESIGN } from "../../shared/design";
import { createStore, type StoreApi } from "zustand/vanilla";
import { EVERY_TASK } from "../port";
import { type Stop, Strip } from "../layout/columns";
import type { EntryField, Now, ScreenContext, ScreenData, ScreenPort, UndoOutcome, ViewChoice } from "../port";
import { share } from "./share";
import { type ProjectsActions, projectsSlice, type ProjectsState } from "./projects";
import { type Asking, type BarPanelKind, type Layer, layerOf, type Menu, openLayer, restateLayer, shutLayer } from "./layers";
import { HOLDING, Home, type Kit, NONE, type Zoom } from "./kit";
import { type RibbonActions, ribbonSlice, type RibbonState } from "./ribbon";
import { type DragActions, dragSlice, type DragState } from "./drag";
import { type EntryActions, entryFollows, entrySlice, type EntryState } from "./entry";
import { type MenuActions, MenuRepeat, menuOver, menuSlice, type MenuState } from "./menu";
import { type FullActions, fullOver, fullSlice, type FullState } from "./full";
import { type PicksActions, picksSlice, type PicksState } from "./picks";
import { type SheetsActions, sheetsSlice, type SheetsState } from "./sheets";

export type { Asking, BarPanelKind, Layer, Menu, Stop, Zoom };

/**
 * The screen's data as read and drawn, its context and its layer stack: what every part of the store stands on (spec,
 * «Screen state»). The parts by owner are their own files (issue #52): the ribbon's day and columns (`ribbon.ts`), what the
 * finger holds (`drag.ts`), the field (`entry.ts`), the menu (`menu.ts`), the full screen (`full.ts`), the picks
 * (`picks.ts`), the screen's own layers and the search (`sheets.ts`), the projects (`projects.ts`).
 */
interface ScreenState {
	/** What the screen draws: the last read, or a drop's preview until its write is read back. */
	readonly shown: ScreenData;
	/** The last read: the order the rows glide by (Motion's `layoutDependency`, stage 0 «Integration findings» 3). */
	readonly read: ScreenData;
	/** Data came while a drag or its write held the screen still: read once they end. */
	readonly pending: boolean;
	/** The present minute from today's start, ticking each minute (spec, «Time»). */
	readonly now: Now;
	/**
	 * The screen's one layer stack, bottom to top (spec, «Layers and focus»; issue #50): the full screen, a task's menu,
	 * the view button's menu, the sources window, «⋯»'s menu, the search, the project menu, the field's panel.
	 */
	readonly layers: readonly Layer[];
	/** The view the screen draws (the port's, F10–F14). */
	readonly view: ViewChoice;
	/** Counts the reads that changed what the screen shows: the screen says when it has drawn one (`drawn`). */
	readonly readSeq: number;
	/**
	 * Tasks new in the last read, until the screen has drawn it (`drawn`): their rows come in as they mount then; a row
	 * mounted later (scrolled into sight, carried onto the calendar) does not.
	 */
	readonly fresh: ReadonlySet<string>;
	/** Tasks gone from the screen in the last read (done, deleted, sent where it doesn't show them): their rows fade out (Decision 132). */
	readonly gone: ReadonlySet<string>;
	/** What the screen is drawn in besides the day: the chosen project (Decision 132). */
	readonly context: ScreenContext;
	/**
	 * Counts the contexts: each region of rows is keyed by it, so a new context mounts in place, without motion (spec,
	 * principle 3); a task's row of another context is another row (`MovingRow`'s layout id).
	 */
	readonly contextSeq: number;
	/** Whether Undo has a step to take back and Redo one to do again (the port's answers, read with the data): Undo is dim without one (F267). */
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	/** A notice to show once per `seq` (the port's words): «Can’t undo: the tasks file changed», «Repeat removed». */
	readonly notice: { readonly text: string; readonly seq: number } | null;
	/** A task to bring into sight in its list, once per `seq`. */
	readonly reveal: { readonly id: string; readonly seq: number } | null;
}

interface ScreenActions {
	/** Another context (a project chosen, or none): the shown day and the days drawn beside it read again in it, drawn in place. */
	setContext(context: ScreenContext): void;
	/** Creates the missing tasks file (F6); the screen reads it once written. */
	createFile(): void;
	/** Undo, the button or ⌘Z (F267): the port takes its last step back, and the cards move as any change moves them. */
	undo(): void;
	/** ⌘⇧Z (F268): the step last taken back, done again. */
	redo(): void;
	/** The screen has drawn the read `seq`: what came in it no longer comes in. */
	drawn(seq: number): void;
	/** Starts following the port and the clock; returns the stop. Called by the screen as it mounts. */
	start(): () => void;
}

export type Screen = ScreenState & ScreenActions & RibbonState & RibbonActions & DragState & DragActions & EntryState & EntryActions & MenuState & MenuActions & FullState & FullActions & PicksState & PicksActions & SheetsState & SheetsActions & ProjectsState & ProjectsActions;
export type ScreenStore = StoreApi<Screen>;

/** The calendar's block or the card of Done a rename's field is drawn on is gone from `data`; a list keeps drawing its field without the card. */
const placeGone = (entry: EntryField, data: ScreenData): boolean => entry.renaming !== null && !entry.full && !entry.stack && (entry.at.at !== undefined || entry.drawnIn !== undefined) && !(entry.renaming in data.cards);

/** One store per mounted screen, over its port (spec, «Screen state»); `zoom`, the calendar's zoom the host kept. */
export function createScreenStore(port: ScreenPort, zoom: Zoom = DESIGN.hourPx, listShare = port.openingShare, opening: ScreenContext = EVERY_TASK, wide = false, treeWidth: number | null = null): ScreenStore {
	/** Writes of the screen's own not yet read back: their reads come together once the last is in. */
	let writing = 0;
	/** A context chosen while a drag or a resize held the screen still: set as it ends. */
	let waitingContext: ScreenContext | null = null;
	/** The main screen opens in the device's filter; a screen fixed to its project in its own. */
	const context = port.projects(wide)?.context ?? opening;
	port.setContext(context);
	/** The wheel's place kept on the device, asked before the first read; a layout that doesn't swipe stands at the calendar. */
	const keptSpot = port.openingSpot();
	const first = port.read(0);
	const spot = port.view().layout.swipe === "pages" ? keptSpot : "calendar";
	const home = new Home();
	const store = createStore<Screen>()((setRaw, get) => {
		/** The store's one way to change: the field and the menu's Repeat page follow every change (`entryFollows`, `MenuRepeat`). */
		const set = (patch: Partial<Screen>): void => {
			const was = get();
			setRaw({ ...patch, ...entryFollows(port, was, patch) });
			repeat.left(layerOf(was.layers, "menu"), layerOf(get().layers, "menu"));
		};
		/**
		 * The view as the port now gives it: another context of the core's (another mode, Subprojects turned) is drawn in place
		 * (principle 3, F23); a layout that doesn't swipe stands at the day and its calendar, where the days turn.
		 */
		const viewed = (s: Screen): Partial<Screen> => {
			const projects = port.projects(wide);
			const funnel = port.funnel();
			const kept = { ...(share(s.projects, projects) === s.projects ? {} : { projects }), ...funnelled(s, funnel) };
			const view = port.view();
			if (share(s.view, view) === s.view) return kept;
			if (view.context === s.view.context) return { view, ...kept };
			return { view, ...kept, contextSeq: s.contextSeq + 1, ...(view.layout.swipe === "pages" ? entryInLists(s, view) : { stop: "calendar" as const }) };
		};
		/**
		 * The field of a new task open in a project's part as the screen turns to its lists (a done project comes back with the
		 * task just written, #179): it goes on, with what is typed, where the port says (`typedOnAt`), and the
		 * ribbon shows it there; left in the part no longer drawn, it would hide the plus and hold Undo.
		 */
		const entryInLists = (s: Screen, view: Screen["view"]): Partial<Screen> => {
			const at = s.entry && !s.entry.stack && !s.entry.renaming ? port.typedOnAt(s.entry.at) : null;
			if (!at) return {};
			return { entry: port.entryAt({ at, renaming: null, stack: false }), entrySeq: s.entrySeq + 1, stop: s.strip.stopShowing(s.stop, at.list, view.layout, (list, spot) => port.placeShowing(list, spot)) };
		};
		/**
		 * The funnel as the settings now stand (Split Soon turned): the strip and the wheel drawn anew, the ribbon at the
		 * place that stands for the one it stood at (`Strip.stopFor`).
		 */
		const funnelled = (s: Screen, funnel: Screen["funnel"]): Partial<Screen> => {
			if (share(s.funnel, funnel) === s.funnel) return {};
			const strip = new Strip(funnel);
			return { funnel, strip, stop: strip.stopFor(s.stop, port.placeShowing) };
		};
		/** The port's data again; held while a drag or a drop's write keeps the screen still (spec, principle 5). */
		const refresh = () => {
			const s = get();
			const projects = port.projects(wide);
			if (HOLDING.includes(s.gesture) || writing > 0) {
				/**
				 * The panel and the tree follow a carry at once: a card held at the edge brings the panel out, held over a row it
				 * opens it (F222, F223), the screen drawn in that project under the card (the one context set while the finger holds, Decision 164).
				 */
				const opened = s.gesture === "drag" && projects && projects.context.node !== s.context.node;
				if (opened) return drawIn(projects.context, true);
				if (!s.pending || share(s.projects, projects) !== s.projects) set({ pending: true, projects });
				return;
			}
			/** The device's filter chose another node: the screen is drawn in it, in place. */
			if (projects && projects.context.node !== s.context.node) return get().setContext(projects.context);
			/** Done left behind (the ribbon went on to Inbox): it is drawn no more, in place, from the next read on (F257). */
			const context = s.context.done && s.stop !== "done" ? { ...s.context, done: false } : s.context;
			if (context !== s.context) port.setContext(context);
			const next = share(s.read, s.firstStep === null ? port.read(s.dayOffset) : port.firstStepView(s.firstStep, s.dayOffset, s.firstStepUnder));
			const known = s.read.cards;
			/** A read that changed nothing (a write's read-back after its own change came) keeps what came and went in the last one. */
			const same = next === s.read;
			const came = Object.keys(next.cards).filter((id) => !(id in known));
			const went = Object.keys(known).filter((id) => !(id in next.cards));
			const full = fullOver(port, s, s.layers);
			const menu = { ...full, ...menuOver(port, s, next, full.layers) };
			if (s.entry && ("entry" in menu || placeGone(s.entry, next))) {
				/** The task the field stands on left the screen (another device): what was typed is written before the field goes with it. */
				get().commitEntry(s.entryText, false);
				if (writing > 0) return;
				if (get().entry !== s.entry) return refresh();
			}
			const undo = { canUndo: port.canUndo(), canRedo: port.canRedo(), moreRows: port.moreRows(), busy: port.busy(), ...viewed(s), ...(context === s.context ? {} : { context }) };
			if (same) return set({ shown: share(s.shown, next), pending: false, ...menu, ...undo });
			const picked = s.picked.filter((id) => id in next.cards);
			set({
				read: next,
				shown: share(s.shown, next),
				pending: false,
				readSeq: s.readSeq + 1,
				...(picked.length === s.picked.length ? {} : { picked }),
				fresh: came.length === 0 ? NONE : new Set(came),
				gone: went.length === 0 ? NONE : new Set(went),
				...menu,
				...undo,
			});
		};

		/** The screen drawn in `context`, in place; `held`: under a carried card, which stays carried (its place home, its drop not yet known). */
		const drawIn = (context: ScreenContext, held: boolean) => {
			const s = get();
			port.setContext(context);
			const next = port.read(s.dayOffset);
			const left = Object.fromEntries(Object.keys(s.left).map((day) => [day, ((data) => ({ shown: data, read: data }))(port.read(Number(day)))]));
			if (held) home.data = next;
			set({ context, contextSeq: s.contextSeq + 1, read: next, shown: next, left, pending: false, readSeq: s.readSeq + 1, fresh: NONE, gone: NONE, selected: null, ...menuOver(port, s, next), ...viewed(s), canUndo: port.canUndo(), canRedo: port.canRedo() });
		};

		const write = (done: Promise<unknown>) => {
			writing++;
			void done.finally(() => {
				writing--;
				if (writing === 0 && waitingContext) get().setContext(waitingContext);
				else refresh();
			});
		};
		const settle = () => {
			if (waitingContext) get().setContext(waitingContext);
			else if (get().pending) refresh();
		};
		const repeat = new MenuRepeat(port, get, write);

		const tell = (text: string) => set({ notice: { text, seq: (get().notice?.seq ?? 0) + 1 } });
		/** Undo or Redo through the port, one more write; a step the file changed under is refused with the port's notice. */
		const retrace = (step: "undo" | "redo") => {
			if (!(step === "undo" ? port.canUndo() : port.canRedo())) return;
			write(
				(step === "undo" ? port.undo() : port.redo()).then((outcome: UndoOutcome) => {
					const text = port.undoNotice(step, outcome);
					if (text) tell(text);
				}),
			);
		};
		const kit: Kit = {
			port,
			get,
			set,
			write,
			refresh,
			settle,
			opening: (layer) => ({ layers: openLayer(get().layers, layer) }),
			shutting: (kind) => ({ layers: shutLayer(get().layers, kind) }),
			restating: (layer) => ({ layers: restateLayer(get().layers, layer) }),
			menuNow: () => layerOf(get().layers, "menu"),
			fullNow: () => layerOf(get().layers, "full"),
		};

		return {
			...projectsSlice(kit, wide, treeWidth),
			...ribbonSlice(kit, zoom, listShare, spot),
			...dragSlice(kit, home),
			...entrySlice(kit),
			...menuSlice(kit, repeat),
			...fullSlice(kit),
			...picksSlice(kit),
			...sheetsSlice(kit),
			shown: first,
			read: first,
			view: port.view(),
			layers: [],
			pending: false,
			now: port.now(),
			readSeq: 0,
			fresh: NONE,
			gone: NONE,
			canUndo: port.canUndo(),
			canRedo: port.canRedo(),
			notice: null,
			context,
			contextSeq: 0,
			reveal: null,
			setContext(context) {
				const s = get();
				/** What the finger holds stays still under it (principle 5): another context waits for the drag or the resize, and its write, to end. */
				if (HOLDING.includes(s.gesture) || writing > 0) return void (waitingContext = context);
				waitingContext = null;
				if (s.context.node === context.node && !!s.context.done === !!context.done) return void (s.pending && refresh());
				drawIn(context, false);
			},
			createFile() {
				void port.createFile();
			},
			undo() {
				retrace("undo");
			},
			redo() {
				retrace("redo");
			},
			drawn(seq) {
				const s = get();
				if (seq === s.readSeq && s.fresh !== NONE) set({ fresh: NONE });
			},
			start() {
				const off = port.subscribe(refresh);
				const offNotice = port.onNotice(tell);
				const offToday = port.onDayStartMoved(() => get().backToToday());
				/** Each minute the clock moves and the screen reads again: what rides the now line moves with it, what is over fades. */
				const tick = () => {
					set({ now: port.now() });
					refresh();
				};
				tick();
				const offMinute = port.onMinute(tick);
				return () => {
					/** A field still open as the screen goes (the tab closed, the note left) keeps what was typed, as a tap elsewhere does (#90). */
					if (get().entry) get().commitEntry(get().entryText, false);
					off();
					offToday();
					offNotice();
					offMinute();
					get().scrollToward(null);
					get().layerGone();
				};
			},
		};
	});
	/**
	 * Where the ribbon stands is kept on the device as it moves or comes back from a still layout, so the screen opens there
	 * next time. Neither a still layout's calendar nor Done is kept: Done is a visit from the search, no stop of the wheel.
	 */
	store.subscribe((now, was) => {
		if (now.view.layout.swipe !== "pages" || now.stop === "done") return;
		if (now.stop !== was.stop || was.view.layout.swipe !== "pages") port.keepSpot(now.stop);
	});
	return store;
}
