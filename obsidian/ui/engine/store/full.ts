import type { EntryPort, FullPort, FullTask } from "../port";
import { type Full, type Layer, layerOf, restateLayer, shutLayer } from "./layers";
import { type Kit, NO_ENTRY, type Screen, topOf } from "./kit";

/**
 * The full screen read again: each level as the file now has it, a level whose task left the place it was opened at (done,
 * given up, moved, put off, deleted: `FullTask.stands`) falling back (F248, #197), none left closing it with what stood over it.
 */
export function fullOver(port: FullPort, s: Screen, layers: readonly Layer[]): Partial<Screen> & { readonly layers: readonly Layer[] } {
	const full = layerOf(layers, "full");
	if (!full) return { layers };
	const ids = [...full.ids];
	const stands = (): FullTask | null => {
		const task = port.full(ids[ids.length - 1]);
		return task && task.stands === full.stood[ids.length - 1] ? task : null;
	};
	let task: FullTask | null = null;
	while (ids.length > 0 && !(task = stands())) void port.leaveNotes(ids.pop()!);
	return task ? { layers: restateLayer(layers, { ...full, ids, stood: full.stood.slice(0, ids.length), task }) } : { layers: shutLayer(layers, "full"), fullTyping: false, ...(s.entry?.full || s.entry?.stack ? NO_ENTRY : {}) };
}

/** The task on the whole screen (F239–F249): its levels, its notes, its subtasks' circles and its plus. */
export interface FullState {
	/** Something on the full screen is typed in: Done shows, the bottom row hides. */
	readonly fullTyping: boolean;
}

export interface FullActions {
	/** The task `id` on the full screen, over the one shown (a level in), or the first; `notes`: the caret in its notes. */
	openFull(id: string, notes?: boolean): void;
	/** A level up: the task the one shown lies in. */
	fullUp(): void;
	/** Close: back to the main screen from any depth (F247). */
	closeFull(): void;
	/** A subtask's circle on the full screen: done, or open again (F241). */
	tick(id: string): void;
	/** The shown task's notes typed: the port writes them after a pause (F244). */
	typeNotes(text: string): void;
	focusNotes(focused: boolean): void;
	/** Done on the full screen, or Escape in its notes: what was typed in them is written now. */
	saveNotes(): void;
	/** The project under the full screen's title: the screen closes, its node chosen in the projects' tree (F243). */
	showProject(node: string): void;
	setFullTyping(typing: boolean): void;
	/** The full screen's plus: a new last subtask of the task shown (F245). */
	fullPlus(): void;
}

/** The store's full part, over its port and the store's one way to change and to write (`Kit`). */
export function fullSlice(kit: Kit<FullPort & EntryPort>): FullState & FullActions {
	const { port, get, set, write, opening, shutting, restating, fullNow } = kit;
	return {
		fullTyping: false,
		openFull(id, notes = false) {
			const s = get();
			const was = fullNow();
			const shown = was && topOf(was);
			const ids = shown === id ? was!.ids : [...(was?.ids ?? []), id];
			const task = port.full(id);
			if (!task) return;
			if (shown && shown !== id) void port.leaveNotes(shown);
			const stood = [...(was?.stood ?? []).slice(0, ids.length - 1), task.stands];
			const full: Full = { kind: "full", ids, stood, task, notesFocus: (was?.notesFocus ?? 0) + (notes ? 1 : 0) };
			set({ ...opening(full), ...(s.entry ? NO_ENTRY : {}), selected: null });
		},
		fullUp() {
			const s = get();
			const full = fullNow();
			if (!full) return;
			const shown = topOf(full);
			if (full.ids.length > 1) {
				void port.leaveNotes(shown);
				const ids = full.ids.slice(0, -1);
				const task = port.full(ids[ids.length - 1]);
				if (task) return set({ ...restating({ ...full, ids, stood: [...full.stood.slice(0, ids.length - 1), task.stands], task }), ...(s.entry ? NO_ENTRY : {}) });
			}
			const parent = full.task.parent;
			if (!parent) return;
			const task = port.full(parent.id);
			void port.leaveNotes(shown);
			if (task) set({ ...restating({ ...full, ids: [parent.id], stood: [task.stands], task }), ...(s.entry ? NO_ENTRY : {}) });
		},
		closeFull() {
			const s = get();
			const full = fullNow();
			if (!full) return;
			for (const id of full.ids) void port.leaveNotes(id);
			set({ ...shutting("full"), fullTyping: false, ...(s.entry?.full || s.entry?.stack ? NO_ENTRY : {}) });
		},
		tick(id) {
			write(port.tick(id));
		},
		typeNotes(text) {
			const full = fullNow();
			if (full) port.typeNotes(topOf(full), text);
		},
		focusNotes(focused) {
			const full = fullNow();
			if (full) port.focusNotes(topOf(full), focused);
		},
		saveNotes() {
			const full = fullNow();
			if (full) write(port.leaveNotes(topOf(full)));
		},
		showProject(node) {
			get().closeFull();
			get().pickNode(node);
		},
		setFullTyping(fullTyping) {
			if (get().fullTyping !== fullTyping) set({ fullTyping });
		},
		fullPlus() {
			const full = fullNow();
			if (!full) return;
			const entry = port.subtaskPlace(topOf(full), get().dayOffset, "full");
			set({ entry, draft: port.entryDraft(entry), entryText: "", entrySeq: get().entrySeq + 1, ...shutting("menu") });
		},
	};
}
