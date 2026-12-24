import type { Destination, EntryBar, EntryDraft, EntryField, EntryPort, FieldActionId, FullEntryAt, FullPort, ListId, MenuPort, PlaceId, RepeatChange, ScreenRules, ShownList } from "../port";
import { type BarPanelKind, layerOf, shutLayer } from "./layers";
import { type Kit, NO_DRAFT, type Screen, topOf } from "./kit";

/**
 * What the field brings to every change of the store (its one `set`): the field's bar worked out again whenever the field,
 * what the bar set, the text or the read changes (a task written above the field may let it go a level in), never
 * otherwise; the bar's panel gone with a field that moved or closed; the full screen's place for the field once the bar
 * has followed it there; and a field that goes ended in the port as it goes, whatever took it away (a commit has ended it
 * there already).
 */
export function entryFollows(port: EntryPort & FullPort, was: Screen, patch: Partial<Screen>): Partial<Screen> {
	const entry = "entry" in patch ? (patch.entry ?? null) : was.entry;
	if (was.entry !== null && entry !== was.entry) port.entryEnded(was.entry);
	const stale = entry !== was.entry || ("draft" in patch && patch.draft !== was.draft) || ("entryText" in patch && patch.entryText !== was.entryText) || (entry !== null && "read" in patch && patch.read !== was.read);
	const layers = entry !== was.entry ? shutLayer(patch.layers ?? was.layers, "panel") : (patch.layers ?? was.layers);
	const full = layerOf(layers, "full");
	const bar = stale ? { bar: entry && port.entryBar(entry, patch.draft ?? was.draft, patch.entryText ?? was.entryText) } : {};
	const at = stale || full !== layerOf(was.layers, "full") ? { fullAt: entry?.full && full ? port.fullEntry(topOf(full)) : null } : {};
	return { ...(layers === was.layers ? {} : { layers }), ...bar, ...at };
}

/** The field a task is typed in (the plugin's one quick entry): where it stands, what its bar sets, the text typed, the bar the port offers, the bar's panels. */
export interface EntryState {
	/**
	 * The field a task is typed in, open while not null (the plugin's one quick entry): a new task's or a rename's, where it
	 * stands; in a list, on the calendar, or in an open menu's stack.
	 */
	readonly entry: EntryField | null;
	/** What the bar has set for the task being typed, and the text typed so far. */
	readonly draft: EntryDraft;
	readonly entryText: string;
	/** The bar of the field open (the port's answer), worked out again only when the field, what the bar set, the text typed or the read changes; null without a field. */
	readonly bar: EntryBar | null;
	/** Counts the fields opened: each new one (after Enter) is a fresh, empty field. */
	readonly entrySeq: number;
	/** Where the full screen draws the open field (the port's answer for the field and the task shown), null for none. */
	readonly fullAt: FullEntryAt | null;
	/** A card to take the keyboard's focus, once per `seq`: the one a rename ended on by a key (Decision 58). */
	readonly focusCard: { readonly id: string; readonly seq: number } | null;
}

export interface EntryActions {
	/** Opens a new task's field at `at`; null closes the field writing nothing (Escape), with the menu it stood in. */
	openEntry(at: Destination | null): void;
	/** Opens a panel of the bar (null: closes it). */
	showEntryPanel(panel: BarPanelKind | null): void;
	/** Escape in the field: a panel open closes, and only it; else the field ends as a tap elsewhere ends it, what was typed written (F181, #90). */
	escapeEntry(): void;
	/** The field's text as typed. */
	typeEntry(text: string): void;
	/** A label's tile on the flag's panel tapped: the port says what is set then; the panel stays open. */
	draftLabel(name: string): void;
	/** A project's check on the bar's Project page: on beside the others, or off (the core's `toggleProject`). */
	toggleProject(name: string): void;
	/** No project: every project off. */
	clearProjects(): void;
	/**
	 * «New project…»'s name on the bar ended (F220): Enter (`name`) makes it at the tree's top and the field takes it, the
	 * panel closing; Escape (null) or a name of nothing goes back to the projects. The field takes the focus back either way.
	 */
	nameEntryProject(name: string | null): void;
	/** Description on the bar: the line under the title opens, holding what the port says (a renamed task's own description). */
	openDescription(): void;
	/** The description's line typed. */
	typeDescription(text: string): void;
	/** The small line's field typed: a folded card's step renamed on it (issue #99). */
	typeOver(text: string): void;
	/** New section on the bar: the field writes a section's name instead of a task, or a task again. */
	toggleSection(): void;
	/**
	 * A place picked on the bar: the field goes to the end of that list or day, the ribbon and the day turning to show it;
	 * a list the screen can't bring into sight (`reach`, the layout's) keeps the field where it stands.
	 */
	entryPlace(choice: PlaceId, date: string | null, reach: readonly ListId[]): void;
	/** The plus tapped while the lists `shown` are on the screen: the field opens at the port's place for new tasks (F174). */
	plusTap(shown: readonly ListId[]): void;
	/** A mouse's double click on a list's free room: a new task's field at the list's end (F67, `docs/plugin/tasks.md`). */
	openAtEnd(list: ShownList): void;
	/** A mouse's double click on the free room above section `section`'s header: a new task's field where the port puts it (issue #57). */
	openAbove(list: ShownList, section: string): void;
	/** The field one level deeper (1) or shallower (-1), as Tab and Shift+Tab do. */
	indentEntry(by: -1 | 1): void;
	/**
	 * Enter (`next`) or a tap elsewhere: the port says what the text writes and which field opens next (batch typing, a
	 * level out, a new task under a renamed one); a renamed card shows its new name at once (F298).
	 */
	commitEntry(text: string, next: boolean): void;
	/** A tap on the bar's Repeat panel: the panel shows it, and the field is written with that rule. */
	entryRepeatTap(change: RepeatChange): void;
	/** Remove repeat on the bar's panel: the field writes no rule, the panel closes. */
	removeEntryRepeat(): void;
}

/** The store's entry part, over its port and the store's one way to change and to write (`Kit`). */
export function entrySlice(kit: Kit<EntryPort & MenuPort & Pick<ScreenRules, "placeShowing">>): EntryState & EntryActions {
	const { port, get, set, write, opening, shutting, restating } = kit;
	/** «New project…» on the bar being written: Enter or a tap away on the field waits for it (`commitEntry`). */
	let naming: Promise<void> | null = null;
	/** Whether the field's bar offers `id` now (the port's answer): Tab, Shift+Tab and ⌥Tab obey the same buttons. */
	const offers = (id: FieldActionId): boolean => !!get().bar?.bar.some((group) => group.actions.some((action) => action.id === id && !action.disabled));
	/** The card a rename ended on by a key takes the focus back, as a menu closing gives it back (Decision 58); not one of a menu's stack or of the full screen, whose card lies under it. */
	const focusBack = ({ renaming, stack, full }: EntryField) => {
		if (renaming && !stack && !full) set({ focusCard: { id: renaming, seq: (get().focusCard?.seq ?? 0) + 1 } });
	};
	return {
		entry: null,
		draft: NO_DRAFT,
		entryText: "",
		bar: null,
		entrySeq: 0,
		fullAt: null,
		focusCard: null,
		openEntry(at) {
			const entry = at && port.entryAt({ at, renaming: null, stack: false });
			set({ entry, entrySeq: get().entrySeq + 1, ...shutting("menu"), entryText: "", draft: entry ? port.entryDraft(entry) : NO_DRAFT });
		},
		showEntryPanel(panel) {
			const { layers, entry, bar } = get();
			if (panel === null) return set(shutting("panel"));
			if (!entry || layerOf(layers, "panel")?.panel === panel) return;
			set(opening({ kind: "panel", panel, repeat: panel === "repeat" ? (bar?.repeat ?? null) : null }));
		},
		escapeEntry() {
			const { layers, entry, entryText } = get();
			if (layerOf(layers, "panel")) return set(shutting("panel"));
			if (!entry) return;
			get().commitEntry(entryText, false);
			focusBack(entry);
		},
		typeEntry(entryText) {
			if (get().entryText !== entryText) set({ entryText });
		},
		draftLabel(name) {
			const { entry, draft, entryText } = get();
			if (entry) set({ draft: port.entryLabel(entry, draft, entryText, name) });
		},
		toggleProject(name) {
			const { entry, draft, entryText } = get();
			if (entry) set({ draft: port.entryProject(entry, draft, entryText, name) });
		},
		clearProjects() {
			set({ draft: { ...get().draft, projects: [] } });
		},
		nameEntryProject(name) {
			const back = name === null || port.blankProjectName(name);
			set({ ...(back ? opening({ kind: "panel", panel: "project", repeat: null }) : shutting("panel")), entrySeq: get().entrySeq + 1 });
			if (back) return;
			const made = port.newProject(name).then((project) => {
				const { entry, draft } = get();
				const chosen = draft.projects ?? [];
				if (project !== null && entry && !chosen.includes(project)) set({ draft: { ...draft, projects: [...chosen, project] } });
			});
			naming = made;
			void made.finally(() => {
				if (naming === made) naming = null;
			});
			write(made);
		},
		openDescription() {
			const { entry, draft } = get();
			if (entry && draft.descriptionLine === null) set({ draft: { ...draft, descriptionLine: port.entryDescription(entry) } });
		},
		typeDescription(description) {
			const draft = get().draft;
			if (draft.descriptionLine !== null && draft.descriptionLine !== description) set({ draft: { ...draft, descriptionLine: description } });
		},
		typeOver(text) {
			const draft = get().draft;
			if (draft.overLine && draft.overLine.text !== text) set({ draft: { ...draft, overLine: { ...draft.overLine, text } } });
		},
		toggleSection() {
			const draft = get().draft;
			if (!offers("newSection")) return;
			set({ draft: { ...draft, section: !draft.section }, ...shutting("panel") });
		},
		entryPlace(choice, date, reach) {
			const { entry, stop } = get();
			if (!entry) return;
			const to = port.entryPlace(entry, choice, date, reach);
			if (to.at.dayOffset !== get().dayOffset) get().showDay(to.at.dayOffset);
			const where = to.at.list;
			/** Another day than today stands past the calendar, where the ribbon turns the days (Decision 127); a list out of sight, the stop that shows it. */
			const next = to.at.dayOffset !== 0 || get().view.layout.swipe !== "pages" ? "calendar" : get().strip.stopShowing(stop, where, get().view.layout, (list, at) => port.placeShowing(list, at));
			/** The field opens again at its new place, with what was typed (a new field brought into sight, F193). */
			set({ entry: to, entrySeq: get().entrySeq + 1, ...(next === stop ? {} : { stop: next }) });
		},
		plusTap(shown) {
			get().openEntry(port.newTaskPlace(get().dayOffset, shown));
		},
		openAtEnd(list) {
			const at = port.listEnd(list, get().dayOffset);
			if (at) get().openEntry(at);
		},
		openAbove(list, section) {
			const at = port.aboveSection(list, get().dayOffset, section);
			if (at) get().openEntry(at);
		},
		indentEntry(by) {
			const { layers, entry, draft, entryText } = get();
			const shifted = entry && port.entryShift(entry, draft, entryText, by);
			if (shifted) set({ entry: shifted.field, draft: shifted.draft, ...(layerOf(layers, "panel")?.panel === "repeat" ? shutting("panel") : {}) });
		},
		commitEntry(text, next) {
			const { entry, draft, shown } = get();
			if (!entry) return;
			/** A new project still being made for this field: the task is written once the field has it, by the field as it then stands. */
			if (naming) {
				void naming.then(() => {
					if (get().entry === entry) get().commitEntry(text, next);
				});
				return;
			}
			const done = port.commit(entry, text, draft, next);
			const face = done.face;
			set({
				entry: done.next,
				draft: done.draft,
				entryText: "",
				entrySeq: get().entrySeq + 1,
				...shutting("panel"),
				/** The new name on every card at once, until the write is read back (F298). */
				...(face ? { shown: { ...shown, cards: { ...shown.cards, [face.id]: face } } } : {}),
				/** A field in a menu's stack ends with the menu. */
				...(entry.stack && !done.next ? shutting("menu") : {}),
				/** The full screen's field goes without a blur, so its typing ends here: the bottom row and Escape are back. */
				...(entry.full && !done.next ? { fullTyping: false } : {}),
			});
			if (done.write) write(done.write);
			if (next && !done.next) focusBack(entry);
		},
		entryRepeatTap(change) {
			const { layers, draft } = get();
			const panel = layerOf(layers, "panel");
			const page = panel?.repeat && port.repeatEdit(panel.repeat, change);
			if (panel && page) set({ ...restating({ ...panel, repeat: page }), draft: { ...draft, repeat: page.draft.rule } });
		},
		removeEntryRepeat() {
			set({ draft: { ...get().draft, repeat: null }, ...shutting("panel") });
		},
	};
}
