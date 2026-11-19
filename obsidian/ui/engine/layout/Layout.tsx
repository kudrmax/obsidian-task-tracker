import { type CSSProperties, memo, type ReactNode, useRef } from "react";
import { useDivider } from "../gestures/Divider";
import { RibbonFrame, useRibbon } from "../gestures/Ribbon";
import type { ListId } from "../port";
import { DayContext, useData, useScreen, useScreenApi } from "../store";
import { useHost } from "../view/host";
import { Icon } from "../view/Icon";
import { PlusButton } from "../view/QuickAdd";
import { DaySlides } from "../view/Slide";
import { TaskList } from "../view/TaskList";
import { TaskMenu } from "../view/TaskMenu";
import { Timeline } from "../view/Timeline";

/**
 * Where a screen is mounted: Obsidian's leaf (the main screen, a pop-out), a note's block, or the stand's steps alone:
 * one column (a list and drag, nothing else on screen), then two columns side by side (drag between them), then Soon,
 * the day's list and the day's calendar side by side (drag onto and off the calendar).
 */
export type Place = "leaf" | "note" | "column" | "twoColumns" | "calendar";

/**
 * Where things stand (spec, «The owners»): the place's columns. The only module that reads the place. A leaf shows the
 * ribbon (docs/plugin/screen.md, «Лента колонок»): a window two columns wide over Inbox (over Backlog), Soon, the day's
 * list and the day's calendar; a note's block shows one list. Sizes are CSS: the ribbon hands the stylesheet where its
 * strip stands and the divider's share (`RibbonFrame`), and the columns lay themselves out. At Inbox and at Soon the two
 * columns split the window in half; the divider sets the day list against the calendar at the calendar only (CLAUDE.md,
 * «Behaviours Max had to ask for twice»).
 */
export const Layout = memo(function Layout({ place }: { readonly place: Place }) {
	if (place === "column" || place === "twoColumns" || place === "calendar")
		return (
			<>
				{place === "column" ? <NoteColumn /> : place === "twoColumns" ? <TwoColumns /> : <CalendarColumns />}
				<PlusButton />
				<TaskMenu />
			</>
		);
	return (
		<>
			{place === "leaf" ? <RibbonColumns /> : <NoteColumn />}
			<Capsule />
			<PlusButton />
			<TaskMenu />
		</>
	);
});

/**
 * The ribbon's strip, left to right: Inbox over Backlog, a rule, Soon, a rule, the day's list, the divider, the day's
 * calendar. The titles ride with their columns; the day's title and its arrows stand while the day slides under them.
 */
function RibbonColumns() {
	const ribbon = useRef<HTMLDivElement>(null);
	const { win, haptics } = useHost();
	const motion = useRibbon(ribbon, win);
	const divider = useDivider(motion.share, () => ribbon.current?.clientWidth ?? 0, () => haptics.tap());
	return (
		<RibbonFrame motion={motion} ribbon={ribbon}>
			<InboxColumn />
			<Rule />
			<ListColumn list="soon" />
			<Rule />
			<ColumnBox className="is-day">
				<ColumnHead title={<DayNav />} />
				<div className="tc-stage-body tc-day-window">
					<DaySlides className="tc-day-slide">{(still) => <ContextList list="day" still={still} />}</DaySlides>
				</div>
			</ColumnBox>
			<div className="tc-divider is-ribbon" data-own-swipe="" {...divider()}>
				<div className="tc-divider-line" />
				<span className="tc-divider-handle" role="separator" aria-orientation="vertical" aria-label="Resize columns" />
			</div>
			<ColumnBox className="is-timeline">
				<ColumnHead title={null} />
				<div className="tc-stage-body">
					<Timeline />
				</div>
			</ColumnBox>
		</RibbonFrame>
	);
}

/** A fixed line between two columns of the strip. */
function Rule() {
	return (
		<div className="tc-divider is-fixed">
			<div className="tc-divider-line" />
		</div>
	);
}

/** Inbox over Backlog: one column halved, Backlog under its own title, each half scrolling by itself (F27). */
function InboxColumn() {
	const inbox = useData((d) => d.lists.inbox.title);
	const backlog = useData((d) => d.lists.backlog.title);
	return (
		<ColumnBox className="is-inbox">
			<ColumnHead title={inbox} />
			<div className="tc-stage-body tc-panes">
				<div className="tc-pane is-inbox">
					<ContextList list="inbox" />
				</div>
				<div className="tc-pane is-backlog">
					<div className="tc-pane-head">
						<div className="tc-head-title">{backlog}</div>
					</div>
					<ContextList list="backlog" />
				</div>
			</div>
		</ColumnBox>
	);
}

/** A list drawn for the screen's context: another context mounts it anew, in place, no row flying (F23). */
function ContextList({ list, still = false }: { readonly list: ListId; readonly still?: boolean }) {
	const context = useScreen((s) => s.contextSeq);
	return <TaskList key={context} list={list} still={still} />;
}

/**
 * The day's title between its arrows (F41–F43): an arrow turns the day one back or on, a tap on the title goes back to
 * today, each as the day's slide (`turnDay`, `toToday`); while a finger draws the next day in, the title names whichever
 * stands nearer.
 */
function DayNav() {
	const api = useScreenApi();
	const named = useScreen((s) => s.titleDay);
	return (
		<div className="tc-head tc-day-nav">
			<button type="button" className="tc-btn is-icon is-quiet tc-arrow" aria-label="Previous day" onClick={() => api.getState().turnDay(-1)}>
				<Icon name="chevronLeft" />
			</button>
			<DayContext.Provider value={named}>
				<DayTitle onTap={() => api.getState().toToday()} />
			</DayContext.Provider>
			<button type="button" className="tc-btn is-icon is-quiet tc-arrow" aria-label="Next day" onClick={() => api.getState().turnDay(1)}>
				<Icon name="chevronRight" />
			</button>
		</div>
	);
}

function DayTitle({ onTap }: { readonly onTap: () => void }) {
	const title = useData((d) => d.day.title);
	return (
		<button type="button" className="tc-btn is-text is-plain tc-head-title tc-day-title" aria-label="Back to today" onClick={onTap}>
			{title}
		</button>
	);
}

/** The capsule opposite the plus: Undo takes the last action back, dim while there is none (F267); «⋯» comes with its menu. */
function Capsule() {
	const api = useScreenApi();
	const canUndo = useScreen((s) => s.read.canUndo);
	return (
		<div className="tc-capsule">
			<button type="button" className={`tc-btn is-icon is-plain tc-undo${canUndo ? "" : " is-off"}`} aria-label="Undo" onClick={() => api.getState().undo()}>
				<Icon name="undo" />
			</button>
			<button type="button" className="tc-btn is-icon is-plain tc-more-open is-off" aria-label="More" disabled>
				<Icon name="more" />
			</button>
		</div>
	);
}

function NoteColumn() {
	return (
		<div className="tc-note-column">
			<ListColumn list="inbox" share={WHOLE} />
		</div>
	);
}

/** A note's one column takes the whole block. */
const WHOLE = 100;
/** Two columns standing still side by side split the room in half. */
const HALF = 50;
/** Three columns standing still share the room in three. */
const THIRD = 100 / 3;

function TwoColumns() {
	return (
		<div className="tc-note-column">
			<ListColumn list="inbox" share={HALF} />
			<ListColumn list="soon" share={HALF} />
		</div>
	);
}

function CalendarColumns() {
	return (
		<div className="tc-note-column">
			<ListColumn list="soon" share={THIRD} />
			<ListColumn list="day" share={THIRD} />
			<ColumnBox className="is-timeline" share={THIRD}>
				<ColumnHead title={null} />
				<div className="tc-stage-body">
					<Timeline />
				</div>
			</ColumnBox>
		</div>
	);
}

const ListColumn = memo(function ListColumn({ list, share }: { readonly list: ListId; readonly share?: number }) {
	const title = useData((d) => d.lists[list].title);
	return (
		<ColumnBox className={`is-${list}`} share={share}>
			<ColumnHead title={title} />
			<div className="tc-stage-body">
				<ContextList list={list} />
			</div>
		</ColumnBox>
	);
});

/** A column: on the ribbon its width is the stylesheet's (by its class); standing still beside others, its `share` of the room. */
function ColumnBox({ className, share, children }: { readonly className: string; readonly share?: number; readonly children: ReactNode }) {
	return (
		<section className={`tc-stage-col ${className}`} style={share === undefined ? undefined : ({ width: `${share}%` } as CSSProperties)}>
			{children}
		</section>
	);
}

/** A column's title row: a list's name, or the day's title with its arrows. */
function ColumnHead({ title }: { readonly title: ReactNode }) {
	return <header className="tc-stage-head">{typeof title === "string" ? <div className="tc-head-title">{title}</div> : title}</header>;
}


