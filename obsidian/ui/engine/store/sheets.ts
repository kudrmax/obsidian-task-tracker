import type { FindPort, FoundGroup, MoreRow, ScreenReads, ScreenRules, ViewMode } from "../port";
import { layerOf, shutLayer } from "./layers";
import type { Kit } from "./kit";

/** The search with nothing typed: nothing shows (F253). */
const NOTHING_FOUND = { query: "", groups: [] } as const;

/** A layer of the screen besides a task's menu, opened by `openSheet`: «⋯»'s menu over the capsule (F261), the search (F251). */
type Sheet = "more" | "search";

/** The screen's own layers besides a task's menu: the view button's menu, the sources window, «⋯» with the assistant's rows, and the search with the task it led to. */
export interface SheetsState {
	/** What the search found for what is typed in it, and what is typed (F252, F253). */
	readonly found: { readonly query: string; readonly groups: readonly FoundGroup[] };
	/** The task the search led to: its card wears the ring until the screen is touched (F256). */
	readonly ringed: string | null;
	/** «⋯»'s rows the assistant offers (the port's), and whether its run waits: the dots spin (F261–F263). */
	readonly moreRows: readonly MoreRow[];
	readonly busy: boolean;
}

export interface SheetsActions {
	/** The view button tapped: its menu opens (F11). */
	openViewMenu(): void;
	closeViewMenu(): void;
	/** A mode picked: the menu closes, the mode is kept and the screen redraws in it, in place (F10, F23). */
	pickViewMode(mode: ViewMode): void;
	/** The Subprojects row tapped: the menu closes and the check turns over (F13). */
	toggleSubprojects(): void;
	/** The wheel held while the calendar shows (F32): the sources window opens over it; elsewhere nothing. */
	openSources(): void;
	closeSources(): void;
	/** Refresh now (F276): the window closes and the sources are asked again. */
	refreshSources(): void;
	/** «⋯» tapped: its menu over the capsule (F261), or the search; null closes either. */
	openSheet(sheet: Sheet | null): void;
	/** The search's field typed (F252): what it finds comes in as the port answers, an older answer never over a newer. */
	searchFor(query: string): void;
	/**
	 * A found task picked (F255): the search closes and the screen goes where the port shows the task, its card ringed and
	 * brought into sight; a project chosen that hides it is let go, a found task of Done brings Done into sight.
	 */
	goToFound(id: string): void;
	/** The screen touched: the found task's ring goes (F256). */
	touched(): void;
	/**
	 * An assistant's row of «⋯» tapped: «⋯» closes and the run starts, or stops while it runs (F262, F263); a row that asks
	 * for words first opens the search's field for them instead (`MoreRow.asks`).
	 */
	pressMore(id: string): void;
	/** Enter in the field a row of «⋯» asked for: the row runs with `text` and the field closes, when the port takes the text; else nothing. */
	answerMore(text: string): void;
}

/** The store's sheets part, over its port and the store's one way to change and to write (`Kit`). */
export function sheetsSlice(kit: Kit<FindPort & ScreenReads & Pick<ScreenRules, "placeShowing">>): SheetsState & SheetsActions {
	const { port, get, set, write, opening, shutting } = kit;
	/** Counts the searches asked: an answer to an older one comes too late to show. */
	let searches = 0;
	return {
		found: NOTHING_FOUND,
		ringed: null,
		moreRows: port.moreRows(),
		busy: port.busy(),
		openViewMenu() {
			set({ ...opening({ kind: "view" }), selected: null });
		},
		closeViewMenu() {
			set(shutting("view"));
		},
		pickViewMode(mode) {
			set(shutting("view"));
			if (mode !== get().view.chosen) write(port.setViewMode(mode));
		},
		toggleSubprojects() {
			set(shutting("view"));
			write(port.toggleSubprojects());
		},
		openSources() {
			if (get().stop === "calendar") set({ ...opening({ kind: "sources" }), selected: null });
		},
		closeSources() {
			set(shutting("sources"));
		},
		refreshSources() {
			set(shutting("sources"));
			write(port.refreshSources());
		},
		openSheet(sheet) {
			const layers = get().layers;
			if (sheet === null) return set({ layers: shutLayer(shutLayer(layers, "more"), "search") });
			if (layerOf(layers, sheet)) return;
			set({ ...opening({ kind: sheet }), ...(sheet === "search" ? { found: NOTHING_FOUND } : {}) });
		},
		searchFor(query) {
			const asked = ++searches;
			if (query === "") return set({ found: NOTHING_FOUND });
			void port.search(query).then((groups) => {
				if (asked === searches && layerOf(get().layers, "search")) set({ found: { query, groups } });
			});
		},
		goToFound(id) {
			searches++;
			set({ ...shutting("search"), found: NOTHING_FOUND });
			write(
				port.reveal(id).then((at) => {
					if (!at) return;
					if (at.full) return get().openFull(id);
					get().setContext(at.context);
					get().showDay(at.day ?? 0);
					get().setStop(at.day === null ? get().strip.stopShowing(get().stop, at.list, get().view.layout, (list, spot) => port.placeShowing(list, spot)) : "calendar");
					set({ ringed: id, reveal: { id, seq: (get().reveal?.seq ?? 0) + 1 } });
				}),
			);
		},
		touched() {
			if (get().ringed !== null) set({ ringed: null });
		},
		pressMore(id) {
			const row = get().moreRows.find((offered) => offered.id === id);
			if (row && row.asks !== null && !row.running) return set({ ...opening({ kind: "search", asks: { id, placeholder: row.asks } }), found: NOTHING_FOUND });
			set(shutting("more"));
			port.pressMore(id);
		},
		answerMore(text) {
			const asks = layerOf(get().layers, "search")?.asks;
			if (!asks || !port.acceptsInput(asks.id, text)) return;
			set(shutting("search"));
			port.pressMore(asks.id, text);
		},
	};
}
