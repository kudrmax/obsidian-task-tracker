import type { EntryPort, ListId, MenuAction, MenuHandoffRow, MenuFrom, MenuPort, RepeatChange, ScreenData, ScreenReads, SectionNameEnd } from "../port";
import { share } from "./share";
import { type Anchor, type Asking, type Layer, layerOf, type Menu, type MenuPage, menuLayer, NO_ANCHOR, restateLayer, shutLayer } from "./layers";
import { type Kit, NO_ENTRY, type Screen } from "./kit";

/** A menu closed, with a field typed in its stack. */
export const closed = (s: Screen, layers: readonly Layer[] = s.layers): Partial<Screen> => ({ layers: shutLayer(layers, "menu"), ...(s.entry?.stack ? NO_ENTRY : {}) });

/** The open menu over `data`: it shows its task as it now stands (a subtask typed into its stack, F108); a menu whose task is no longer shown closes. */
export function menuOver(port: MenuPort, s: Screen, data: ScreenData, layers: readonly Layer[] = s.layers): Partial<Screen> {
	const layer = layerOf(layers, "menu");
	const full = layerOf(layers, "full");
	if (layer?.model.kind === "section") return data.lists[layer.model.list].rows.some((row) => row.id === layer.id) ? { layers } : closed(s, layers);
	if (!layer || layer.model.kind !== "task" || layer.many) return { layers };
	return layer.id in data.cards || (full !== null && layer.id in full.task.faces) ? { layers: restateLayer(layers, { ...layer, model: port.menu(layer.id, layer.from, s.dayOffset) }) } : closed(s, layers);
}

/**
 * The one exit of a menu's Repeat page (F120): whatever takes the menu away (a close, a tap that leaves it, another menu
 * over it, a field or the full screen opening), a rule changed there is written once, as it goes (`left`, told by the
 * store's `set` with every change); on every picked task from the bulk menu (`actAll`), which ends Select tasks.
 */
export class MenuRepeat {
	/** The last Repeat page's rule being written: what a tap in the menu writes waits for it. */
	written: Promise<unknown> = Promise.resolve();

	constructor(
		private readonly port: MenuPort,
		private readonly get: () => Screen,
		private readonly write: (done: Promise<unknown>) => void,
	) {}

	left(was: Menu | null, next: Menu | null): void {
		const repeat = was?.repeat;
		if (!was || was === next || !repeat?.changed || (next !== null && next.repeat !== null)) return;
		const rule = { kind: "repeat", rule: repeat.page.draft.rule } as const;
		this.written = was.many ? this.port.actAll(was.many, rule, this.get().dayOffset) : this.port.act(was.id, rule, was.from, this.get().dayOffset);
		this.write(this.written);
		if (was.many) this.get().clearPicks();
	}
}

/** A task's and a section's menu (spec, «Layers and focus»): its pages and questions, what a tap in it writes once it has faded out, its Repeat page's one exit, and what it opens in place (Rename, Notes, Add subtask, First step, a section's name). */
export interface MenuState {
	/** The open menu's block stands higher than its task (Decision 120): its copy is not over the task, so the task's dots go. */
	readonly menuLifted: boolean;
	/** The task whose First step is typed on its own card (F199–F201): the screen drawn as the port folds it meanwhile. */
	readonly firstStep: string | null;
	/** The First step field types a subtask of the card's shown step instead (Subtask on a folded card, the port's `subtaskOnStep`). */
	readonly firstStepUnder: boolean;
	/** A section's header renamed in place (F62): its row, its list and the section while its name is typed. */
	readonly sectionField: { readonly row: string; readonly list: ListId; readonly section: string } | null;
	/**
	 * The task sent to New section from its menu (F121; the design's «Поле имени»): it waits at the end of its list under
	 * the new section's name field; null while none does.
	 */
	readonly namingSection: string | null;
}

export interface MenuActions {
	/**
	 * Opens the menu of the task or event `id`, opened `from` there (a list's card unless said). `reveal`: a tap, not a finger
	 * still held: a card partly out of its list's sight is scrolled into it first (the design's «Полная карточка»). It opens
	 * at once: no double click is waited out (Max, 2026-11-20: the wait felt like lag). `at`: what it
	 * stands by; a subtask's menu opened from a menu's stack stands where that menu stood.
	 */
	openMenu(id: string, from?: MenuFrom, reveal?: boolean, at?: Anchor): void;
	closeLayer(): void;
	/**
	 * Rename from the menu (F117, F108): the menu closes and in the same tap the card (a list's, a calendar's block) becomes
	 * the field, the new task's field with its bar; a card of a calendar menu's stack becomes it in the menu, which stays.
	 */
	startRename(): void;
	/**
	 * A mouse's double click on a task (Max, 2026-11-30): its first click opened the menu, the second press on the menu
	 * renames the task as the menu's Rename does; whether it did (a menu of no task, of picked tasks or without Rename: no).
	 */
	renameOnDoubleClick(): boolean;
	/** Notes from the menu (Decision 124): the task becomes its field as Rename makes it, its notes' line open under the title with the caret in it. */
	startNotes(): void;
	/**
	 * Add subtask from the menu (F124, F108): a list's card opens the new task's field under its last subtask, the menu
	 * closed in the same tap; a calendar's task types it at the end of its stack in the menu, which stays.
	 */
	startSubtask(): void;
	/** The open menu shows another page. */
	menuPage(page: MenuPage): void;
	/** The open menu asks before it acts (null: the question taken back, the menu as it was). */
	ask(what: Asking | null): void;
	/**
	 * A tap in the menu: it closes first, and once it has faded out (`layerGone`) the port writes what was tapped (F132: the
	 * action happens on the screen under the menu, after it).
	 */
	pick(action: MenuAction): void;
	/** The closed menu has faded out (Floating UI's transition status, told by the layer): what was tapped in it is written now. */
	layerGone(): void;
	/** A tap in the menu that leaves it on its page (a project's check): written, the menu showing the task as it then stands. */
	actHere(action: MenuAction): void;
	/** A tap on the menu's Repeat page: the page shows it at once; the rule is written once, as the menu closes (F120, F202, F203). */
	menuRepeat(change: RepeatChange): void;
	/** «New project…»'s name typed in the menu (F220): Enter makes it and gives it to the task, closing the menu; a name of nothing goes back to the projects. */
	nameMenuProject(name: string): void;
	/**
	 * First step from the menu (F199): the menu closes and in the same tap the task folds, its card's second line the field,
	 * the screen drawn as the port draws it while the field is open.
	 */
	startFirstStep(under?: boolean): void;
	/** First step's field ended (F200): Enter or a tap elsewhere write its text as the first subtask (a blank one writes nothing); Escape writes nothing; the card returns as the file has it. */
	endFirstStep(how: "enter" | "blur" | "escape", text: string): void;
	/** A tap on a list card's counter (F196): the task's subtasks fold away or show again, written through the port. */
	fold(id: string): void;
	/** A tap on a section's header (F62): its menu, Rename and Remove section as the port offers them; No section's offers none and opens nothing. */
	openSectionMenu(list: ListId, id: string, at?: Anchor): void;
	/** Rename in a section's menu: the menu closes and in the same tap the header becomes its name's field. */
	startSectionRename(): void;
	/** Remove section in a section's menu: the menu closes, and once it has faded out the heading goes, its tasks joining No section. */
	removeSection(): void;
	/** The section's name ended by Enter, Escape or a tap elsewhere: what the port says the end writes, written; the field closes. */
	endSectionName(how: SectionNameEnd, text: string): void;
	/** New section on the Section page: the menu closes and the task waits at its list's end under the section's name field. */
	startNewSection(): void;
	/** The section's name ended: Enter (or a tap elsewhere) with `name` makes the section with the task in it (the core's `toSection`, a blank name writing nothing); null (Escape) puts the card back. */
	endNewSection(name: string | null): void;
	/** The menu's block lifted from its task, or standing right over it. */
	liftMenu(lifted: boolean): void;
	/** Open full screen in the menu: the menu closes and its task opens full screen (a subtask's goes a level in). */
	openFullFromMenu(): void;
	/** An assistant's row of a task's menu or of the picked tasks' (Rephrase): the menu closes (Select tasks ends) and the run starts on its tasks, or stops while it runs. */
	pressAssistant(id: string): void;
	/** A row of the hand-off `id`'s page: the menu closes (Select tasks ends) and the host opens the link or copies the prompt. */
	pressHandoff(id: string, row: MenuHandoffRow["id"]): void;
}

/** The store's menu part, over its port and the store's one way to change and to write (`Kit`). */
export function menuSlice(kit: Kit<MenuPort & EntryPort & ScreenReads>, repeat: MenuRepeat): MenuState & MenuActions {
	const { port, get, set, write, refresh, opening, shutting, restating, menuNow } = kit;
	/** What was tapped in a closing menu, written once the menu has faded out (`layerGone`). */
	let picked: (() => void) | null = null;
	/** The menu closes at once, and what was tapped in it is written once it has faded out (F132) and after the Repeat page's rule left there (F120): the screen's reads wait for it. */
	const afterClose = (act: () => Promise<unknown>) => {
		get().layerGone();
		set(shutting("menu"));
		let done: () => void = () => undefined;
		write(new Promise<void>((resolve) => (done = resolve)));
		const after = repeat.written;
		picked = () => void after.then(act).finally(done);
	};
	return {
		menuLifted: false,
		firstStep: null,
		firstStepUnder: false,
		sectionField: null,
		namingSection: null,
		openMenu(id, from = "list", reveal = false, at = NO_ANCHOR) {
			if (reveal) set({ reveal: { id, seq: (get().reveal?.seq ?? 0) + 1 } });
			const over = from === "stack" ? menuNow() : null;
			const stack = !over ? null : (over.stack ?? (over.model.kind === "task" ? { of: over.id, ids: over.model.subtasks } : null));
			const model = port.menu(id, from, get().dayOffset);
			set({ ...opening(menuLayer(id, from, model, over ? over.at : at, { stack })), ...(from === "list" ? { selected: null } : {}) });
		},
		closeLayer() {
			if (menuNow()) set(closed(get()));
		},
		startRename() {
			const layer = menuNow();
			if (!layer) return;
			/** A folded card's menu renames the step it shows, on the card, both its lines fields (Max, issue #99). */
			const renamed = layer.model.kind === "task" ? (layer.model.shown ?? layer.id) : layer.id;
			const { field, draft, text } = port.rename(renamed, layer.from, get().dayOffset);
			set({ entry: field, draft, entryText: text, entrySeq: get().entrySeq + 1, ...(field.stack ? restating({ ...layer, asking: null }) : shutting("menu")) });
		},
		renameOnDoubleClick() {
			const layer = menuNow();
			if (!layer || layer.many !== null || layer.model.kind !== "task" || !layer.model.layout.some((group) => group.actions.some((action) => action.id === "rename"))) return false;
			get().startRename();
			return true;
		},
		startNotes() {
			const layer = menuNow();
			/** On the full screen the notes are its own editor: the task opens there, the caret in them (F119). */
			if (layer && (layer.from === "full" || layer.from === "fullSubtask")) {
				set(closed(get()));
				return get().openFull(layer.id, true);
			}
			get().startRename();
			get().openDescription();
		},
		startSubtask() {
			const layer = menuNow();
			if (layer?.model.kind === "task" && layer.model.subtaskOnStep) return get().startFirstStep(true);
			if (!layer) return;
			const entry = port.subtaskPlace(layer.id, get().dayOffset, layer.from);
			set({ entry, draft: port.entryDraft(entry), entryText: "", entrySeq: get().entrySeq + 1, ...(entry.stack ? restating({ ...layer, asking: null }) : shutting("menu")) });
		},
		menuPage(page) {
			const layer = menuNow();
			if (layer && layer.page !== page) set(restating({ ...layer, page, asking: null }));
		},
		ask(asking) {
			const layer = menuNow();
			if (layer && layer.asking !== asking) set(restating({ ...layer, asking, asked: asking === null ? layer.asking : null }));
		},
		pick(action) {
			const layer = menuNow();
			if (!layer) return;
			/** Remove repeat is the page's write itself: the rule changed there goes unwritten. */
			if (action.kind === "repeat" && layer.repeat) set(restating({ ...layer, repeat: { ...layer.repeat, changed: false } }));
			const many = layer.many;
			afterClose(() => (many ? port.actAll(many, action, get().dayOffset) : port.act(layer.id, action, layer.from, get().dayOffset)));
			if (many) get().clearPicks();
		},
		pressAssistant(id) {
			const layer = menuNow();
			if (!layer || layer.model.kind !== "task") return;
			const many = layer.many;
			set(closed(get()));
			if (many) get().clearPicks();
			port.pressAssistant(id, many ?? [layer.id], many !== null, layer.from, get().dayOffset);
		},
		pressHandoff(id, row) {
			const layer = menuNow();
			const handoff = layer?.model.kind === "task" ? layer.model.handoffs?.find((h) => h.id === id) : undefined;
			if (!layer || !handoff) return;
			set(closed(get()));
			if (layer.many) get().clearPicks();
			port.handoff(handoff, row);
		},
		layerGone() {
			const run = picked;
			picked = null;
			run?.();
		},
		actHere(action) {
			const layer = menuNow();
			if (!layer) return;
			/** The menu stays on its page with the task as the file now has it: the core's key is fresh after a write. */
			const follow = (id: string | null) => {
				const now = menuNow();
				if (id !== null && now && now.id === layer.id && id !== layer.id) set(restating({ ...now, id }));
			};
			if (layer.many) {
				/** A label or a project on them all keeps the menu and the picks for the next (F143, F144): the menu drawn for them as they now stand. */
				const many = layer.many;
				return write(
					port.actAll(many, action, get().dayOffset).then((ids) => {
						const kept = ids.flatMap((id) => (id === null ? [] : [id]));
						const now = menuNow();
						if (now?.many === many && kept.length > 0) set(restating({ ...now, many: kept, model: port.bulkMenu(kept, get().dayOffset) }));
					}),
				);
			}
			write(port.act(layer.id, action, layer.from, get().dayOffset).then(follow));
		},
		menuRepeat(change) {
			const layer = menuNow();
			if (!layer || layer.model.kind !== "task") return;
			const page = port.repeatEdit(layer.repeat?.page ?? layer.model.repeat, change);
			if (page) set(restating({ ...layer, repeat: { page, changed: true } }));
		},
		nameMenuProject(name) {
			if (port.blankProjectName(name)) get().menuPage("projects");
			else get().pick({ kind: "newProject", name });
		},
		startFirstStep(under = false) {
			const layer = menuNow();
			if (layer?.model.kind !== "task") return;
			const { dayOffset } = get();
			const view = share(get().read, port.firstStepView(layer.id, dayOffset, under));
			set({ ...closed(get()), firstStep: layer.id, firstStepUnder: under, read: view, shown: share(get().shown, view), selected: null });
		},
		endFirstStep(how, text) {
			const { firstStep: id, firstStepUnder: under } = get();
			if (id === null) return;
			set({ firstStep: null, firstStepUnder: false });
			if (how === "escape") refresh();
			else write(under ? port.stepSubtask(id, text) : port.firstStep(id, text));
		},
		fold(id) {
			write(port.fold(id));
		},
		openSectionMenu(list, id, at = NO_ANCHOR) {
			const row = get().shown.lists[list].rows.find((r) => r.id === id);
			if (row?.kind !== "section" || !row.menu) return;
			set({ ...opening(menuLayer(id, "list", { kind: "section", list, section: row.section, title: row.title, ...row.menu }, at)), selected: null });
		},
		startSectionRename() {
			const layer = menuNow();
			if (layer?.model.kind !== "section") return;
			set({ ...shutting("menu"), sectionField: { row: layer.id, list: layer.model.list, section: layer.model.section } });
		},
		removeSection() {
			const layer = menuNow();
			const model = layer?.model;
			if (model?.kind === "section") afterClose(() => port.removeSection(model.list, get().dayOffset, model.section));
		},
		endSectionName(how, text) {
			const field = get().sectionField;
			if (!field) return;
			set({ sectionField: null });
			const name = port.sectionNameEnd(how, text);
			if (name !== null) write(port.renameSection(field.list, get().dayOffset, field.section, name));
		},
		startNewSection() {
			const layer = menuNow();
			if (!layer) return;
			set({ ...closed(get()), namingSection: layer.id });
		},
		endNewSection(name) {
			const id = get().namingSection;
			if (id === null) return;
			set({ namingSection: null });
			if (name !== null) write(port.act(id, { kind: "section", name }, "list", get().dayOffset));
		},
		liftMenu(menuLifted) {
			if (get().menuLifted !== menuLifted) set({ menuLifted });
		},
		openFullFromMenu() {
			const layer = menuNow();
			if (!layer) return;
			set(closed(get()));
			get().openFull(layer.model.kind === "task" ? (layer.model.shown ?? layer.id) : layer.id);
		},
	};
}
