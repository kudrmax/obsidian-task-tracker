import type { FullTask, MenuFrom, MenuModel, MenuStatusId, RepeatPage } from "../port";

/**
 * The screen's one layer stack (spec, «Layers and focus»; issue #50): every menu, popover, sheet and the field's panel is
 * one entry of the store's `layers`, bottom to top. Opening one, shutting one and the Escape a layer takes all go by its
 * place in the stack, never by a field of its own beside the others.
 */

/**
 * What a calendar's task shows there besides a list's card (F91, F93, F94): its corner (its start in a stack, its length
 * when shorter than the card), the moving edge's time on a pill while a dot is pulled, and the start written on its dashed
 * place while carried. The menu's copy of a pressed block is drawn in the same look.
 */
export interface BlockLook {
	readonly corner: readonly [string, string] | null;
	readonly pill: string | null;
	readonly clock: string;
}

/** What a menu stands by: the element pressed (found from the press itself), and a calendar block's look for its copy. */
export interface Anchor {
	readonly element: Element | null;
	readonly look: BlockLook | null;
}

export const NO_ANCHOR: Anchor = { element: null, look: null };

/** A page of a task's menu: the menu itself, the month to pick a day in, the Reminder kinds, the projects and a new one's name, the Repeat page, the days to put a decision off to, a hand-off to Claude's (by its id). */
export type MenuPage = "menu" | "picker" | "decideLater" | "reminders" | "projects" | "projectName" | "repeat" | "sections" | `handoff:${string}`;

/** What a menu asks before it acts (Won't do, Stop, Delete), in place of what was pressed. */
export type Asking = MenuStatusId | "delete";

/** A panel of the field's bar: the flag's labels, the projects (and «New project…»'s name in their place), the places, the month of Date. */
export type BarPanelKind = "flag" | "project" | "projectName" | "where" | "date" | "repeat";

/**
 * The menu of a task or an event (or of a section's header, or of every picked task), with what the port offers in it,
 * opened from a list's card, a calendar's block or a block's stack; the page it shows and the question it asks, if any.
 */
export interface Menu {
	readonly kind: "menu";
	readonly id: string;
	readonly from: MenuFrom;
	readonly model: MenuModel;
	readonly page: MenuPage;
	readonly asking: Asking | null;
	/** A subtask's menu opened from a calendar menu's stack: the task whose copy and stack stay drawn, and the stack's cards. */
	readonly stack: { readonly of: string; readonly ids: readonly string[] } | null;
	/** The question last taken back by Cancel: what asked it takes the focus again. */
	readonly asked: Asking | null;
	/** The Repeat page as it stands (null: not opened yet), and whether a tap changed it: a changed rule is written as the menu closes (F120). */
	readonly repeat: { readonly page: RepeatPage; readonly changed: boolean } | null;
	/** The menu for the tasks picked at once (F137–F144): their ids; null for one task's or an event's menu. */
	readonly many: readonly string[] | null;
	/** Where it stands: written with the menu in the same change, so it never stands by another press's element (#42, #50). */
	readonly at: Anchor;
}

/** A menu as it opens: on its first page, asking nothing, its Repeat page not opened; one task's unless `many`, with no stack unless one. */
export function menuLayer(id: string, from: MenuFrom, model: MenuModel, at: Anchor, { stack = null, many = null }: Partial<Pick<Menu, "stack" | "many">> = {}): Menu {
	return { kind: "menu", id, from, model, page: "menu", asking: null, asked: null, stack, repeat: null, many, at };
}

/**
 * The full screen (F239–F249): the tasks opened one inside another, the one shown last, as the port reads it now;
 * `notesFocus` counts the asks to put the caret in its notes (Notes, Add description).
 */
export interface Full {
	readonly kind: "full";
	readonly ids: readonly string[];
	/** Where each of `ids` stood as it was opened (`FullTask.stands`). */
	readonly stood: readonly string[];
	readonly task: FullTask;
	readonly notesFocus: number;
}

/** The project menu over the filter's name (F216–F219): the menu, or Delete's question. */
export interface ProjectMenu {
	readonly kind: "project";
	readonly asking: boolean;
}

/** A panel of the field's bar over it, and its Repeat page as it stands while open: each tap sets the field's rule at once (the design's «Повторы»). */
export interface BarPanel {
	readonly kind: "panel";
	readonly panel: BarPanelKind;
	readonly repeat: RepeatPage | null;
}

/** The view button's menu (F11), the calendar sources window over the wheel (F32), «⋯»'s menu over the capsule (F261). */
export interface Plain {
	readonly kind: "view" | "sources" | "more";
}

/**
 * The search (F251); or its field lent to an assistant's row of «⋯» that asks for words first (Find by topic's topic): the
 * row and the field's placeholder, nothing searched, Enter running the row with what is typed.
 */
export interface SearchSheet {
	readonly kind: "search";
	readonly asks?: { readonly id: string; readonly placeholder: string };
}

export type Layer = Menu | Full | ProjectMenu | BarPanel | Plain | SearchSheet;
export type LayerKind = Layer["kind"];
export type LayerOf<K extends LayerKind> = Extract<Layer, { readonly kind: K }> extends never ? Plain : Extract<Layer, { readonly kind: K }>;

/**
 * How high a layer stands: the full screen under every menu (a task's menu opens over it), the menus and popovers one at a
 * time over it, the field's panel over them (a field typed in a menu's stack has its bar).
 */
const LEVEL: Readonly<Record<LayerKind, number>> = { full: 0, menu: 1, view: 1, sources: 1, more: 1, search: 1, project: 1, panel: 2 };

/** The open layer of `kind`, or null. */
export function layerOf<K extends LayerKind>(layers: readonly Layer[], kind: K): LayerOf<K> | null {
	return (layers.find((layer) => layer.kind === kind) as LayerOf<K> | undefined) ?? null;
}

/** `layer` opened: it takes the place of every layer at its level or over it; the ones under it stay. */
export function openLayer(layers: readonly Layer[], layer: Layer): readonly Layer[] {
	return [...layers.filter((open) => LEVEL[open.kind] < LEVEL[layer.kind]), layer];
}

/** The layer `kind` shut, and every layer over it with it; the stack as it was when none is open. */
export function shutLayer(layers: readonly Layer[], kind: LayerKind): readonly Layer[] {
	const at = layers.findIndex((layer) => layer.kind === kind);
	return at < 0 ? layers : layers.slice(0, at);
}

/** The open layer of `layer`'s kind as it now stands (another page, a question); the stack as it was when none is open. */
export function restateLayer(layers: readonly Layer[], layer: Layer): readonly Layer[] {
	return layers.some((open) => open.kind === layer.kind) ? layers.map((open) => (open.kind === layer.kind ? layer : open)) : layers;
}
