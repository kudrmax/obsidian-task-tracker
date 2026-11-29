/** What ends a section's name typed in place: Enter, Escape, or a tap elsewhere. */
export type SectionNameEvent = "enter" | "escape" | "blur";

/**
 * The end a key or a tap makes, the entry `ended` before or not: Enter gives the name as typed, which the service trims and
 * reads; Escape and a tap elsewhere give nothing, so the old name stays. Unlike a task's field, where a tap elsewhere keeps
 * what was typed. It ends once: what comes after the end (the blur of the field taken away) means nothing (`end` undefined).
 */
export function sectionNameEnd(ended: boolean, event: SectionNameEvent, text: string): { readonly ended: true; readonly end?: { readonly name: string | null } } {
	if (ended) return { ended: true };
	return { ended: true, end: { name: event === "enter" ? text : null } };
}
