import type { App } from "obsidian";
import { createRoot } from "react-dom/client";
import { DESIGN } from "../design";
import type { Place } from "./layout/Layout";
import type { ScreenPort } from "./port";
import { createScreenStore, type ScreenStore, type Stop, type Zoom } from "./store";
import { TaskScreen } from "./view/TaskScreen";

export interface MountOptions {
	readonly port: ScreenPort;
	readonly place: Place;
	readonly app: App;
	/** The note a field's links are made from: the note of a block, none for a leaf. */
	readonly sourcePath: string;
	readonly haptics: { tap(): void };
	/** The calendar's zoom kept on the device: the one it was left at (null: none yet), how to keep a new one, and the largest hour. */
	readonly zoom: { readonly kept: Zoom | null; keep(zoom: Zoom): void; readonly most: number };
	/** Where the ribbon stood and the divider's share, kept on the device (F26, F53): as left, and how to keep them anew. */
	readonly ribbon?: { readonly kept: RibbonKept; keep(kept: RibbonKept): void };
}

/** What the ribbon keeps on the device. */
export interface RibbonKept {
	readonly stop?: Stop;
	readonly share?: number;
}

export interface MountedScreen {
	readonly store: ScreenStore;
	unmount(): void;
}

/** The engine's screen in `el`: its own store over the port, in the element's own document and window. */
export function mountScreen(el: HTMLElement, { port, place, app, sourcePath, haptics, zoom, ribbon }: MountOptions): MountedScreen {
	const doc = el.ownerDocument;
	const store = createScreenStore(port, { zoom: zoom.kept ?? DESIGN.hourPx, ...ribbon?.kept });
	const keep = store.subscribe((s, was) => {
		if (s.zoom !== was.zoom && s.gesture !== "zoom") zoom.keep(s.zoom);
		else if (was.gesture === "zoom" && s.gesture !== "zoom") zoom.keep(s.zoom);
		if (s.stop !== was.stop || s.share !== was.share) ribbon?.keep({ stop: s.stop, share: s.share });
	});
	const root = createRoot(el);
	root.render(<TaskScreen store={store} place={place} host={{ doc, win: doc.defaultView ?? window, layerRoot: doc.body, app, sourcePath, haptics, zoomMost: zoom.most }} />);
	return {
		store,
		unmount: () => {
			keep();
			root.unmount();
		},
	};
}
