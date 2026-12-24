import { flip, offset, type Placement, shift, size } from "@floating-ui/react";
import { type CSSProperties, type ReactNode, useState } from "react";
import { DESIGN } from "../../shared/design";
import { CopyOver, LayerFocus, LayerFrame, useLayer } from "./layer";

export type { Placement };

export interface PopoverProps {
	readonly open: boolean;
	readonly onClose: () => void;
	/** The element of the view's own document that holds the layer. */
	readonly root: HTMLElement;
	/** What it opens from: it stands over the backdrop as it is, the panel beside it. */
	readonly reference: Element | null;
	/** Where the panel stands against it: over the capsule by its left edge, over the circle by its right, beside a card. */
	readonly placement: Placement;
	readonly label: string;
	/** The panel's own classes beside `tc-panel`. */
	readonly className: string;
	/** The closed layer has faded out: what was tapped in it may happen now. */
	readonly onGone?: () => void;
	/** A copy of the control it opens from, standing over the backdrop right where the control stands (the design's copy of the capsule over the blur); none beside a card. */
	readonly copy?: ReactNode;
	readonly children: ReactNode;
}

/**
 * A panel opened from a control of the screen (the design's «⋯» menu over the capsule, the menu for every picked task over
 * the circle or beside the card clicked; F137, F139, F261), as Floating UI builds a popover: the backdrop under it, a copy
 * of the control it opens from over the backdrop where the control stands (`copy`), the panel placed against it a menu's gap
 * away (`offset`, `flip`, `shift`, kept to the window's room by `size`), growing from the control's corner; Escape and a
 * press beside it close it (`useDismiss`), the focus kept inside (`FloatingFocusManager`). It opens and closes in the
 * layers' own time (`LAYER_MS`).
 */
export function Popover({ open, onClose, root, reference, placement, label, className, onGone, copy = null, children }: PopoverProps) {
	/** The window less the phone's safe areas and Obsidian's floating chrome, as the task's menu keeps to it (#104, #130). */
	const [safe, setSafe] = useState<HTMLElement | null>(null);
	const room = { padding: DESIGN.wholeMargin, boundary: safe ?? ("clippingAncestors" as const) };
	const layer = useLayer({
		open,
		onClose,
		onGone,
		reference,
		placement,
		role: "menu",
		middleware: [
			offset(DESIGN.menuGap),
			flip(room),
			shift(room),
			size({ ...room, apply: ({ availableHeight, elements }) => void elements.floating.style.setProperty("max-height", `${Math.max(0, availableHeight)}px`) }),
		],
	});
	if (!layer.isMounted) return null;
	const motion = layer.motion(layer.isPositioned);
	return (
		<LayerFrame root={root} backdrop={motion}>
			<div className="tc-level tc-safe-level" aria-hidden="true">
				<div ref={setSafe} className="tc-safe-room" />
			</div>
			{copy ? (
				<CopyOver reference={reference} placement="bottom-start" className={`tc-control-copy${motion}`}>
					{copy}
				</CopyOver>
			) : null}
			<LayerFocus layer={layer}>
				<div ref={layer.refs.setFloating} aria-label={label} tabIndex={-1} className={`tc-panel tc-popover ${className}${motion}`} data-from={layer.placement} style={layer.floatingStyles as CSSProperties} {...layer.floatingProps()}>
					{children}
				</div>
			</LayerFocus>
		</LayerFrame>
	);
}

export interface SearchLayerProps {
	readonly open: boolean;
	readonly onClose: () => void;
	readonly root: HTMLElement;
	/** The screen's element: the phone's search covers it, the desktop's panel hangs from its top, in its middle. */
	readonly view: Element | null;
	readonly desk: boolean;
	readonly children: ReactNode;
}

/**
 * The search's layer (the design's «Поиск», F251): on the desktop a panel a gap under the view's top, in its middle, over
 * the dimmed view, as tall as the view lets it; on the phone the whole view, its field over the keyboard (its CSS). Escape
 * and, on the desktop, a press beside it close it; the focus stays inside.
 */
export function SearchLayer({ open, onClose, root, view, desk, children }: SearchLayerProps) {
	const layer = useLayer({
		open,
		onClose,
		reference: view,
		placement: "bottom",
		role: "dialog",
		outside: desk,
		middleware: desk ? [offset(({ rects }) => DESIGN.searchTop - rects.reference.height), size({ padding: DESIGN.searchTop, apply: ({ availableHeight, elements }) => void elements.floating.style.setProperty("max-height", `${Math.max(0, availableHeight)}px`) })] : [],
	});
	if (!layer.isMounted) return null;
	const motion = layer.motion(!desk || layer.isPositioned);
	return (
		<LayerFrame root={desk ? root : null} backdrop={desk ? motion : null}>
			<LayerFocus layer={layer}>
				<div ref={layer.refs.setFloating} aria-label="Search" className={`tc-search${desk ? " is-desk" : ""}${motion}`} style={desk ? (layer.floatingStyles as CSSProperties) : undefined} {...layer.floatingProps()}>
					{children}
				</div>
			</LayerFocus>
		</LayerFrame>
	);
}

/**
 * A panel in the middle of the window over the backdrop (the assistant's answer, F264): Escape and a press beside it close
 * it, the focus kept inside; it opens and closes in the layers' own time. Its place is its CSS (the window's middle). It
 * belongs to the window, not to a screen (`showAnswer`), so its open state is its own, not the stack's.
 */
export function CenterLayer({
	open,
	onClose,
	onGone,
	root,
	label,
	className,
	children,
}: {
	readonly open: boolean;
	readonly onClose: () => void;
	readonly onGone: () => void;
	readonly root: HTMLElement;
	readonly label: string;
	readonly className: string;
	readonly children: ReactNode;
}) {
	const layer = useLayer({ open, onClose, onGone, role: "dialog" });
	if (!layer.isMounted) return null;
	const motion = layer.motion(true);
	return (
		<LayerFrame root={root} backdrop={motion}>
			<LayerFocus layer={layer}>
				<div ref={layer.refs.setFloating} aria-label={label} className={`tc-panel ${className}${motion}`} {...layer.floatingProps()}>
					{children}
				</div>
			</LayerFocus>
		</LayerFrame>
	);
}
