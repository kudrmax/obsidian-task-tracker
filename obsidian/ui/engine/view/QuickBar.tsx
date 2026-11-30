import { memo, type ReactNode, useRef, useState } from "react";
import { BarPanel, FieldBar } from "../layers/Layers";
import type { EntryBar, EntryBarGroup, FieldActionId, ListId } from "../port";
import { type BarPanelKind as PanelKind, layerOf, useScreen, useScreenApi } from "../store";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { NewProjectRow, ProjectNameField, ProjectRows } from "./Projects";
import { keepsTyping } from "./QuickAdd";
import { RepeatPanel } from "./Repeat";

/** The Date tile's word: the bar's own, as its icon is (the port names the lists only). */
const DATE_WORD = "Date";
import { MonthGrid, PLACE_ICONS, placeRows, TileGroup, tileRows } from "./TaskMenu";

/** A button of the bar as the port offers it now: off, lit. */
type BarAction = EntryBarGroup["actions"][number];

interface BarSteps {
	readonly api: ReturnType<typeof useScreenApi>;
	readonly bar: EntryBar;
	toggle(kind: PanelKind): void;
	close(): void;
	/** Where the button that opens a panel is: the panel stands by it. */
	hold(kind: PanelKind): (el: HTMLElement | null) => void;
}

/**
 * Each button of the field's bar (task actions spec, Decision 100): how it is drawn and what a tap does. Exhaustive over
 * the ids the core's table places on the bar: a new action does not compile here until it gets its look. The level and
 * label actions are the flag group's, drawn as one flag button (`FlagButton`), its panel holding both.
 */
const BAR_BUTTONS: Readonly<Record<FieldActionId, (action: BarAction, steps: BarSteps) => ReactNode>> = {
	newSection: (action, { api }) => (
		<BarButton key="newSection" action={action} cls="tc-bar-section" label="New section" title="New section (⌥Tab)" icon="newSection" onPress={() => api.getState().toggleSection()} />
	),
	outdent: (action, { api }) => <BarButton key="outdent" action={action} cls="tc-bar-shift tc-bar-outdent" label="Move out" title="Move out (Shift+Tab)" icon="outdent" onPress={() => api.getState().indentEntry(-1)} />,
	indent: (action, { api }) => <BarButton key="indent" action={action} cls="tc-bar-shift tc-bar-indent" label="Move in" title="Move in (Tab)" icon="indent" onPress={() => api.getState().indentEntry(1)} />,
	level: () => null,
	label: () => null,
	project: (action, { toggle, hold }) => <BarButton key="project" action={action} cls="tc-bar-project" label="Project" title="Project" icon="project" hold={hold("project")} onPress={() => toggle("project")} />,
	repeat: (action, { toggle, hold }) => <BarButton key="repeat" action={action} cls="tc-bar-repeat" label="Repeat" title="Repeat" icon="repeat" hold={hold("repeat")} onPress={() => toggle("repeat")} />,
	description: (action, { api, close }) => <BarButton key="description" action={action} cls="tc-bar-description" label="Notes" title="Notes" icon="description" onPress={() => (close(), api.getState().openDescription())} />,
	pickDate: (action, { bar, toggle, hold }) =>
		bar.where ? (
			<button key="where" ref={hold("where")} type="button" className="tc-btn is-bar is-plain tc-bar-place" aria-label="Place" title="Place" disabled={action.disabled} onClick={() => toggle("where")}>
				<Icon name={PLACE_ICONS[bar.where.id]} />
				<span className="tc-btn-label">{bar.where.title}</span>
			</button>
		) : null,
};

/** The flag group (the core's levels and labels, either or both): one button, its panel holding the levels and then the labels. */
function FlagButton({ actions, steps: { bar, toggle, hold } }: { readonly actions: readonly BarAction[]; readonly steps: BarSteps }) {
	return (
		<button ref={hold("priority")} type="button" className={`tc-btn is-bar is-plain tc-bar-flag${bar.tint ? " is-set" : ""}`} data-priority={bar.tint ?? undefined} aria-label="Priority" title="Priority" disabled={actions.every((action) => action.disabled)} onClick={() => toggle("priority")}>
			<Icon name="priority" />
		</button>
	);
}

function BarButton({ action, cls, label, title, icon, hold, onPress }: { readonly action: BarAction; readonly cls: string; readonly label: string; readonly title: string; readonly icon: Parameters<typeof Icon>[0]["name"]; readonly hold?: (el: HTMLElement | null) => void; readonly onPress: () => void }) {
	return (
		<button ref={hold} type="button" className={`tc-btn is-bar is-plain ${cls}${action.lit ? " is-set" : ""}`} aria-label={label} title={title} aria-pressed={action.lit} disabled={action.disabled} onClick={onPress}>
			<Icon name={icon} />
		</button>
	);
}

/**
 * The bar of a task being typed (F184–F189; the design's «Быстрый ввод»: «Полоса», «Панели над полосой», «Десктоп: капсула
 * у поля»): its buttons group by group as the port answers from the core's table (`EntryBar.bar`). On the phone it lies
 * over the keyboard, the new section switch and the level buttons on the left, the rest on the right, its panels opening
 * over it; on the Mac the same buttons are a capsule by the field. One panel at a time. The bar decides nothing: it shows
 * the port's answer and sends back what was tapped.
 */
export const QuickBar = memo(function QuickBar({ reach }: { readonly reach: readonly ListId[] }) {
	const api = useScreenApi();
	const { desk, layerRoot } = useHost();
	const entry = useScreen((s) => s.entry);
	const bar = useScreen((s) => s.bar);
	const open = useScreen((s) => layerOf(s.layers, "panel"));
	const panel = open?.panel ?? null;
	const repeat = open?.repeat ?? null;
	const setPanel = (next: PanelKind | null) => api.getState().showEntryPanel(next);
	const [anchors, setAnchors] = useState<Partial<Record<PanelKind, HTMLElement | null>>>({});
	/** One ref callback per panel's button, kept across renders: a button gone clears its anchor, as a state setter used as a ref does. */
	const holders = useRef<Partial<Record<PanelKind, (el: HTMLElement | null) => void>>>({});
	if (!entry || !bar) return null;
	const toggle = (kind: PanelKind) => setPanel(panel === kind || (panel === "date" && kind === "where") || (panel === "projectName" && kind === "project") ? null : kind);
	const close = () => setPanel(null);
	const hold = (kind: PanelKind) => (holders.current[kind] ??= (el: HTMLElement | null) => setAnchors((was) => (was[kind] === el ? was : { ...was, [kind]: el })));
	const steps: BarSteps = { api, bar, toggle, close, hold };
	const drawn = (groups: readonly EntryBarGroup[]): ReactNode[] => groups.flatMap(({ group, actions }): ReactNode[] => (group === "flag" ? [<FlagButton key="flag" actions={actions} steps={steps} />] : actions.map((action) => BAR_BUTTONS[action.id](action, steps))));
	const mode = bar.bar.filter(({ group }) => group === "mode");
	const shifts = bar.bar.find(({ group }) => group === "shifts");
	const right = bar.bar.filter(({ group }) => group !== "mode" && group !== "shifts");
	return (
		<FieldBar desk={desk} over={entry.stack || entry.full ? layerRoot : null} className="tc-quick-bar">
			{(side, capsule) => {
				const away = side === "under" ? "under" : "over";
				return (
					<>
						{drawn(mode)}
						{/* Hidden, not left out, where the field has no levels: the capsule's rule beside them goes with them (the plugin's CSS). */}
						<span className="tc-bar-shifts" hidden={!shifts}>
							{shifts ? shifts.actions.map((action) => BAR_BUTTONS[action.id](action, steps)) : null}
						</span>
						<span className="tc-bar-spacer" />
						{drawn(right)}
						<BarPanel open={panel === "priority"} onClose={close} reference={anchors.priority ?? null} capsule={desk ? capsule : null} away={away} className="is-flag">
							{offers(bar, "level") ? <TileGroup kind="is-priority" rows={tileRows(bar.levels.map((level) => ({ label: level.prefix, icon: "priority" as const, color: level.color, on: level.on, disabled: !level.enabled, onPick: () => (api.getState().draftLevel(level.prefix), close()) })))} /> : null}
							{offers(bar, "label") ? <TileGroup kind="is-priority is-label" rows={tileRows(bar.labels.map((label) => ({ label: label.name, icon: "label" as const, color: label.color, on: label.on, disabled: !label.enabled, onPick: () => api.getState().draftLabel(label.name) })))} /> : null}
						</BarPanel>
						<BarPanel open={panel === "project" || panel === "projectName"} onClose={close} reference={anchors.project ?? null} capsule={desk ? capsule : null} away={away} className="is-project">
							{panel === "projectName" ? (
								<ProjectNameField onEnd={(name) => api.getState().nameEntryProject(name)} onLeave={(event) => (keepsTyping(event) ? undefined : api.getState().commitEntry(api.getState().entryText, false))} />
							) : (
								<>
									<ProjectRows page={bar.project} onToggle={(name) => api.getState().toggleProject(name)} onNone={() => (api.getState().clearProjects(), close())} />
									<NewProjectRow label={bar.project.newLabel} onPick={() => setPanel("projectName")} />
								</>
							)}
						</BarPanel>
						<BarPanel open={panel === "repeat" && repeat !== null} onClose={close} reference={anchors.repeat ?? null} capsule={desk ? capsule : null} away={away} className="is-repeat">
							{repeat ? <RepeatPanel page={repeat} onChange={(change) => api.getState().entryRepeatTap(change)} onRemove={() => api.getState().removeEntryRepeat()} /> : null}
						</BarPanel>
						<BarPanel open={panel === "where"} onClose={close} reference={anchors.where ?? null} capsule={desk ? capsule : null} away={away} className="is-place">
							<TileGroup kind="is-place" words rows={placeRows(bar.places.map((choice) => ({ label: choice.title ?? DATE_WORD, icon: PLACE_ICONS[choice.id], on: choice.on, list: choice.id !== "date", onPick: () => (choice.id === "date" ? setPanel("date") : (api.getState().entryPlace(choice.id, null, reach), close())) })))} />
						</BarPanel>
						<BarPanel open={panel === "date"} onClose={close} reference={anchors.where ?? null} capsule={desk ? capsule : null} away={away} className="is-picker">
							<MonthGrid today={bar.date.today} picked={bar.date.picked} first={bar.date.first} onPick={(date) => (api.getState().entryPlace("date", date, reach), close())} />
						</BarPanel>
					</>
				);
			}}
		</FieldBar>
	);
});

/** The bar offers the core's `level` or `label` action: the flag's panel holds that one's tiles (the levels, then the labels). */
function offers(bar: EntryBar, id: FieldActionId): boolean {
	return bar.bar.some((group) => group.actions.some((action) => action.id === id));
}
