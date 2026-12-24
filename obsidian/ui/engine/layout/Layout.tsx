import { type CSSProperties, Fragment, memo, type PointerEvent, type ReactNode, type RefObject, useContext, useRef } from "react";
import { DESIGN, PROPERTY } from "../../shared/design";
import { useTitleTarget } from "../drag/targets";
import { useDivider } from "../gestures/Divider";
import { DayTurnContext, type FollowGestures, useFollowRibbon } from "../gestures/FollowRibbon";
import { RibbonTrack, StripColumn, StripRule } from "../gestures/RibbonTrack";
import type { LayoutColumnId, ShownList, ViewLayout } from "../port";
import { DayContext, useData, useScreen, useScreenApi } from "../store";
import { BulkMenu } from "../view/BulkMenu";
import { Capsule, PickedButton } from "../view/Capsule";
import { useHost } from "../view/host";
import { Icon } from "../view/Icon";
import { PlusButton } from "../view/QuickAdd";
import { DaySlide } from "../view/Slide";
import { TaskList } from "../view/TaskList";
import { TaskMenu } from "../view/TaskMenu";
import { ViewButton } from "../view/ViewButton";
import { ProjectsChrome } from "../view/ProjectsPanel";
import { Timeline } from "../view/Timeline";
import { Wheel } from "../view/Wheel";
import { type Column, drawnWidths, useDrawnBox, type Place, type Strip } from "./columns";

export { type Place } from "./columns";

/**
 * Where the projects put the screen (F205–F208, F54): the panel shown, docked beside the lists, the top row over the
 * columns or the folder button in the titles' row before the first column's title (the column at the window's left edge
 * makes its room by the ribbon's place, `--tc-ribbon-at`, as the strip moves), and the tree's width its divider set. The root's classes and style; none on a screen fixed to its project.
 */
export function useProjectsPlace(): { readonly className: string; readonly style: CSSProperties | undefined } {
	const projects = useScreen((s) => s.projects);
	const width = useScreen((s) => s.treeWidth);
	const following = useScreen((s) => s.treeFollow);
	if (!projects) return { className: "", style: undefined };
	const { panel, topRow } = projects;
	const classes = [panel.open ? "has-tree" : "", panel.open && panel.docked ? "has-dock" : "", topRow ? "has-top-row" : "has-head-lead", width === null ? "" : "has-tree-width", following ? "is-tree-following" : ""];
	return { className: classes.filter(Boolean).map((c) => ` ${c}`).join(""), style: width === null ? undefined : ({ [PROPERTY.treeKept]: `${width}px` } as CSSProperties) };
}

/** Where the ribbon stands, in places: what moves its columns and dividers each frame. */
type RibbonAt = FollowGestures["at"];

/**
 * Where things stand (spec, «The owners»): the place's columns. The only module that reads the place. A leaf shows the
 * ribbon of four columns, two at a time; a note's block shows its project's list by project (F278). Sizes are CSS: each column is its share of the
 * strip, the strip slides by its own percent. At Inbox and at Soon the two columns split the window in half (CLAUDE.md,
 * «Behaviours Max had to ask for twice»); at the day's calendar the divider sets the list against the calendar (F51–F53).
 */
export const Layout = memo(function Layout({ place }: { readonly place: Place }) {
	const stop = useScreen((s) => s.stop);
	const strip = useScreen((s) => s.strip);
	const layout = useScreen((s) => s.view.layout);
	const shown = strip.columnsOf(place, stop, layout);
	return (
		<>
			{/* Before the wheel: the wheel and the view button keep clear of it by CSS anchor, which looks only at what stands earlier (#133). */}
			<Capsule />
			{place === "leaf" ? <ViewColumns key={layout.mode} layout={layout} /> : <NoteBlock key={layout.mode} />}
			<PlusButton shown={shown} />
			<PickedButton />
			<ViewButton />
			{place === "leaf" ? <ProjectsChrome /> : null}
			<TaskMenu />
			<BulkMenu />
		</>
	);
});

/**
 * The ribbon (spec, «Gestures that are not drag»; Decisions 64, 126, 127): the four columns at their widths on one strip,
 * standing at three stops, following a finger on glass and two on the trackpad as one gallery; past the calendar the days,
 * one place a day: the strip stands, the day's list turns under the fingers as a page with its header, and the calendar,
 * standing on its day while they hold it, changes to the new day on the list's own landing.
 */
function ViewColumns({ layout }: { readonly layout: ViewLayout }) {
	const ribbon = useRef<HTMLDivElement>(null);
	const calendar = useRef<HTMLElement>(null);
	const { win, fingers } = useHost();
	const wheel = useScreen((s) => s.view.wheel);
	const { at, turn, bind } = useFollowRibbon(ribbon, calendar, win, fingers, layout.swipe === "pages");
	return (
		<>
			<div className={`tc-ribbon is-${layout.mode}`} ref={ribbon} {...bind()}>
				<DayTurnContext.Provider value={turn}>{layout.swipe === "pages" ? <RibbonStrip at={at} ribbon={ribbon} calendar={calendar} /> : <StillColumns layout={layout} ribbon={ribbon} calendar={calendar} />}</DayTurnContext.Provider>
			</div>
			{wheel ? <Wheel at={at} /> : null}
		</>
	);
}

/** Two columns' strip (F24): the core's columns left to right (`FunnelModel.strip`), a rule between two lists, the divider before the calendar. */
function RibbonStrip({ at, ribbon, calendar }: { readonly at: RibbonAt; readonly ribbon: RefObject<HTMLDivElement | null>; readonly calendar: RefObject<HTMLElement | null> }) {
	const strip = useScreen((s) => s.strip);
	return (
		<RibbonTrack at={at} className="tc-ribbon-track" width={strip.width} share={strip.share} shown={strip.window}>
			{strip.columns.map((column, i) => (
				<Fragment key={column}>
					<StripListColumn column={column} index={i} at={at} calendar={calendar} strip={strip} />
					{i + 1 >= strip.columns.length ? null : strip.columns[i + 1] === "timeline" ? <ListDivider at={at} ribbon={ribbon} calendar={calendar} shift={strip.ruleShift(i)} /> : <ColumnRule leftAt={strip.ruleShift(i)} at={at} />}
				</Fragment>
			))}
			{/* Done stands left of the strip (F257): out of the strip's flow, so the columns and their rules keep their order. */}
			<ListColumn list="done" share={strip.share} index={strip.offsetOf("done")} />
			<div className="tc-done-edge">
				<ColumnRule at={at} leftAt={strip.ruleShift(strip.offsetOf("done"))} />
			</div>
		</RibbonTrack>
	);
}

/** One column of the ribbon's strip by the core's id, `index` its place on the strip: the column at the window's left edge makes the folder button its room by it. */
function StripListColumn({ column, index, at, calendar, strip }: { readonly column: Column; readonly index: number; readonly at: RibbonAt; readonly calendar: RefObject<HTMLElement | null>; readonly strip: Strip }) {
	if (column === "timeline") return <CalendarColumn ref={calendar} nav={false} />;
	if (column === "day")
		return (
			<DayColumnBox at={at} strip={strip} index={index}>
				<TurningDay />
			</DayColumnBox>
		);
	if (column === "inbox") return <InboxColumn share={strip.share} index={index} />;
	return <ListColumn list={column} share={strip.share} index={index} />;
}

/** By project (F229–F237): the chosen node's tasks in their parts, one list scrolling by itself, beside the calendar; `whole` in a note's block, where the block scrolls and the list doesn't. */
function ByProjectList({ whole = false }: { readonly whole?: boolean }) {
	return (
		<div className="tc-stage-body tc-projects-body">
			<TaskList list="projects" whole={whole} />
		</div>
	);
}

/**
 * A still layout's columns side by side (All columns, F16; the core's `ViewLayout`): each column the core's list, nothing
 * slides; the divider before the calendar sets the lists against it, each column as wide as the core's `layoutWidths`
 * gives for the share in the width the browser draws (all four equal at its middle in All columns).
 */
function StillColumns({ layout, ribbon, calendar }: { readonly layout: ViewLayout; readonly ribbon: RefObject<HTMLDivElement | null>; readonly calendar: RefObject<HTMLElement | null> }) {
	const api = useScreenApi();
	const { follow } = useListWidth();
	const share = useScreen((s) => s.listShare);
	const view = useDrawnBox(ribbon)?.width ?? null;
	const widths = view === null ? null : (api.getState().stillWidths(view, share)?.widths ?? null);
	const width = (i: number): CSSProperties | undefined => (widths ? { width: `${widths[i]}px` } : undefined);
	return (
		<div className={`tc-all-columns${follow}`}>
			{layout.columns.map((column, i) => (
				<Fragment key={column.id}>
					{i === 0 ? null : column.id === "timeline" ? layout.divider ? <StillDivider ribbon={ribbon} calendar={calendar} /> : null : <StillRule />}
					<StillColumn id={column.id} calendar={calendar} style={width(i)} nav={!layout.columns.some((one) => one.id === "day")} />
				</Fragment>
			))}
		</div>
	);
}

/**
 * One column of a still layout, by the core's id: a list (Inbox over Backlog, Soon, the day's turning), the calendar, or By
 * project's list. Where no column turns the day (By project), the calendar carries the day's title and arrows (`nav`).
 */
function StillColumn({ id, calendar, style, nav }: { readonly id: LayoutColumnId; readonly calendar: RefObject<HTMLElement | null>; readonly style: CSSProperties | undefined; readonly nav: boolean }) {
	if (id === "timeline") return <CalendarColumn ref={calendar} nav={nav} />;
	return (
		<section className={`tc-stage-col is-${id}`} style={style}>
			{id === "inbox" ? <InboxLists /> : id === "soon" || id === "soonFar" || id === "soonNear" ? <ListLists list={id} /> : id === "day" ? <TurningDay /> : id === "projects" ? <ByProjectList /> : null}
		</section>
	);
}

/** The line between two of All columns' lists: no handle, nothing to drag. */
function StillRule() {
	return (
		<div className="tc-rule">
			<div className="tc-rule-strip">
				<div className="tc-divider-line" />
			</div>
		</div>
	);
}

/** The day's list as the days turn: a page a day, its header with it, the next day's page beside it past the column's own gap. */
function TurningDay() {
	const turn = useContext(DayTurnContext);
	if (!turn) return null;
	return (
		<>
			<div className="tc-day-lane">
				{turn.days.map((day) => (
					<DaySlide key={day} day={day} at={turn.at} line={turn.line} window="lane" className="tc-slide">
						<DayContext.Provider value={day}>
							<DayHead />
							<div className="tc-stage-body">
								<TaskList list="day" />
							</div>
						</DayContext.Provider>
					</DaySlide>
				))}
			</div>
			<DayNav standing={false} />
		</>
	);
}

/**
 * The share the divider set and the port's bounds, on the two columns it divides: the stylesheet draws the list's
 * width from them (`--tc-ribbon-list-width`, the one place it is worked out), the calendar taking the rest; while the
 * hand drags the divider it follows at once, else a change glides.
 */
function useListWidth(): { readonly style: CSSProperties; readonly follow: string } {
	const share = useScreen((s) => s.listShare);
	const { min, max } = useScreen((s) => s.listBounds);
	const follow = useScreen((s) => s.listFollow);
	return { style: { "--tc-ribbon-list-share": share, "--tc-ribbon-list-least": `${min}px`, "--tc-ribbon-list-most": `${max}px` } as CSSProperties, follow: follow ? " is-following" : "" };
}

/** The day list's column: half the ribbon at the stops of lists, the divider's width at the calendar, going from one to the other with the strip. */
function DayColumnBox({ at, strip, index, children }: { readonly at: RibbonAt; readonly strip: Strip; readonly index: number; readonly children: ReactNode }) {
	const { style, follow } = useListWidth();
	return (
		<StripColumn at={at} widthAt={(place) => strip.dayColumnWidth(place)} className={`tc-stage-col is-day${follow}`} style={{ ...style, ...stripIndex(index) }}>
			{children}
		</StripColumn>
	);
}

/** The day's calendar: the rest of the window beside the list, the width it has at the calendar all the way there. */
function CalendarColumn({ ref, nav }: { readonly ref: RefObject<HTMLElement | null>; readonly nav: boolean }) {
	const { style, follow } = useListWidth();
	return (
		<section ref={ref} className={`tc-stage-col is-timeline${follow}`} style={style}>
			{nav ? (
				<header className="tc-stage-head">
					<DayNav standing />
				</header>
			) : (
				<ColumnHead title={null} />
			)}
			<div className="tc-stage-body">
				<Timeline />
			</div>
		</section>
	);
}

/** The line between two columns that split the window in half: no handle, nothing to drag (the design's «Soon и Now»). */
function ColumnRule({ at, leftAt }: { readonly at: RibbonAt; readonly leftAt: (at: number) => string }) {
	return (
		<StripRule at={at} leftAt={leftAt}>
			<div className="tc-rule-strip">
				<div className="tc-divider-line" />
			</div>
		</StripRule>
	);
}

/** The divider between the day's list and its calendar, with its handle: dragged by either, it sets the list's width (F51–F53). */
function ListDivider({ at, ribbon, calendar, shift }: { readonly at: RibbonAt; readonly ribbon: RefObject<HTMLDivElement | null>; readonly calendar: RefObject<HTMLElement | null>; readonly shift: (at: number) => string }) {
	return (
		<StripRule at={at} leftAt={shift}>
			<DividerStrip ribbon={ribbon} calendar={calendar} beside={DESIGN.dividerWidth / 2} />
		</StripRule>
	);
}

/**
 * A still layout's divider (All columns): dragged, it stands where the core's rule for the layout puts it
 * (`layoutWidths`, `dividerAt`), the share saved its `layoutShareAt`; the place it is read at, from the view's left, is
 * all but the calendar and the divider's own width.
 */
function StillDivider({ ribbon, calendar }: { readonly ribbon: RefObject<HTMLDivElement | null>; readonly calendar: RefObject<HTMLElement | null> }) {
	return (
		<div className="tc-rule">
			<DividerStrip ribbon={ribbon} calendar={calendar} beside={DESIGN.dividerWidth} />
		</div>
	);
}

/**
 * A divider's strip with its line and handle, dragged by `useDivider`: the list's width read as the view less the
 * calendar and `beside` px of the divider. Its press is its own, so the ribbon under it never begins a swipe from it (#64).
 */
function DividerStrip({ ribbon, calendar, beside }: { readonly ribbon: RefObject<HTMLDivElement | null>; readonly calendar: RefObject<HTMLElement | null>; readonly beside: number }) {
	const drawn = () => {
		const widths = drawnWidths(ribbon.current, calendar.current);
		return { view: widths.view, list: widths.view - widths.calendar - beside };
	};
	const handlers = useDivider(drawn)();
	const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		event.stopPropagation();
		handlers.onPointerDown?.(event);
	};
	return (
		<div className="tc-rule-strip is-divider" {...handlers} onPointerDown={onPointerDown}>
			<div className="tc-divider-line" />
			<span className="tc-divider-handle" role="separator" aria-orientation="vertical" aria-label="Resize columns" />
		</div>
	);
}

/** A day's title (F41): a tap goes back to today (F42). On a turning page, the page's day; over the calendar (By project), the shown day's. */
function DayTitle() {
	const title = useData((d) => d.lists.day.title);
	const api = useScreenApi();
	return (
		<button type="button" className="tc-btn tc-day-title" aria-label="Back to today" onClick={() => api.getState().backToToday()}>
			{title}
		</button>
	);
}

/**
 * The day's arrows either side of its title (F41, the design's «Колонка дня»): a day back and on. Over the day's turning
 * pages they stand still, the shown day's title drawn unseen between them for its width, so a quick second tap finds the
 * same arrow (F46); over the calendar (By project, Decision 149) the title itself stands between them.
 */
function DayNav({ standing }: { readonly standing: boolean }) {
	const api = useScreenApi();
	const title = useScreen((s) => s.shown.lists.day.title);
	return (
		<div className={`tc-day-nav${standing ? " is-standing" : ""}`} style={charsOf(title)}>
			<button type="button" className="tc-btn is-icon is-quiet tc-arrow" aria-label="Previous day" onClick={() => api.getState().turnDay(-1)}>
				<Icon name="chevronLeft" />
			</button>
			{standing ? (
				<div className="tc-head-title">
					<DayTitle />
				</div>
			) : (
				<span className="tc-day-nav-title" aria-hidden="true">
					{title}
				</span>
			)}
			<button type="button" className="tc-btn is-icon is-quiet tc-arrow" aria-label="Next day" onClick={() => api.getState().turnDay(1)}>
				<Icon name="chevronRight" />
			</button>
		</div>
	);
}

/** A project note's block (F278–F280, the design's D5): its project's tasks by project, no calendar beside them, as tall as its cards (the stylesheet's `.tc-note-rows`). */
function NoteBlock() {
	return (
		<div className="tc-note-rows">
			<ByProjectList whole />
		</div>
	);
}

const ListColumn = memo(function ListColumn({ list, share, index = null }: { readonly list: ShownList; readonly share: number; readonly index?: number | null }) {
	return (
		<ColumnBox className={`is-${list}`} share={share} index={index}>
			<ListLists list={list} />
		</ColumnBox>
	);
});

/** A list under its column's title. */
function ListLists({ list }: { readonly list: ShownList }) {
	const title = useData((d) => d.lists[list].title);
	return (
		<>
			<ColumnHead title={title} list={list} />
			<div className="tc-stage-body">
				<TaskList list={list} />
			</div>
		</>
	);
}

/**
 * The ribbon's first column (the design's «Inbox над Backlog»): Inbox over Backlog, half and half, each list scrolling by
 * itself; Backlog's half stands under a line with the same head as every column.
 */
const InboxColumn = memo(function InboxColumn({ share, index }: { readonly share: number; readonly index: number }) {
	return (
		<ColumnBox className="is-inbox" share={share} index={index}>
			<InboxLists />
		</ColumnBox>
	);
});

function InboxLists() {
	const inbox = useData((d) => d.lists.inbox.title);
	const backlog = useData((d) => d.lists.backlog.title);
	return (
		<>
			<ColumnHead title={inbox} list="inbox" />
			<div className="tc-stage-body is-inbox-half">
				<TaskList list="inbox" />
			</div>
			<div className="tc-backlog">
				<ColumnHead title={backlog} list="backlog" />
				<div className="tc-stage-body">
					<TaskList list="backlog" />
				</div>
			</div>
		</>
	);
}

/** A strip column's place on the strip, for the stylesheet: the column at the window's left edge makes the folder button its room by it. */
const stripIndex = (index: number | null): CSSProperties => (index === null ? {} : ({ [PROPERTY.stripColumn]: String(index) } as CSSProperties));

/** A column of the strip, `share` percent of it, at `index` on the strip (Done, left of it, at -1). */
function ColumnBox({ className, share, index, children = null }: { readonly className: string; readonly share: number; readonly index: number | null; readonly children?: ReactNode }) {
	return (
		<section className={`tc-stage-col ${className}`} style={{ width: `${share}%`, ...stripIndex(index) } as CSSProperties}>
			{children}
		</section>
	);
}

/** How many characters a day's title has, for the stylesheet: it sizes the title by them where its room is narrow (#172). */
const charsOf = (title: string): CSSProperties => ({ [PROPERTY.titleChars]: String(title.length) }) as CSSProperties;

/** A turning page's head: its day's title. */
function DayHead() {
	const title = useData((d) => d.lists.day.title);
	return <ColumnHead title={<DayTitle />} list="day" style={charsOf(title)} />;
}

function ColumnHead({ title, list = null, style }: { readonly title: ReactNode; readonly list?: ShownList | null; readonly style?: CSSProperties }) {
	return <header className="tc-stage-head" style={style}>{title === null ? null : list === null ? <div className="tc-head-title">{title}</div> : <ColumnTitle list={list}>{title}</ColumnTitle>}</header>;
}

/** A list's column title: a card let go on it goes into the list (F159), the title lit while it is over it. */
function ColumnTitle({ list, children }: { readonly list: ShownList; readonly children: ReactNode }) {
	const day = useContext(DayContext);
	const away = useScreen((s) => day !== null && day !== s.dayOffset);
	const { ref, hot } = useTitleTarget(list, day, away);
	return (
		<div ref={ref} className={`tc-head-title${hot ? " is-hot" : ""}`}>
			{children}
		</div>
	);
}

