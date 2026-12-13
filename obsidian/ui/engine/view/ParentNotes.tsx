import { useEffect, useRef, useState } from "react";
import type { ParentNotes } from "../port";
import { useScreenApi } from "../store";
import { useHost } from "./host";
import { Icon } from "./Icon";

/**
 * The notes of the tasks above the one shown, its parent first (Max, issue #100): each under its task's title, with its
 * own Edit opening that task full screen with the caret in its notes. Drawn the same in the menu's copy and on the full
 * screen; open on the desktop, folded to a line on the phone, a tap unfolding it. `onLink`: a link in them tapped.
 */
export function ParentNotesList({ parents, onLink }: { readonly parents: readonly ParentNotes[]; readonly onLink?: () => void }) {
	if (parents.length === 0) return null;
	return (
		<div className="tc-parent-notes-list">
			{parents.map((parent) => (
				<ParentNotesBlock key={parent.id} parent={parent} onLink={onLink} />
			))}
		</div>
	);
}

function ParentNotesBlock({ parent, onLink }: { readonly parent: ParentNotes; readonly onLink?: () => void }) {
	const api = useScreenApi();
	const { markdown, sourcePath } = useHost();
	const [open, setOpen] = useState(false);
	const el = useRef<HTMLDivElement>(null);
	const text = parent.description;
	useEffect(() => (el.current ? markdown(text, el.current, sourcePath) : undefined), [markdown, text, sourcePath]);
	return (
		<div className={`tc-parent-notes${open ? " is-open" : ""}`} data-notes-of={parent.id}>
			<div className="tc-parent-notes-head">
				<Icon name="subtask" />
				<span className="tc-parent-notes-of">{parent.title}</span>
				<button type="button" className="tc-parent-notes-edit" aria-label="Edit notes" onClick={() => api.getState().openFull(parent.id, true)}>
					<Icon name="rename" />
				</button>
			</div>
			<div
				ref={el}
				className="tc-desc-text tc-notes markdown-rendered"
				onClick={(event) => {
					if ((event.target as Element).closest("a")) onLink?.();
					else setOpen((was) => !was);
				}}
			/>
		</div>
	);
}
