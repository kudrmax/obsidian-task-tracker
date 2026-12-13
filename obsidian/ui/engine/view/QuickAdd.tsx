import { memo, type FocusEvent, type CSSProperties, useState } from "react";
import { PROPERTY } from "../../shared/design";
import { CarriedPlus } from "../drag/rows";
import { useCancelTarget } from "../drag/targets";
import { useScreen, useScreenApi } from "../store";
import { Icon } from "./Icon";
import { ObsidianEditor } from "./ObsidianEditor";
import { useField } from "../layers/Layers";
import { pressedOn, pressMark } from "../layers/press";
import type { ListId } from "../port";

/**
 * The plus (F174, the design's «Плюс»): a tap opens the new task's field at the port's place for new tasks, for the lists
 * `shown` on the screen; carried, it opens the field where it is let go (`CarriedPlus`, the drag owner's). While a field
 * is open it fades away, as the plugin's does.
 */
export const PlusButton = memo(function PlusButton({ shown }: { readonly shown: readonly ListId[] }) {
	const api = useScreenApi();
	/** A field open, or Select tasks on: the circle for the picked tasks stands in its place (F136). */
	const open = useScreen((s) => s.entry !== null || s.picking);
	const inList = useScreen((s) => s.plusAt !== null);
	const stack = useScreen((s) => s.along.length > 0);
	if (stack) return <CancelRing />;
	if (inList) return <PlusRing />;
	return (
		<CarriedPlus onTap={() => api.getState().plusTap(shown)} ring={<PlusRing />} hidden={open}>
			<Icon name="plus" />
		</CarriedPlus>
	);
});

/** The plus's place while a stack is carried (F169, the design's «Массовые действия»): a ring with a cross, lit with the stack over it, which goes back let go there. */
function CancelRing() {
	const { ref, hot } = useCancelTarget();
	return (
		<div ref={ref} className={`tc-btn is-round tc-plus-ring is-cross${hot ? " is-hot" : ""}`}>
			<Icon name="cross" />
		</div>
	);
}

/** The plus's place while it is carried (F176): a dashed ring; the plus back over it, the same ring with a cross as a stack's, and let go there nothing opens. */
function PlusRing() {
	const { ref, hot } = useCancelTarget();
	return (
		<div ref={ref} className={`tc-btn is-round tc-plus-ring${hot ? " is-cross is-hot" : ""}`}>
			<Icon name={hot ? "cross" : "plus"} />
		</div>
	);
}

/** The focus left for the bar, its panels, the other line, or the same field opened again at its new place: the typing goes on. */
export function keepsTyping(event: FocusEvent<HTMLElement>): boolean {
	const to = event.relatedTarget as Element | null;
	return event.currentTarget.contains(to) || pressedOn(to, "field");
}

/**
 * The field a task is typed in, new or renamed (spec, «Text fields»: Obsidian's own editor; the plugin's one quick entry):
 * a new task's stands in its list where it will be written, at its level; a rename's is the card itself, its title in it,
 * the caret at the end, the dot of a task in progress kept. Both have the bar. Description on the bar opens a second line
 * under the title (task actions spec, Decision 101); Enter in either line or a tap away from both writes both. Enter,
 * Escape, Tab and Shift+Tab and a tap elsewhere go to the store, which asks the port what they do.
 */
export const EntryField = memo(function EntryField({ depth, className = "" }: { readonly depth?: number; readonly className?: string }) {
	const api = useScreenApi();
	const { setField } = useField();
	/** The field takes the colour of the first label set on the bar (the port's `tint`). */
	const tint = useScreen((s) => s.bar?.tint ?? null);
	const renaming = useScreen((s) => s.entry?.renaming ?? null);
	const inProgress = useScreen((s) => (renaming ? (s.shown.cards[renaming]?.inProgress ?? false) : false));
	const describing = useScreen((s) => s.draft.descriptionLine !== null);
	/** A folded card's step renamed on it: its small line, the task the step lies in, is a field too (issue #99). */
	const over = useScreen((s) => s.draft.overLine != null);
	const section = useScreen((s) => s.draft.section);
	const commitOnLeave = (event: FocusEvent<HTMLDivElement>, text: () => string) => {
		if (!keepsTyping(event)) api.getState().commitEntry(text(), false);
	};
	return (
		<div ref={setField} {...pressMark("field")} className={`tc-quick-row tc-entry ${className}`.trim()} data-renaming={renaming ?? undefined} data-priority={describing || over ? (tint ?? undefined) : undefined} style={depth === undefined ? undefined : ({ [PROPERTY.level]: String(depth) } as CSSProperties)}>
			{inProgress ? <span className="tc-progress-dot" /> : null}
			{over ? <OverLine onLeave={commitOnLeave} /> : null}
			{/* New section changes what the field writes: it opens again, its text kept, with the section's placeholder and weight. */}
			<ObsidianEditor
				key={section ? "section" : "task"}
				text={api.getState().entryText}
				className={`tc-quick-field tc-title-field${section ? " is-section" : ""}`}
				placeholder={renaming ? undefined : section ? "New section" : "New task"}
				priority={tint}
				onChange={(text) => api.getState().typeEntry(text)}
				onEnter={(text) => api.getState().commitEntry(text, true)}
				onEscape={() => api.getState().escapeEntry()}
				onTab={(shift) => api.getState().indentEntry(shift ? -1 : 1)}
				onNewSection={() => api.getState().toggleSection()}
				onLeave={commitOnLeave}
			/>
			{describing ? <DescriptionLine onLeave={commitOnLeave} /> : null}
		</div>
	);
});

/**
 * A folded card's small line over its step renamed on it (issue #99): the task the step lies in, its field in the card's
 * small type, the folded task's title plain before it where the step lies deeper. The caret stays in the step; Enter in
 * either line or a tap away from both writes both, Escape neither.
 */
function OverLine({ onLeave }: { readonly onLeave: (event: FocusEvent<HTMLDivElement>, text: () => string) => void }) {
	const api = useScreenApi();
	const [line] = useState(() => api.getState().draft.overLine ?? null);
	const title = () => api.getState().entryText;
	if (!line) return null;
	return (
		<div className="tc-over-line">
			{line.prefix ? <span className="tc-over-prefix">{line.prefix}</span> : null}
			<ObsidianEditor
				text={line.text}
				className="tc-quick-field tc-title-field tc-over-field"
				focus={false}
				onChange={(typed) => api.getState().typeOver(typed)}
				onEnter={() => api.getState().commitEntry(title(), true)}
				onEscape={() => api.getState().escapeEntry()}
				onLeave={(event) => onLeave(event, title)}
			/>
		</div>
	);
}

/** The description's line under the title (the core's `openDescription`): it opens with the caret in it, holding what the port gave. */
function DescriptionLine({ onLeave }: { readonly onLeave: (event: FocusEvent<HTMLDivElement>, text: () => string) => void }) {
	const api = useScreenApi();
	const [text] = useState(() => api.getState().draft.descriptionLine ?? "");
	const title = () => api.getState().entryText;
	return (
		<ObsidianEditor
			text={text}
			className="tc-quick-field tc-title-field tc-desc-field tc-notes"
			lines
			placeholder="Notes"
			onChange={(typed) => api.getState().typeDescription(typed)}
			onEscape={() => api.getState().escapeEntry()}
			onLeave={(event) => onLeave(event, title)}
		/>
	);
}
