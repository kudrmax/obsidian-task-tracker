/** The colours the settings offer first, in their order; each has its own shade in either theme. */
export const PRIORITY_COLORS = ["red", "orange", "yellow", "green", "teal", "blue"] as const;
export type PresetColor = (typeof PRIORITY_COLORS)[number];
/** A label's colour: one of the presets, or any other as `#RRGGBB`, the same in both themes. */
export type PriorityColor = PresetColor | `#${string}`;

export function isPresetColor(color: string): color is PresetColor {
	return (PRIORITY_COLORS as readonly string[]).includes(color);
}

/** A colour a label may be drawn in: a preset, or a code as the settings write it (`#RRGGBB`, `hexColor`). */
export function usableColor(color: string): color is PriorityColor {
	return isPresetColor(color) || hexColor(color) === color;
}

const HEX_RE = /^#?([0-9a-f]{6})$/i;

/** A colour's code as typed or pasted, with or without its `#`: six hex digits make `#RRGGBB`, anything else none. */
export function hexColor(text: string): `#${string}` | null {
	const m = HEX_RE.exec(text.trim());
	return m ? `#${m[1].toUpperCase()}` : null;
}
