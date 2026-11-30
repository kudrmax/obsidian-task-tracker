import { autoUpdate, FloatingFocusManager, FloatingOverlay, FloatingPortal, type Middleware, offset, type Placement, useDismiss, useFloating, useInteractions, useRole, useTransitionStatus } from "@floating-ui/react";
import type { CSSProperties, HTMLProps, JSX, ReactNode } from "react";
import { LAYER_MS } from "./motion";
import { type PressPart, pressMark } from "./press";
import { motionClass, useGone } from "./transition";

export interface LayerOptions {
	readonly open: boolean;
	readonly onClose: () => void;
	/** The element it stands by (none: its place is its CSS, as the full screen's and the answer's). */
	readonly reference?: Element | null;
	readonly placement?: Placement;
	readonly middleware?: readonly Middleware[];
	/** What it is to assistive technology; none for a sheet or a field's panel. */
	readonly role?: "menu" | "dialog";
	/** Escape closes it (not while a field typed in it takes Escape itself). */
	readonly escapes?: boolean;
	/** Which presses outside it close it (none: none do), and on which event: the click (a finger's tap ends on the backdrop, never on a card under the fading layer) or the press. */
	readonly outside?: boolean | ((event: MouseEvent) => boolean);
	readonly outsideOn?: "click" | "pointerdown";
	/** What a press on it counts as to the screen (`press.ts`): a layer's, or the typing's for a field's panel. */
	readonly part?: Extract<PressPart, "layer" | "field">;
	/** It has faded out, or was taken off before it had: what was tapped in it may happen now (F132). */
	readonly onGone?: () => void;
}

/**
 * The one way a layer is built (spec, «Layers and focus»; issue #50): Floating UI's element placed against what it opens
 * from (`useFloating`, kept placed by `autoUpdate`), closed by Escape and an outside press (`useDismiss`), named by its role
 * (`useRole`), mounted while it fades in and out in the layers' own time (`useTransitionStatus`, `LAYER_MS`). Each menu,
 * popover and sheet keeps only its middleware and its markup.
 */
export function useLayer({ open, onClose, reference = null, placement = "bottom", middleware = [], role, escapes = true, outside = true, outsideOn = "click", part = "layer", onGone }: LayerOptions) {
	const floating = useFloating({
		open,
		onOpenChange: (next) => {
			if (!next) onClose();
		},
		placement,
		strategy: "fixed",
		transform: false,
		middleware: [...middleware],
		whileElementsMounted: autoUpdate,
		elements: { reference },
	});
	const dismiss = useDismiss(floating.context, { escapeKey: escapes, outsidePress: outside, outsidePressEvent: outsideOn });
	const named = useRole(floating.context, { role: role ?? "dialog", enabled: role !== undefined });
	const { getFloatingProps } = useInteractions([dismiss, named]);
	const { isMounted, status } = useTransitionStatus(floating.context, { duration: { open: LAYER_MS.open, close: LAYER_MS.close } });
	useGone(isMounted, onGone);
	return {
		...floating,
		isMounted,
		/** How it stands while it opens, is open and closes: `is-shown` once `ready` (placed), `is-closing` as it goes. */
		motion: (ready: boolean) => motionClass(status, ready),
		/** Open and not closing (Floating UI's transition status «open»). */
		standing: status === "open",
		/** The floating element's props: dismissal, role, and its mark for the screen's presses. */
		floatingProps: (props?: HTMLProps<HTMLElement>) => getFloatingProps({ ...props, ...pressMark(part) }),
	};
}

export type LayerHandle = ReturnType<typeof useLayer>;

/**
 * Where a layer is drawn: portalled into `root` (the view's own document, so a pop-out window draws its own; none: in
 * place, as the full screen and the phone's search), over its dimmed backdrop when `backdrop` gives its motion class.
 */
export function LayerFrame({ root, backdrop, backdropProps, children }: { readonly root: HTMLElement | null; readonly backdrop: string | null; readonly backdropProps?: HTMLProps<HTMLDivElement>; readonly children: ReactNode }) {
	const drawn = (
		<>
			{backdrop === null ? null : <FloatingOverlay className={`tc-backdrop tc-menu-layer${backdrop}`} {...backdropProps} {...pressMark("layer")} />}
			{children}
		</>
	);
	return root ? <FloatingPortal root={root}>{drawn}</FloatingPortal> : drawn;
}

/**
 * The focus kept inside the layer (`FloatingFocusManager`): a menu or a popover leaves it where it was until Tab or an
 * arrow moves it in (`keep`); a sheet takes it and keeps it, Tab going round its own controls (`modal`).
 */
export function LayerFocus({ layer, modal = false, children }: { readonly layer: LayerHandle; readonly modal?: boolean; readonly children: JSX.Element }) {
	return modal ? (
		<FloatingFocusManager context={layer.context} modal initialFocus={layer.refs.floating} returnFocus={false} closeOnFocusOut={false}>
			{children}
		</FloatingFocusManager>
	) : (
		<FloatingFocusManager context={layer.context} modal={false} initialFocus={-1}>
			{children}
		</FloatingFocusManager>
	);
}

/**
 * A copy of the control a layer opens from, standing over the backdrop right where the control stands (the design's copies
 * of the capsule, the circle, the view button and the filter's name over the blur): Floating UI's offset back by the
 * control's own height.
 */
export function CopyOver({ reference, placement, className, children }: { readonly reference: Element | null; readonly placement: Placement; readonly className: string; readonly children: ReactNode }) {
	const at = useFloating({ placement, strategy: "fixed", transform: false, middleware: [offset(({ rects }) => -rects.reference.height)], whileElementsMounted: autoUpdate, elements: { reference } });
	return (
		<div ref={at.refs.setFloating} style={at.floatingStyles as CSSProperties} className={className} aria-hidden="true" inert {...pressMark("layer")}>
			{children}
		</div>
	);
}
