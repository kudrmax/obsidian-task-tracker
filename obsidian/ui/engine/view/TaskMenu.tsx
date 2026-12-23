import { Fragment, memo, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { IconName } from "../../shared/icons";
import { MenuLayer, secondaryClick, useMenuFrom } from "../layers/Layers";
import { monthGrid, monthOf, monthTitle } from "../layout/month";
import type { ListPlaceId, MenuAction, MenuActionGroup, MenuHandoffRow, MenuStatusId, ParentNotes, ReminderKind, RepeatChange, TaskMenuActionId, TaskMenuModel } from "../port";
import { type Asking, type BlockLook, layerOf, type Menu, useScreen, useScreenApi } from "../store";
import { CardFace, type OnLink } from "./Card";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { Row, RowGroup } from "./MenuRows";
import { isIconName } from "../../shared/icons";
import { MovingRow, MovingRows } from "./MovingRow";
import { ParentNotesList } from "./ParentNotes";
import { NewProjectRow, ProjectNameField, ProjectRows } from "./Projects";
import { EntryField } from "./QuickAdd";
import { RepeatPanel } from "./Repeat";
import { paintStyle } from "./Timeline";

/** A status tile's words and icon, by the status it writes: the progress tile is In progress, or Stop progress on a task in progress. */
const STATUS_LOOKS: Readonly<Record<MenuStatusId, { readonly label: string; readonly icon: IconName }>> = {
	done: { label: "Done", icon: "done" },
	inProgress: { label: "In progress", icon: "progress" },
	stopProgress: { label: "Stop progress", icon: "progress" },
	wontDo: { label: "Won’t do", icon: "wontdo" },
	stop: { label: "Stop", icon: "stop" },
};

/** A list's icon, as the place tiles of the bar and of Pick a date show it. */
export const PLACE_ICONS: Readonly<Record<ListPlaceId | "date", IconName>> = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soonFar", soonNear: "soon", now: "now", date: "calendar" };

/** An action as the menu offers it now (the core's `MenuAction`). */
type Offered = MenuActionGroup<TaskMenuActionId>["actions"][number];

interface MenuSteps {
	menuPage(page: Menu["page"]): void;
	ask(what: Asking | null): void;
	startRename(): void;
	startSubtask(): void;
	startNotes(): void;
	startFirstStep(): void;
	pick(action: MenuAction): void;
	actHere(action: MenuAction): void;
	/** A tap on an assistant's row: the menu closes and its run starts on the menu's tasks, or stops. */
	pressAssistant(id: string): void;
	/** A row of the hand-off `id`'s page: the menu closes and the link opens or the prompt is copied. */
	pressHandoff(id: string, row: MenuHandoffRow["id"]): void;
	nameMenuProject(name: string): void;
	menuRepeat(change: RepeatChange): void;
	openFullFromMenu(): void;
	openFull(id: string): void;
	closeLayer(): void;
	startNewSection(): void;
}

interface ActionLook {
	readonly label: string;
	readonly icon: IconName;
	/**
	 * In the rows group, drawn as a tile (icon over label) in a row of tiles named so, not as a list row (Max, 2026-11-20):
	 * First step, AI first step and Subtask side by side (all make a subtask), Open full screen and Open in Obsidian under them.
	 */
	readonly tile?: "steps" | "opens";
	readonly onPick: (action: Offered, steps: MenuSteps) => void;
}

/** Open in Obsidian: the menu closes and the host opens the tasks file at the task's line (F126). */
const openInObsidian = (_: Offered, steps: MenuSteps) => steps.pick({ kind: "row", id: "openInObsidian" });
const day = (action: Offered, steps: MenuSteps) => steps.pick({ kind: "date", date: action.date });

/**
 * Each action of a task's menu: its words and icon, and what a tap does (task actions spec, Decision 95). Exhaustive over
 * the ids the core's table places in the menu: a new action does not compile here until it gets its look. The label
 * action is its group's tiles, drawn from the model's labels.
 */
const MENU_ACTIONS: Readonly<Record<TaskMenuActionId, ActionLook | { readonly tiles: "labels" }>> = {
	done: { label: "Done", icon: "done", onPick: status },
	progress: { label: "In progress", icon: "progress", onPick: status },
	wontDo: { label: "Won’t do", icon: "wontdo", onPick: status },
	stop: { label: "Stop", icon: "stop", onPick: status },
	label: { tiles: "labels" },
	today: { label: "Today", icon: "now", onPick: day },
	tomorrow: { label: "Tomorrow", icon: "tomorrow", onPick: day },
	pickDate: { label: "Pick a date", icon: "calendar", onPick: (_, steps) => steps.menuPage("picker") },
	repeat: { label: "Repeat", icon: "repeat", onPick: (_, steps) => steps.menuPage("repeat") },
	decideLater: { label: "Decide later", icon: "later", onPick: (_, steps) => steps.menuPage("decideLater") },
	reminder: { label: "Reminder", icon: "reminder", onPick: (_, steps) => steps.menuPage("reminders") },
	rename: { label: "Rename", icon: "rename", onPick: (_, steps) => steps.startRename() },
	description: { label: "Notes", icon: "description", onPick: (_, steps) => steps.startNotes() },
	project: { label: "Project", icon: "project", onPick: (_, steps) => steps.menuPage("projects") },
	section: { label: "Section", icon: "section", onPick: (_, steps) => steps.menuPage("sections") },
	subtask: { label: "Subtask", icon: "subtask", onPick: (_, steps) => steps.startSubtask(), tile: "steps" },
	firstStep: { label: "First step", icon: "firstStep", onPick: (_, steps) => steps.startFirstStep(), tile: "steps" },
	aiFirstStep: { label: "AI first step", icon: "sparkles", onPick: (_, steps) => steps.pick({ kind: "assistant", id: "aiFirstStep" }), tile: "steps" },
	openFull: { label: "Open full screen", icon: "fullScreen", onPick: (_, steps) => steps.openFullFromMenu(), tile: "opens" },
	openInObsidian: { label: "Open in Obsidian", icon: "openFile", onPick: openInObsidian, tile: "opens" },
	delete: { label: "Delete", icon: "delete", onPick: (action, steps) => (action.asks ? steps.ask("delete") : steps.pick({ kind: "delete" })) },
};

/** A status tile asks first where the core says so, else writes the status it carries. */
function status(action: Offered, steps: MenuSteps): void {
	if (!action.status) return;
	if (action.asks) steps.ask(action.status);
	else steps.pick({ kind: "status", id: action.status });
}

/** The look of an action drawn as a tile or a row; a status tile is named for the status it writes. */
function lookOf(action: Offered): ActionLook | null {
	const look = MENU_ACTIONS[action.id];
	if ("tiles" in look) return null;
	return action.status ? { ...look, ...STATUS_LOOKS[action.status] } : look;
}

const REMINDER_NAMES: Readonly<Record<ReminderKind, string>> = { live: "Live Activity", notification: "Notification", alarm: "Alarm", none: "Off" };
const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const TILES_PER_ROW = 3;

/** The lists one row of place tiles holds: Soon whole's four; Soon split's five go in rows (`placeRows`). */
const PLACES_IN_ONE_ROW = 4;

/**
 * The place tiles (the menu's Pick a date, the quick entry's place): one row while the lists are Soon whole's four (and
 * the day's tile beside them), in rows of three as the levels go once Soon split makes them five, so no list's name is
 * drawn too small to read.
 */
export function placeRows<T extends { readonly list: boolean }>(tiles: readonly T[]): readonly (readonly T[])[] {
	return tiles.filter((tile) => tile.list).length > PLACES_IN_ONE_ROW ? tileRows(tiles) : [tiles];
}

/** Tiles in rows of at most three, as even as they go: four make two and two, five three and two (the design's levels). */
export function tileRows<T>(tiles: readonly T[]): readonly (readonly T[])[] {
	if (tiles.length === 0) return [];
	const perRow = Math.ceil(tiles.length / Math.ceil(tiles.length / TILES_PER_ROW));
	const rows: T[][] = [];
	for (let i = 0; i < tiles.length; i += perRow) rows.push(tiles.slice(i, i + perRow));
	return rows;
}

/**
 * The menu of a task or an event (F110–F133, the design's «Меню задачи», «Подтверждение», «Срок: выбор даты», «Меню
 * события»): what the port offers, drawn as the plugin draws it, each tap sent back to the port. It stays drawn as it was
 * while it fades out.
 */
export const TaskMenu = memo(function TaskMenu() {
	const api = useScreenApi();
	const { layerRoot } = useHost();
	/** The menu for several picked tasks is `BulkMenu`'s. */
	const layer = useScreen((s) => {
		const menu = layerOf(s.layers, "menu");
		return menu?.many ? null : menu;
	});
	/** A field typed in the menu itself: a stack's card renamed in its place, or a new subtask at the stack's end (F108). */
	const typing = useScreen((s) => (s.entry?.stack ? (s.entry.renaming === null ? "subtask" : "rename") : null));
	const last = useRef<{ layer: Menu; seq: number } | null>(null);
	const was = useRef<Menu | null>(null);
	/** Opened afresh: a new layer to fade in; another page or a question of the same menu, or a subtask's menu over its task's (F107, standing where it stood: `openMenu`), redraws it in place. */
	if (layer && layer !== was.current) last.current = { layer, seq: was.current === null || !last.current ? (last.current?.seq ?? 0) + 1 : last.current.seq };
	was.current = layer;
	const shown = last.current;
	if (!shown) return null;
	const { model } = shown.layer;
	const pick = (action: MenuAction) => api.getState().pick(action);
	const groups =
		model.kind === "event"
			? [<RowGroup key="open" rows={[{ label: "Open in Calendar", icon: "calendar", onPick: () => pick({ kind: "row", id: "calendar" }) }]} />]
			: model.kind === "section"
				? [<RowGroup key="section" rows={[...(model.rename ? [{ label: "Rename", icon: "rename" as const, onPick: () => api.getState().startSectionRename() }] : []), ...(model.remove ? [{ label: "Remove section", icon: "removeSection" as const, onPick: () => api.getState().removeSection() }] : [])]} />]
				: taskGroups(shown.layer, typing !== null, model, { ...api.getState(), pick });
	return (
		<MenuLayer
			key={shown.seq}
			open={layer !== null}
			onClose={() => api.getState().closeLayer()}
			onLift={api.getState().liftMenu}
			onGone={api.getState().layerGone}
			onDoubleClick={api.getState().renameOnDoubleClick}
			of={shown.layer.id}
			escapes={typing === null}
			root={layerRoot}
			reference={shown.layer.at.element}
			label={model.kind === "event" ? "Event menu" : model.kind === "section" ? "Section menu" : "Task menu"}
			over={
				<>
					{model.kind === "section" ? (
						<div className="tc-lifted is-head" data-lifted={shown.layer.id}>
							<span className="tc-group-name">{model.title}</span>
						</div>
					) : (
						<>
							{model.kind === "task" && !shown.layer.stack && typing === null && model.parents.length > 0 ? <MenuPath parents={model.parents} /> : null}
							<MenuCopy id={shown.layer.stack?.of ?? shown.layer.id} look={shown.layer.at.look} notes={model.kind === "task" && !shown.layer.stack && typing === null ? model.peek : null} notesOf={model.kind === "task" ? model.peekTask : null} parents={model.kind === "task" && !shown.layer.stack && typing === null ? model.parentNotes : NO_PARENTS} />
						</>
					)}
					{shown.layer.stack ? (
						<Stack ids={shown.layer.stack.ids} typing={false} renaming={typing === "rename" ? shown.layer.id : null} pressed={shown.layer.id} />
					) : model.kind === "task" && (model.subtasks.length > 0 || typing === "subtask") ? (
						<Stack ids={model.subtasks} typing={typing === "subtask"} renaming={null} pressed={null} />
					) : null}
				</>
			}
			groups={groups}
			panelClass={model.kind === "event" ? "is-event" : model.kind === "section" ? "is-section" : hasMonth(shown.layer.page) ? "is-task is-picker" : shown.layer.page === "repeat" ? "is-task is-repeat" : "is-task"}
			page={`${shown.layer.id}:${shown.layer.page}`}
			shape={shown.layer.asking ?? ""}
			keepWidth={model.kind === "event"}
		/>
	);
});

/** The pages with a month to pick a day in: Pick a date and Decide later, one width and one room around them. */
export const hasMonth = (page: Menu["page"]): boolean => page === "picker" || page === "decideLater";

/** The groups of a task's menu on its page (the menu itself, Pick a date, Decide later, the Reminder kinds, the projects and a new one's name), all under its copy. */
export function taskGroups(layer: Menu, typing: boolean, model: TaskMenuModel, steps: MenuSteps): readonly ReactNode[] {
	const { pick } = steps;
	/** Typing in the menu: the panel gives its room to the field (the plugin's `giveToField`). */
	if (typing) return [];
	/** One group: the panel's height is its groups', so the page's room around them is its own. */
	if (layer.page === "picker")
		return [
			<div key="picker" className="tc-picker-page">
				{model.places.length > 0 ? <TileGroup kind="is-place" words rows={placeRows(model.places.map((list) => ({ label: list.title, icon: PLACE_ICONS[list.id], on: list.on, list: true, onPick: () => pick({ kind: "sendTo", list: list.id }) })))} /> : null}
				<MonthPage key={`month-${layer.id}`} model={model} pick={pick} />
				{model.date.removable ? <Row label="Remove due date" icon="removeDue" className="tc-picker-remove" onPick={() => pick({ kind: "date", date: null })} /> : null}
			</div>,
		];
	if (layer.page === "decideLater" && model.decideLater)
		return [
			<div key="decide-later" className="tc-picker-page">
				<TileGroup kind="is-place" words rows={[[{ label: model.decideLater.automatic, icon: "later", onPick: () => pick({ kind: "decideLater", date: null }) }]]} />
				<MonthGrid key={`later-${layer.id}`} today={model.date.today} picked={null} first={model.decideLater.first} onPick={(date) => pick({ kind: "decideLater", date })} />
			</div>,
		];
	if (layer.page === "projects")
		return [
			<Row key="back" label="Project" icon="chevronLeft" className="tc-menu-back" lead onPick={() => steps.menuPage("menu")} />,
			<ProjectRows key="projects" page={model.project} onToggle={(name) => steps.actHere({ kind: "project", name })} onNone={() => pick({ kind: "project", name: null })} />,
			<NewProjectRow key="new" label={model.project.newLabel} onPick={() => steps.menuPage("projectName")} />,
		];
	if (layer.page === "projectName")
		return [
			<ProjectNameField key="name" onEnd={(name) => (name === null ? steps.menuPage("projects") : steps.nameMenuProject(name))} />,
		];
	if (layer.page === "sections" && model.sections)
		return [
			<Row key="back" label="Section" icon="chevronLeft" className="tc-menu-back" lead onPick={() => steps.menuPage("menu")} />,
			<RowGroup key="sections" rows={model.sections.options.map((option) => ({ label: option.label, icon: option.checked ? "check" : undefined, choice: true, quiet: option.name === null, onPick: () => pick({ kind: "section", name: option.name }) }))} />,
			...(model.sections.create ? [<Row key="new" label="New section" icon="plus" className="is-apart is-add" onPick={() => steps.startNewSection()} />] : []),
		];
	if (layer.page === "repeat") return [<RepeatPanel key="repeat" page={layer.repeat?.page ?? model.repeat} onChange={steps.menuRepeat} onRemove={() => pick({ kind: "repeat", rule: null })} />];
	if (layer.page === "reminders")
		return [
			<Row key="back" label="Reminder" icon="chevronLeft" className="tc-menu-back" lead onPick={() => steps.menuPage("menu")} />,
			<RowGroup key="kinds" rows={model.reminders.map((r) => ({ label: REMINDER_NAMES[r.kind], icon: r.checked ? "check" : undefined, choice: true, quiet: r.kind === "none", onPick: () => pick({ kind: "reminder", reminder: r.kind }) }))} />,
		];
	const handoff = model.handoffs?.find((h) => layer.page === `handoff:${h.id}`);
	if (handoff)
		return [
			<Row key="back" label={handoff.label} icon="chevronLeft" className="tc-menu-back" lead onPick={() => steps.menuPage("menu")} />,
			<RowGroup key="handoff" rows={handoff.rows.map((row) => ({ label: row.label, ...(isIconName(row.icon) ? { icon: row.icon } : {}), onPick: () => steps.pressHandoff(handoff.id, row.id) }))} />,
		];
	const asking = layer.asking;
	const groups: ReactNode[] = [];
	const tile = (action: Offered) => {
		const look = lookOf(action);
		return look ? [{ label: look.label, icon: look.icon, disabled: action.disabled, focus: layer.asked !== null && layer.asked === (action.status ?? (action.id === "delete" ? "delete" : null)), onPick: () => look.onPick(action, steps) }] : [];
	};
	/** The assistant's tiles (Rephrase, Split into subtasks) and the hand-offs to Claude, last before Delete: in rows as the menu's other tiles, a spinning ring while its run on these tasks waits. */
	const assistantTiles: TileSpec[] = [
		...(model.assistant ?? []).map((row) => ({ label: row.label, icon: isIconName(row.icon) ? row.icon : "sparkles", busy: row.running, onPick: () => steps.pressAssistant(row.id) })),
		...(model.handoffs ?? []).map((h) => ({ label: h.label, icon: isIconName(h.icon) ? h.icon : "sparkles", onPick: () => steps.menuPage(`handoff:${h.id}`) })),
	];
	const assistant = assistantTiles.length > 0 ? <TileGroup key="assistant" kind="is-assistant" words rows={tileRows(assistantTiles)} /> : null;
	for (const { group, actions } of model.layout) {
		if (group === "remove" && assistant) groups.push(assistant);
		switch (group) {
			case "statuses":
				if (asking !== null && asking !== "delete") groups.push(<Ask key={group} what={asking} title={model.statusTitle} onCancel={() => steps.ask(null)} onConfirm={() => pick({ kind: "status", id: asking })} />);
				else groups.push(<TileGroup key={group} kind={actions.length > 3 ? "is-status is-four" : "is-status"} rows={[actions.flatMap(tile)]} />);
				break;
			case "labels":
				groups.push(<TileGroup key={group} kind="is-label" clamp rows={tileRows(model.labels.map((label) => ({ label: label.title, icon: "label" as const, color: label.color, on: label.on, disabled: actions[0]?.disabled, onPick: () => steps.actHere({ kind: "label", name: label.name }) })))} />);
				break;
			case "copy":
				/** The copy stands over the whole panel (Decision 120): its place among the groups draws nothing. */
				break;
			case "when":
				groups.push(<TileGroup key={group} kind="is-move is-when" rows={tileRows(actions.flatMap(tile))} />);
				break;
			case "edit":
				groups.push(<TileGroup key={group} kind="is-edit" rows={[actions.flatMap(tile)]} />);
				break;
			case "rows":
				{
					const listed = actions.filter((action) => lookOf(action)?.tile === undefined);
					const tileRow = (name: "steps" | "opens") => actions.filter((action) => lookOf(action)?.tile === name).flatMap(tile);
					const tiled = [tileRow("steps"), tileRow("opens")].filter((row) => row.length > 0);
					if (listed.length > 0) groups.push(<RowGroup key={group} rows={listed.flatMap((action) => tile(action).map(({ focus: _, ...spec }) => spec))} />);
					if (tiled.length > 0) groups.push(<TileGroup key={`${group}-tiles`} kind="is-edit is-open" rows={tiled} />);
				}
				break;
			case "remove":
				if (asking === "delete") groups.push(<Ask key={group} what="delete" title={model.statusTitle} onCancel={() => steps.ask(null)} onConfirm={() => pick({ kind: "delete" })} />);
				else for (const action of actions) {
					const look = lookOf(action);
					if (look)
						groups.push(
							<div key={group} className="tc-menu-tiles is-remove">
								<Row label={model.deleteLabel ?? look.label} icon={look.icon} className="is-danger" focus={layer.asked === "delete"} onPick={() => look.onPick(action, steps)} />
							</div>,
						);
				}
				break;
		}
	}
	if (assistant && !model.layout.some(({ group }) => group === "remove")) groups.push(assistant);
	return groups;
}

/**
 * A tile's label, whole inside its tile with room at both sides (Max, 2026-11-20: a word never presses on a tile's
 * border): a label too long for its tile is drawn smaller until it fits, never cut. The stylesheet measures it (`tc-tile-fit`,
 * a hidden copy at a known fraction of the size and container units), so no size is read from the page.
 */
function TileLabel({ text, words, clamp }: { readonly text: string; readonly words: boolean; readonly clamp: boolean }) {
	if (clamp) return <ClampedLabel text={text} />;
	const measured = words ? text.split(" ").reduce((long, word) => (word.length > long.length ? word : long), "") : text;
	return (
		<span className="tc-tile-fit">
			<span className="tc-tile-room">
				<span className="tc-menu-tile-label">{text}</span>
			</span>
			<span className="tc-tile-probe" aria-hidden="true" data-text={measured} />
		</span>
	);
}

/**
 * A tile's label at the tile's own size, never drawn smaller (Max, #67: the labels' long names shrank to unreadable): it
 * breaks between words and, by its language, inside a long word, takes at most two lines and ends in an ellipsis past them.
 */
function ClampedLabel({ text }: { readonly text: string }) {
	return (
		<span className="tc-menu-tile-label is-clamp" lang={CYRILLIC.test(text) ? "ru" : "en"}>
			{text}
		</span>
	);
}

const CYRILLIC = /[\u0400-\u04FF]/;

export interface TileSpec {
	readonly label: string;
	readonly icon: IconName;
	/** A label's colour: its icon and, while the task has it, its ground. */
	readonly color?: string;
	readonly on?: boolean;
	readonly disabled?: boolean;
	/** Takes the focus as it mounts: what asked a question taken back by Cancel. */
	readonly focus?: boolean;
	/** Its run waits: a spinning ring in its icon's place. */
	readonly busy?: boolean;
	readonly onPick: () => void;
}

/** A group of tiles row by row: the icon over the label; a label the task has carries a badge with a cross, a tap taking it off. */
/**
 * Tiles in rows. `words` (the place tiles, the lists' names): a name breaks between its words before it would be drawn
 * smaller, so every tile's name stands at the tile's own size where its longest word fits; the row grows to the tallest.
 * `clamp` (the labels' names): never smaller, at most two lines, then an ellipsis (`ClampedLabel`).
 */
export function TileGroup({ kind, rows, words = false, clamp = false }: { readonly kind: string; readonly rows: readonly (readonly TileSpec[])[]; readonly words?: boolean; readonly clamp?: boolean }) {
	return (
		<div className={`tc-menu-tiles ${kind}${words ? " is-words" : ""}${clamp ? " is-clamp" : ""}`}>
			{rows.map((row, i) => (
				<div key={i} className="tc-menu-tile-row">
					{row.map((tile) => (
						<button key={tile.label} type="button" role="menuitem" className={`tc-btn tc-menu-tile${tile.on ? " is-on" : ""}`} data-priority={tile.color} disabled={tile.disabled} autoFocus={tile.focus} onClick={tile.onPick}>
							{tile.busy ? <span className="tc-spinner" /> : <Icon name={tile.icon} />}
							<TileLabel text={tile.label} words={words} clamp={clamp} />
							{tile.on && tile.color ? (
								<span className="tc-menu-badge">
									<Icon name="cross" />
								</span>
							) : null}
						</button>
					))}
				</div>
			))}
		</div>
	);
}

/**
 * A question in place of what asked it (the design's «Подтверждение»): one line naming the task, then Cancel and the
 * confirming button, Delete's in the danger colour. The confirming button takes the focus, so Enter on the Mac confirms.
 */
function Ask({ what, title, onCancel, onConfirm }: { readonly what: Asking; readonly title: string; readonly onCancel: () => void; readonly onConfirm: () => void }) {
	const { label, icon }: { readonly label: string; readonly icon: IconName } = what === "delete" ? { label: "Delete", icon: "delete" } : STATUS_LOOKS[what];
	return (
		<div className="tc-menu-ask">
			<div className="tc-menu-ask-question">
				<span>{`${label} “`}</span>
				<span className="tc-menu-ask-title">{title}</span>
				<span>”?</span>
			</div>
			<div className="tc-menu-ask-buttons">
				<button type="button" className="tc-btn is-pill is-plain tc-menu-ask-btn" onClick={onCancel}>
					Cancel
				</button>
				<button type="button" className={`tc-btn is-pill ${what === "delete" ? "is-danger" : "is-strong"} tc-menu-ask-btn`} autoFocus onClick={onConfirm}>
					<Icon name={icon} />
					<span className="tc-btn-label">{label}</span>
				</button>
			</div>
		</div>
	);
}

/** Pick a date (F116): the month of the task's day (today's without one), six weeks from Monday, arrows to the months around it. */
function MonthPage({ model, pick }: { readonly model: TaskMenuModel; readonly pick: (action: MenuAction) => void }) {
	return <MonthGrid today={model.date.today} picked={model.date.picked} first={model.date.first} onPick={(date) => pick({ kind: "date", date })} />;
}

/** The month picker of the menu and the bar (the plugin's `MonthPicker`): the days before the port's `first` are drawn, never picked. */
export function MonthGrid({ today, picked, first, onPick }: { readonly today: string; readonly picked: string | null; readonly first: string; readonly onPick: (date: string) => void }) {
	const [month, setMonth] = useState(() => monthOf(picked ?? today));
	return (
		<div className="tc-picker">
			<div className="tc-picker-head">
				<span className="tc-picker-title">{monthTitle(month)}</span>
				<div className="tc-picker-nav">
					<button type="button" className="tc-btn is-icon is-accent tc-picker-arrow tc-picker-prev" aria-label="Previous month" onClick={() => setMonth(monthOf(month, -1))}>
						<Icon name="chevronLeft" />
					</button>
					<button type="button" className="tc-btn is-icon is-accent tc-picker-arrow tc-picker-next" aria-label="Next month" onClick={() => setMonth(monthOf(month, 1))}>
						<Icon name="chevronRight" />
					</button>
				</div>
			</div>
			<div className="tc-picker-grid">
				{WEEKDAYS.map((name) => (
					<span key={name} className="tc-weekday">
						{name}
					</span>
				))}
				{monthGrid(month).map((cell) => (
					<button key={cell.date} type="button" data-date={cell.date} className={`tc-btn tc-day${cell.other ? " is-other" : ""}${cell.date === today ? " is-today" : ""}${cell.date === picked ? " is-selected" : ""}`} disabled={cell.date < first} onClick={() => onPick(cell.date)}>
						{cell.day}
					</button>
				))}
			</div>
		</div>
	);
}

/**
 * The copy of what was pressed over the backdrop, unchanged but for its whole title (the design's «Полная карточка»): a
 * list's card, a calendar's block in its look there, or an event (F90). A task's notes stand in it under the title, in
 * Obsidian's own markdown as on the full screen, the copy as wide as the menu (Decision 124, Max's variant 2); under them
 * the notes of the tasks above it, each signed (Max, issue #100).
 */
function MenuCopy({ id, look, notes, notesOf, parents }: { readonly id: string; readonly look: BlockLook | null; readonly notes: string | null; readonly notesOf: string | null; readonly parents: readonly ParentNotes[] }) {
	const api = useScreenApi();
	const { notes: vault, win } = useHost();
	/** A link of the title tapped (F78): the menu closes, a note opens in a new tab, an address in the browser. */
	const onLink: OnLink = (link) => {
		api.getState().closeLayer();
		if (link.kind === "note") vault?.open(link.target);
		else win.open(link.target, "_blank", "noopener");
	};
	const face = useScreen((s) => s.shown.cards[id] ?? layerOf(s.layers, "full")?.task.faces[id]);
	const block = useScreen((s) => s.shown.day.blocks.find((b) => b.id === id));
	const event = useScreen((s) => s.shown.day.events.find((e) => e.id === id) ?? s.shown.day.allDay.find((e) => e.id === id));
	const selected = useScreen((s) => s.selected === id);
	if (event)
		return (
			<div className="tc-lifted is-block is-whole" data-lifted={id}>
				<div className={`tc-event${event.past ? " is-past" : ""}`} style={paintStyle(event.paint)}>
					<div className="tc-event-bar" />
					<div className="tc-event-body">
						<div className="tc-item-title">{event.title}</div>
					</div>
				</div>
			</div>
		);
	if (!face) return null;
	const hasNotes = notes !== null || parents.length > 0;
	const allNotes = (
		<>
			{notes ? <CopyNotes text={notes} of={notesOf} /> : null}
			<ParentNotesList parents={parents} onLink={() => api.getState().closeLayer()} />
		</>
	);
	if (block)
		return (
			<div className={`tc-lifted is-block is-whole${hasNotes ? " has-notes" : ""}`} data-lifted={id}>
				<CardFace face={face} block={look ?? { corner: null, pill: null, clock: block.clock }} onLink={onLink} className={`tc-block-card${selected ? " is-selected" : ""}`}>
					{allNotes}
				</CardFace>
			</div>
		);
	return (
		<CardFace face={face} onLink={onLink} className={`tc-lifted is-whole${hasNotes ? " has-notes" : ""}`} data-lifted={id}>
			{allNotes}
		</CardFace>
	);
}

/** No notes above: the copy of a stacked or typed-in task draws none of its parents'. */
const NO_PARENTS: readonly ParentNotes[] = [];

/** The tasks above the one the menu shows, over its copy (Max, issue #89): a tap on one opens it full screen, its own menu one «⋯» away. */
function MenuPath({ parents }: { readonly parents: readonly { readonly id: string; readonly title: string }[] }) {
	const api = useScreenApi();
	return (
		<div className="tc-menu-path">
			{parents.map((parent, i) => (
				<Fragment key={parent.id}>
					{i > 0 ? <span className="tc-menu-path-gap">›</span> : null}
					<button type="button" className="tc-menu-path-step" onClick={() => api.getState().openFull(parent.id)}>
						{parent.title}
					</button>
				</Fragment>
			))}
		</div>
	);
}

/**
 * A task's notes under its title in the menu's copy, drawn by Obsidian as on the full screen (`tc-desc-text`, the one
 * look of notes, read here and typed in the field's notes line); a long one fades at its foot. They unfold as the menu
 * opens.
 */
function CopyNotes({ text, of }: { readonly text: string; readonly of: string | null }) {
	const api = useScreenApi();
	const { markdown, sourcePath } = useHost();
	const el = useRef<HTMLDivElement>(null);
	/** Drawn before the menu measures its block (a child's layout effect runs before the layer's), so the block is placed with the notes' whole height and never moves for them (issue #70). */
	useLayoutEffect(() => (el.current ? markdown(text, el.current, sourcePath) : undefined), [markdown, text, sourcePath]);
	return (
		<div className="tc-copy-notes">
			<div ref={el} className="tc-desc-text tc-notes markdown-rendered" onClick={(event) => ((event.target as Element).closest("a") ? api.getState().closeLayer() : of !== null && api.getState().openFull(of))} />
		</div>
	);
}

/** The stack's rows apart from every list's (`MovingRow`'s context): a task's card in a list and in the stack are two rows. */
const STACK = "stack";

/**
 * A calendar task's open subtasks between its copy and the panel (F107; the design's «Подзадачи», variant C): cards at the
 * copy's width, a tap on one opening its own menu in the same sheet; with Add subtask, a field for a new one last (F108).
 * Its cards are rows that move (spec, «The owners»): a subtask typed in comes in, one done leaves, as in a list.
 */
function Stack({ ids, typing, renaming, pressed }: { readonly ids: readonly string[]; readonly typing: boolean; readonly renaming: string | null; readonly pressed: string | null }) {
	const openMenuFrom = useMenuFrom();
	const entrySeq = useScreen((s) => s.entrySeq);
	const fresh = useScreen((s) => s.fresh);
	const gone = useScreen((s) => s.gone);
	const order = useMemo(() => ids.join(" "), [ids]);
	return (
		<div className={`tc-menu-subtasks${pressed ? " is-handed" : ""}`}>
			<MovingRows gone={gone}>
				{ids.map((id) => (
					<MovingRow key={id} id={id} context={STACK} order={order} carried={false} fresh={fresh.has(id)}>
						{id === renaming ? <EntryField key={`rename-${entrySeq}`} /> : <StackCard id={id} pressed={id === pressed} onPress={(card) => openMenuFrom(id, "stack", card)} />}
					</MovingRow>
				))}
				{typing ? (
					<MovingRow key="entry" id="entry" context={STACK} order={order} carried={false} fresh={false}>
						<EntryField key={entrySeq} />
					</MovingRow>
				) : null}
			</MovingRows>
		</div>
	);
}

function StackCard({ id, pressed, onPress }: { readonly id: string; readonly pressed: boolean; readonly onPress: (card: HTMLElement) => void }) {
	const face = useScreen((s) => s.shown.cards[id]);
	if (!face) return null;
	return <CardFace face={face} className={`tc-card${pressed ? " is-pressed" : ""}`} data-stack={id} onClick={(e) => onPress(e.currentTarget)} onContextMenu={(e) => secondaryClick(e) && onPress(e.currentTarget)} />;
}
