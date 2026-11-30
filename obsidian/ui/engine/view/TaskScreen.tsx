import { type CSSProperties, type TouchEvent, useCallback, useEffect, useId, useState } from "react";
import { PROPERTY } from "../../shared/design";
import { Drag, type Grab, type Landing, useTouchPresses } from "../drag/Drag";
import { useScreenRoom } from "../drag/targets";
import { Layers } from "../layers/Layers";
import { pressMark, useScreenPresses } from "../layers/press";
import { Layout, type Place, useProjectsPlace } from "../layout/Layout";
import type { ScreenRules } from "../port";
import { RulesContext } from "../rules";
import { StoreContext, type ScreenStore, useScreen } from "../store";
import { Card } from "./Card";
import { RowScreen } from "./MovingRow";
import { MissingFile } from "./MissingFile";
import { QuickBar } from "./QuickBar";
import { FullScreen } from "./FullScreen";
import { Search } from "./Search";
import { Icon } from "./Icon";
import { HostContext, type ScreenHost, useHost } from "./host";

/** Touches stay the screen's: Obsidian's drawers never take a swipe meant for it (stage 0, «Integration findings» 8). */
const keepTouch = (event: TouchEvent) => event.stopPropagation();

/** The carried plus: the round button itself, under the finger. */
const CARRIED_PLUS = (
	<div className="tc-btn is-round is-accent tc-plus is-carried">
		<Icon name="plus" />
	</div>
);

/**
 * The carried task: a compact plate around the point the pointer took it by (`--tc-grab-x`, `--tc-grab-y`), the title cut
 * short; let go, it takes the shape of its place (`--tc-landing-…`, a block's look on the calendar).
 */
const carried = (id: string, grab: Grab, landing: Landing) => (
	<div
		{...pressMark("task")}
		className={`tc-carried${landing.block ? " is-block" : ""}`}
		style={{ [PROPERTY.grabX]: `${grab.x}px`, [PROPERTY.grabY]: `${grab.y}px`, [PROPERTY.landingLevel]: String(landing.level), ...(landing.width === null ? {} : { [PROPERTY.landingWidth]: `${landing.width}px` }), ...(landing.height === null ? {} : { [PROPERTY.landingHeight]: `${landing.height}px` }) } as CSSProperties}
	>
		<CarriedFace id={id} />
	</div>
);

/** A project lifted in the tree (F215): its row under the finger, lifted. */
function CarriedProject({ node }: { readonly node: string }) {
	const row = useScreen((s) => s.projects?.panel.rows.find((r) => r.node === node));
	if (!row) return null;
	return (
		<div className={`tc-tree-row tc-tree-float ${row.tile ? "is-tile" : "is-line"}`}>
			<span className="tc-tree-name">{row.title}</span>
		</div>
	);
}

/**
 * What is carried, as the card it lifted: a task's card, or a section's header drawn as a plate of a card's look, its
 * name and how many tasks it holds (the design's «Поднятая секция», F63).
 */
function CarriedFace({ id }: { readonly id: string }) {
	const section = useScreen((s) => Object.values(s.shown.lists).flatMap((list) => list.rows).find((row) => row.kind === "section" && row.id === id));
	if (section?.kind !== "section") return <Card id={id} copy badge={<StackCount />} />;
	return (
		<div className="tc-card tc-section-plate" data-copy={id}>
			<div className="tc-card-title">{section.title}</div>
			<span className="tc-count">{section.tasks}</span>
		</div>
	);
}

/** How many tasks a carried stack holds, on its top card's corner (F149); none for one task. */
function StackCount() {
	const count = useScreen((s) => s.along.length);
	return count === 0 ? null : <span className="tc-float-count">{count + 1}</span>;
}

/**
 * The screen (spec, principle 1): one React tree over one store per mounted screen, the same in every place; the place
 * goes to the layout and nowhere else.
 */
export function TaskScreen({ store, rules, host, place }: { readonly store: ScreenStore; readonly rules: ScreenRules; readonly host: ScreenHost; readonly place: Place }) {
	useEffect(() => store.getState().start(), [store]);
	const rows = useId();
	return (
		<RowScreen.Provider value={rows}>
		<StoreContext.Provider value={store}>
		<RulesContext.Provider value={rules}>
			<HostContext.Provider value={host}>
				<Layers>
					<Drag doc={host.doc} carried={carried} plus={CARRIED_PLUS} project={(node) => <CarriedProject node={node} />} tick={() => host.haptics.tap()}>
						<Root place={place} store={store} />
					</Drag>
				</Layers>
			</HostContext.Provider>
		</RulesContext.Provider>
		</StoreContext.Provider>
		</RowScreen.Provider>
	);
}

/**
 * What the screen tells its store once a read is on the page (Decision 132): the read drawn, so what came in it no longer
 * comes in; and the port's notice shown once.
 */
function useDrawn(store: ScreenStore) {
	const { notice: show } = useHost();
	const readSeq = useScreen((s) => s.readSeq);
	const notice = useScreen((s) => s.notice);
	useEffect(() => store.getState().drawn(readSeq), [store, readSeq]);
	useEffect(() => {
		if (notice) show(notice.text);
	}, [notice, show]);
}

/** The screen's element: its place's class, `is-entering` while a task is typed, new or renamed (Obsidian's phone toolbar stays away then, the design's «Полоса»). */
function Root({ place, store }: { readonly place: Place; readonly store: ScreenStore }) {
	/** A task typed: a new one, one renamed in place (both the plugin's quick entry), a first step on its card, or a new section's name. */
	const entering = useScreen((s) => s.entry !== null || s.firstStep !== null || s.namingSection !== null);
	const layout = useScreen((s) => s.view.layout);
	const strip = useScreen((s) => s.strip);
	const picking = useScreen((s) => s.picking);
	const [view, setView] = useState<HTMLDivElement | null>(null);
	/** The screen's element: the room a carried card is over (dnd-kit's), and what the search hangs from. */
	const touches = useTouchPresses();
	const projects = useProjectsPlace();
	const room = useScreenRoom();
	const holdView = useCallback(
		(el: HTMLDivElement | null) => {
			room(el);
			setView(el);
		},
		[room],
	);
	useDrawn(store);
	const presses = useScreenPresses();
	return (
		<div ref={holdView} className={`task-calendar is-${place}${entering ? " is-entering" : ""}${picking ? " is-selecting" : ""}${projects.className}`} style={projects.style} {...presses} {...touches} onTouchStart={keepTouch} onTouchMove={keepTouch} onTouchEnd={keepTouch}>
			<Layout place={place} />
			<FullScreen />
			<QuickBar reach={strip.reachOf(place, layout)} />
			<MissingFile />
			<Search view={view} />
		</div>
	);
}
