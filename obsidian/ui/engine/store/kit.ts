import type { EntryDraft, ScreenData, ScreenPort } from "../port";
import type { Layer, LayerKind, LayerOf } from "./layers";
import type { Screen } from "./screenStore";

export type { Screen };

/**
 * What each part of the store is built over (issue #52: the store's parts by owner, as `projects.ts`): its part of the
 * port, the store's one way to change (`set`, which keeps the field's bar and the Repeat page's exit with every change),
 * its one way to write (`write`, whose read-back the screen waits for), and the layer stack's steps.
 */
export interface Kit<P = ScreenPort> {
	readonly port: P;
	readonly get: () => Screen;
	readonly set: (patch: Partial<Screen>) => void;
	/** A write of the screen's own: its reads come together once the last is in. */
	readonly write: (done: Promise<unknown>) => void;
	/** The port's data again; held while a drag or a drop's write keeps the screen still (spec, principle 5). */
	readonly refresh: () => void;
	/** A drag or a resize let the screen go: a context chosen meanwhile is set, else what came meanwhile is read. */
	readonly settle: () => void;
	/** The stack with `layer` opened, shut, or as it now stands (`store/layers.ts`). */
	readonly opening: (layer: Layer) => Partial<Screen>;
	readonly shutting: (kind: LayerKind) => Partial<Screen>;
	readonly restating: (layer: Layer) => Partial<Screen>;
	/** The open menu, the full screen. */
	readonly menuNow: () => LayerOf<"menu"> | null;
	readonly fullNow: () => LayerOf<"full"> | null;
}

/** Nothing came or went: one object, so a selector of it draws nothing again. */
export const NONE: ReadonlySet<string> = new Set();
export const NO_DRAFT: EntryDraft = { level: null, labels: [], projects: [], descriptionLine: null, section: false, repeat: null };
/** No field open: what closing one leaves (its bar's panel goes with it, `set`). */
export const NO_ENTRY = { entry: null, draft: NO_DRAFT, entryText: "" } as const;

/** The task the full screen shows: the last one opened. */
export const topOf = (full: { readonly ids: readonly string[] }): string => full.ids[full.ids.length - 1];

/** The one gesture that holds the pointer (spec, «Which gesture holds the pointer»). */
export type Gesture = "drag" | "ribbon" | "resize" | "zoom" | "divider" | "wheel";

/** Gestures during which data that arrives waits (spec, principle 5): what the finger holds stays still under it. */
export const HOLDING: readonly (Gesture | null)[] = ["drag", "resize"];

/** Where the calendar was zoomed to: an hour's height, or the whole day whatever the calendar's height. */
export type Zoom = number | "wholeDay";

/** The screen as it stood when the carried task was lifted (or a block's dot taken): its place's home, a drop's in-flight write drawn in it. */
export class Home {
	data: ScreenData | null = null;
}
