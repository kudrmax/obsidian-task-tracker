import { stepped } from "./layout/columns";
import type { Screen } from "./store";

/**
 * The screen's keys (spec, «Keys»): one table, registered once by the host as Obsidian's commands (named as the palette
 * shows them) and on each screen's `Scope`: the leaf's, and a note's block's while the focus is in it. A key does what
 * the same gesture does. While a layer or a field is open the key is theirs (`useDismiss`
 * takes Escape, the editor its own keys), and the table's key does nothing.
 */
export interface ScreenKey {
	readonly id: string;
	readonly name: string;
	/** Obsidian's hotkey: its modifiers and key. */
	readonly modifiers: readonly ("Mod" | "Shift" | "Alt")[];
	readonly key: string;
	readonly run: (screen: Screen) => void;
	/** Only while this holds: a key that does nothing now is left to Obsidian. */
	readonly when?: (screen: Screen) => boolean;
	/** A note's block takes it too while the focus is in it (F283): it has no ribbon and no day to turn. */
	readonly block: boolean;
}

/** The ribbon one place on or back, as a swipe lets it go one: a stop, and past the calendar a day; the ribbon lands there as from any place set from outside. In a mode with no ribbon, a day, as the arrows. */
const turn = (s: Screen, shift: -1 | 1) => {
	if (s.view.layout.swipe !== "pages") return s.turnDay(shift);
	const to = stepped(s.stop, s.dayOffset, shift);
	s.setStop(to.stop);
	s.showDay(to.day);
};

export const KEYS: readonly ScreenKey[] = [
	{ id: "step-on", name: "Next column or day", modifiers: [], key: "ArrowRight", run: (s) => turn(s, 1), block: false },
	{ id: "step-back", name: "Previous column or day", modifiers: [], key: "ArrowLeft", run: (s) => turn(s, -1), block: false },
	/** ⌘Z does what the Undo button does, ⌘⇧Z does the step again (F268); in a field the field keeps them (the table takes no key while one is open). */
	{ id: "undo", name: "Undo", modifiers: ["Mod"], key: "z", run: (s) => s.undo(), block: true },
	{ id: "redo", name: "Redo", modifiers: ["Mod", "Shift"], key: "z", run: (s) => s.redo(), block: true },
	/** ⌘F opens the search, as «⋯» → Search does (F250); a note's block searches too (Decision 169). */
	{ id: "search", name: "Search tasks", modifiers: ["Mod"], key: "f", run: (s) => s.openSheet("search"), block: true },
	/** Escape lets the picked tasks go and ends Select tasks (F137, F145); a menu or a drag over them takes its own Escape first. */
	{ id: "stop-picking", name: "Let the picked tasks go", modifiers: [], key: "Escape", run: (s) => s.clearPicks(), when: (s) => s.picking || s.picked.length > 0, block: true },
];

/** Whether the screen takes `key` now: no layer (the project's menu, the full screen too), no field, no gesture holding the pointer, and the key's own condition. */
export const takesKeys = (s: Screen, key?: ScreenKey): boolean => s.layer === null && !s.viewMenu && !s.sources && s.sheet === null && s.projectMenu === null && s.full === null && s.entry === null && !s.renamingProject && s.treeName === null && s.gesture === null && (key?.when?.(s) ?? true);
