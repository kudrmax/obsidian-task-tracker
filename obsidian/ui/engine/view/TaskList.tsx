import { defaultRangeExtractor, type Range, useVirtualizer } from "@tanstack/react-virtual";
import { type CSSProperties, memo, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DESIGN, PROPERTY } from "../../shared/design";
import { PLUS, SortableList, SortableRow } from "../drag/rows";
import { useListTarget } from "../drag/targets";
import { closedHead, descendantsOf, foldedUnder, type Subtree } from "../drag/tree";
import { pressedIn, useMenuFrom, useSectionMenuFrom } from "../layers/Layers";
import { ROW_PX, useDrawnBox } from "../layout/columns";
import { useRules } from "../rules";
import type { EntryField as Field, Row, SectionRow, ShownList } from "../port";
import { DayContext, useData, useScreen, useScreenApi } from "../store";
import { Card } from "./Card";
import { MovingRow, MovingRows, useDrawnInPlace } from "./MovingRow";
import { NameInPlace, ObsidianEditor } from "./ObsidianEditor";
import { useHost } from "./host";
import { EntryField } from "./QuickAdd";
import { NO_HOLD, scrollHold } from "./scrollHold";

/**
 * The one list component (spec, «Long lists»): a list scrolls natively in its own room and mounts only the rows in sight,
 * as TanStack Virtual's dynamic list draws them (the rows in flow inside one block translated to the first one's start,
 * each measured; a carried card's row kept mounted; one row past each edge, TanStack Virtual's default overscan: every row
 * mounted is a target dnd-kit measures as a card lifts and crosses, Decision 182). Every task's id stays in the list's `SortableContext`, mounted or not (stage 0, second round); every row
 * is a `MovingRow`. A task the store asks to reveal is scrolled into sight by the virtualizer's `scrollToIndex`. The
 * screen's context is the list's React key (spec, principle 3): another project mounts the list anew, drawn in place, its
 * rows coming in without motion and its scroll at the top.
 */
/** The top of a scrolled list fades over half a card (`--tc-scroll-fade`): a card brought into sight stands under it. */
const SCROLL_FADE = DESIGN.cardHeight / 2;

export const TaskList = memo(function TaskList({ list }: { readonly list: ShownList }) {
	const context = useScreen((s) => s.contextSeq);
	useDrawnInPlace(context);
	return <ContextList key={context} list={list} context={context} />;
});

const ContextList = memo(function ContextList({ list, context }: { readonly list: ShownList; readonly context: number }) {
	const api = useScreenApi();
	const allRows = useData((d) => d.lists[list].rows);
	const plate = useData((d) => d.lists[list].plate);
	const readRows = useData((d) => d.lists[list].rows, true);
	const lifted = useScreen((s) => s.lifted);
	const liftedDepth = useScreen((s) => s.liftedDepth);
	const rules = useRules();
	const subtree = useCallback((levels: readonly (number | null)[], at: number) => rules.subtreeEnd(levels, at), [rules]);
	/** A carried task's subtasks fold away under it while it is carried (dnd-kit's «Sortable tree»): they travel with it. */
	const listed = useMemo(() => foldedUnder(subtree, allRows, lifted), [subtree, allRows, lifted]);
	const plusAt = useScreen((s) => s.plusAt);
	const rows = listed;
	/** The rows with the carried plus among them, as a row of this list while it is over it. */
	const withPlus = useMemo((): readonly Drawn[] => {
		if (!plusAt) return rows;
		const { into: where, index } = plusAt;
		if (where !== list) return rows;
		const slot: Drawn = { kind: "plus", id: PLUS };
		return [...rows.slice(0, index), slot, ...rows.slice(index)];
	}, [rows, plusAt, list]);
	/** A day's list (the one drawn in a day, `DayContext`) draws the field only for its own day: the day sliding out keeps none. */
	const day = useContext(DayContext);
	/**
	 * Another day's page is a region of its own: a task shown on today's page and on the next day's at once (in Now, due
	 * tomorrow) is two rows, never one layout id that Motion would draw on one page only (#166). Today's page keeps
	 * the lists' ids, so a task moved between a list and today glides there.
	 */
	const region = (context: number): number | string => (day === null || day === 0 ? context : `${context}@${day}`);
	const entry = useScreen((s) => (s.entry && !s.entry.stack && !s.entry.full && (day === null || day === s.entry.at.dayOffset) ? s.entry : null));
	const entrySeq = useScreen((s) => s.entrySeq);
	/** The rows drawn: the list's, with the new task's field standing in its slot when it is in this list. */
	const naming = useScreen((s) => s.namingSection);
	const drawn = useMemo(() => withEntry(withNaming(subtree, withPlus, naming), list, entry), [subtree, withPlus, naming, list, entry]);
	const fresh = useScreen((s) => s.fresh);
	const gone = useScreen((s) => s.gone);
	const reveal = useScreen((s) => s.reveal);
	const order = useMemo(() => readRows.map((row) => row.id).join(" "), [readRows]);
	/** Every row is in the sortable list: headers move aside like cards; a card goes after a header into its section. */
	const ids = useMemo(() => withPlus.map((row) => row.id), [withPlus]);
	const sections = useMemo(() => new Set(withPlus.flatMap((row) => (row.kind === "section" ? [row.id] : []))), [withPlus]);
	/** The header of the section nothing is put in (Decide later), always the last. */
	const closed = useMemo(() => closedHead(withPlus), [withPlus]);
	const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
	/** A day's page beside the shown one (the day turn draws them ahead) is no place to drop on: its target stands apart. */
	const away = useScreen((s) => (day !== null && day !== s.dayOffset ? day : null));
	const target = useListTarget(list, ids, away);
	const setRoom = useCallback(
		(element: HTMLDivElement | null) => {
			setScroller(element);
			target(element);
		},
		[target],
	);
	/**
	 * While a card is carried, its own row stays mounted however far the list scrolls under it (TanStack Virtual's
	 * `rangeExtractor`): dnd-kit carries it by that row. The rows from it to those in sight are mounted with it, so the rows
	 * still stand in one flow.
	 */
	const liftedAt = useMemo(() => (lifted === null ? -1 : drawn.findIndex((row) => row.id === lifted)), [drawn, lifted]);
	const rangeExtractor = useCallback(
		(range: Range) => {
			const inSight = defaultRangeExtractor(range);
			if (liftedAt < 0 || inSight.length === 0 || inSight.includes(liftedAt)) return inSight;
			const from = Math.min(liftedAt, inSight[0]);
			const to = Math.max(liftedAt, inSight[inSight.length - 1]);
			return Array.from({ length: to - from + 1 }, (_, i) => from + i);
		},
		[liftedAt],
	);
	/** The list's foot, the room under the screen's foot controls and their fade: a card brought into sight stands above it. */
	const foot = useRef<HTMLDivElement | null>(null);
	const footRoom = useDrawnBox(foot)?.height ?? 0;
	const virtualizer = useVirtualizer({
		rangeExtractor,
		count: drawn.length,
		getScrollElement: () => scroller,
		estimateSize: useCallback(() => ROW_PX, []),
		getItemKey: useCallback((i: number) => drawn[i]?.id ?? i, [drawn]),
		scrollPaddingStart: SCROLL_FADE,
		scrollPaddingEnd: footRoom,
	});

	/** A field just opened (or the next one after Enter) is brought into sight. */
	useEffect(() => {
		const at = drawn.findIndex((row) => row.kind === "entry");
		if (at >= 0) virtualizer.scrollToIndex(at, { align: "auto" });
		// Once per field opened: the rows it looks in are those drawn then.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [entrySeq]);

	/** A task sent to New section is brought into sight at the list's end with the name's field over it. */
	useEffect(() => {
		const at = drawn.findIndex((row) => row.kind === "naming");
		if (at >= 0) virtualizer.scrollToIndex(Math.min(at + 1, drawn.length - 1), { align: "auto" });
		// Once per task sent: the rows it looks in are those drawn then.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [naming]);

	/** Before the screen is painted, so a menu opening over the card finds it where it is shown. */
	useLayoutEffect(() => {
		if (!reveal) return;
		const at = rows.findIndex((row) => row.id === reveal.id);
		if (at >= 0) virtualizer.scrollToIndex(at, { align: "auto" });
		// The reveal is asked once per `seq`; the rows it looks in are those drawn then.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [reveal?.seq]);

	const items = virtualizer.getVirtualItems();
	/** The field's height as drawn: its Notes line grows as it is typed, and the field is kept in sight above the foot as it grows (#131). */
	const entryAt = drawn.findIndex((row) => row.kind === "entry");
	const entrySize = items.find((item) => item.index === entryAt)?.size ?? null;
	const keptField = useRef<{ readonly at: number; readonly seq: number; readonly size: number } | null>(null);
	useEffect(() => {
		if (entrySize === null) {
			if (entryAt < 0) keptField.current = null;
			return;
		}
		/**
		 * A field just opened is brought into sight again once drawn at its own height, which the first reveal only guessed,
		 * and once the task written by Enter takes its row over it, pushing the next field down (#170).
		 */
		const kept = keptField.current;
		if (kept === null || kept.at !== entryAt || kept.seq !== entrySeq || kept.size !== entrySize) virtualizer.scrollToIndex(entryAt, { align: "auto" });
		keptField.current = { at: entryAt, seq: entrySeq, size: entrySize };
		// Only when a field is first drawn, moves to another row, grows or shrinks: a scroll of the list, the field out of it and back, leaves it where Max put it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [entrySize, entrySeq, entryAt]);
	/**
	 * The field closed, or went on to the next task after Enter: the room its long Notes line took is no longer there, and
	 * the list glides back to its own end, giving up the room held under it (`scrollHold`), so it never stands looking empty
	 * (#169). A list that goes on under the field only keeps the task written in sight.
	 */
	const lastEntryAt = useRef(-1);
	useEffect(() => {
		const was = lastEntryAt.current;
		lastEntryAt.current = entryAt;
		if (was < 0 || drawn.length === 0) return;
		const end = Math.max(0, virtualizer.getTotalSize() + footRoom - (virtualizer.scrollRect?.height ?? 0));
		if ((virtualizer.scrollOffset ?? 0) > end) virtualizer.scrollToOffset(end, { behavior: "smooth" });
		else if (entryAt < 0) virtualizer.scrollToIndex(Math.min(was, drawn.length - 1), { align: "auto" });
		// Only as the field closes or moves on.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [entryAt]);
	/** The room held under the rows (F66), kept from the last draw as React keeps information from previous renders. */
	const [held, setHeld] = useState(NO_HOLD);
	const view = (virtualizer.scrollRect?.height ?? Number.POSITIVE_INFINITY) - footRoom;
	const hold = scrollHold(held, virtualizer.getTotalSize(), virtualizer.scrollOffset ?? 0, view);
	if (hold !== held) setHeld(hold);
	const height = Math.max(hold.total, hold.floor);
	/** Its cards show Select tasks' circle (the port's, F135): a list's, not Done's. */
	const pickable = useMemo(() => rules.listDoes(list).pick, [rules, list]);
	/** Whether the pointer that pressed last was a mouse: the phone has no double click. */
	const mouse = useRef(false);
	return (
		<div
			className={`tc-list${pickable ? " is-pickable" : ""}`}
			ref={setRoom}
			data-list={list}
			onPointerDown={(event) => void (mouse.current = event.pointerType === "mouse")}
			/**
			 * A mouse's double click on the list's free room, between or under the cards, opens a new task at its end (F67); the
			 * room above a section's header, where the port puts it there (#57); a card, a header or a field keeps its own.
			 */
			onDoubleClick={(event) => {
				const target = event.target as Element;
				if (!mouse.current || target.closest(".tc-drag-source, .tc-group-head, .tc-quick-row")) return;
				const above = target.closest<HTMLElement>(".tc-section-gap")?.dataset.section;
				if (above === undefined) api.getState().openAtEnd(list);
				else api.getState().openAbove(list, above);
			}}
		>
			{plate !== null && (drawn[0]?.id ?? null) === closed ? (
				/** A filtered list with nothing in it says so (F64); a tap types a new task at its end. */
				<div className="tc-group-empty" role="button" onClick={() => api.getState().openAtEnd(list)}>
					{plate}
				</div>
			) : null}
			<div className="tc-list-items" style={{ height }}>
				<div className="tc-list-block" style={{ transform: `translateY(${items[0]?.start ?? 0}px)` }}>
					<SortableList list={list} ids={ids} sections={sections} closed={closed}>
						<MovingRows gone={gone}>
							{items.map((item) => {
								const row = drawn[item.index];
								return (
									<MovingRow key={row.id} id={row.id} context={region(context)} index={item.index} measure={virtualizer.measureElement} order={order} carried={row.kind === "plus" || row.id === lifted} fresh={fresh.has(row.id)} className="tc-list-item">
										{row.kind === "plus" ? (
											<SortableRow id={row.id} gap>
												<div className="tc-card" style={{ [PROPERTY.level]: String(liftedDepth ?? 0) } as CSSProperties} />
											</SortableRow>
										) : row.kind === "naming" ? (
											<NewSectionName />
										) : row.kind === "entry" ? (
											<EntryField key={entrySeq} depth={row.depth} />
										) : (
											<RowFace list={list} row={row.kind === "task" && row.id === lifted && liftedDepth !== null ? { ...row, depth: liftedDepth } : row} />
										)}
									</MovingRow>
								);
							})}
						</MovingRows>
					</SortableList>
				</div>
			</div>
			<div className="tc-list-foot" ref={foot} />
		</div>
	);
});

/** A row's face: a section's header, or a task's card as a drag source that opens its menu when tapped. */
const RowFace = memo(function RowFace({ list, row }: { readonly list: ShownList; readonly row: Row }) {
	const api = useScreenApi();
	const openMenuFrom = useMenuFrom();
	const { haptics } = useHost();
	/** Whether its cards are carried (the port's): Done's are tapped for their menu only (F257). */
	const rules = useRules();
	const carried = useMemo(() => rules.listDoes(list).carry, [rules, list]);
	const fold = useCallback(() => {
		haptics.tap();
		api.getState().fold(row.id);
	}, [api, haptics, row.id]);
	if (row.kind === "section") return <SectionHead row={row} />;
	return (
		<SortableRow
			id={row.id}
			lifts={carried}
			onTap={(target, held, keys = NO_KEYS) => {
				const card = pressedIn(target, "[data-id]");
				if (!api.getState().tapPick(row.id, list, keys, { element: card, look: null })) openMenuFrom(row.id, "list", card, null, !held);
			}}
		>
			<Card id={row.id} depth={row.depth} onFold={fold} />
		</SortableRow>
	);
});

/**
 * A section's header (F58, F62): a tap opens its menu (No section's opens none); while renamed, its name's field stands in
 * its place at its height, so nothing under it moves (the design's «Меню заголовка», `view="rename"`).
 */
function SectionHead({ row }: { readonly row: SectionRow }) {
	const { list } = row;
	const api = useScreenApi();
	const openSectionMenu = useSectionMenuFrom();
	const renaming = useScreen((s) => s.sectionField?.row === row.id);
	if (renaming)
		return (
			<div className="tc-group-slot is-rename">
				<ObsidianEditor text={row.title} className="tc-quick-field tc-title-field is-section tc-section-name" placeholder="Section name" onEnter={(text) => api.getState().endSectionName("enter", text)} onEscape={() => api.getState().endSectionName("escape", "")} onLeave={(_, text) => api.getState().endSectionName("blur", text())} />
			</div>
		);
	/** The room above the header is the list's free room, out of the header's press (#57): only the header itself opens its menu. */
	return (
		<>
		<div className="tc-section-gap" data-section={row.section} />
		<SortableRow id={row.id} lifts={row.reorder} onTap={row.menu ? (target) => openSectionMenu(list, row.id, pressedIn(target, ".tc-group-head")) : undefined}>
			<div className={`tc-group-head${row.ungrouped ? " is-ungrouped" : ""}`}>
				<span className="tc-group-name">{row.title}</span>
			</div>
			{row.plate === null ? null : (
				/** An empty part of By project says so under its header (F233); a tap types a new task in it. */
				<div className="tc-group-empty" role="button" onClick={(event) => {
					event.stopPropagation();
					api.getState().openEntry({ list, before: null, section: row.id, dayOffset: api.getState().dayOffset });
				}}>
					{row.plate}
				</div>
			)}
		</SortableRow>
		</>
	);
}

/** A row of the list as drawn: the list's own, the new task's field, the carried plus, or a new section's name over the task sent to it. */
type Drawn = Row | { readonly kind: "entry"; readonly id: string; readonly depth: number } | { readonly kind: "plus"; readonly id: string } | { readonly kind: "naming"; readonly id: string };

/**
 * The task sent to New section from its menu (`naming`), with its subtasks, waiting at the list's end under the new
 * section's name field (the design's «Поле имени»), above the section nothing is put in, which goes while the task was all
 * it held; the rows as they are in a list that doesn't hold it.
 */
function withNaming(subtree: Subtree, all: readonly Drawn[], naming: string | null): readonly Drawn[] {
	if (naming === null || !all.some((row) => row.id === naming)) return all;
	const under = descendantsOf(subtree, all.filter((row): row is Row => row.kind === "task" || row.kind === "section"), naming);
	const goes = (row: Drawn) => row.id === naming || under.has(row.id);
	const stay = all.filter((row) => !goes(row));
	const head = stay.findIndex((row) => row.id === closedHead(all));
	const end = head < 0 ? stay.length : head;
	const last = stay.slice(end);
	return [...stay.slice(0, end), { kind: "naming", id: NAMING }, ...all.filter(goes), ...(last.length > 1 ? last : [])];
}

/** The row of a new section's name. */
const NAMING = "naming";

/**
 * A new section's name typed where its header will stand (the design's «Поле имени»): a capsule ringed in the accent,
 * «Section name» while empty, the caret in it. Enter or a tap elsewhere ends it with the name, Escape with none; once.
 */
function NewSectionName() {
	const api = useScreenApi();
	return (
		<div className="tc-new-section">
			<NameInPlace placeholder="Section name" leaveKeeps onEnd={(name) => api.getState().endNewSection(name)} />
		</div>
	);
}

/** A touch's tap: no keys held. */
const NO_KEYS = { mod: false, shift: false } as const;

/**
 * The list's rows with the field put in its slot: before the drawn row the port places it at (`Destination.row`, the
 * core's place), at the end without one; a rename's in its card's place, the card hidden wherever the field stands
 * (moved by the bar's place). Its level is the port's.
 */
function withEntry(all: readonly Drawn[], list: ShownList, field: Field | null): readonly Drawn[] {
	if (!field) return all;
	const entry = field.at;
	const { list: where } = entry;
	const renamed = field.renaming;
	const here = where === list && entry.at === undefined;
	const slot: Drawn = { kind: "entry", id: "entry", depth: entry.depth ?? 0 };
	if (here && renamed !== null && entry.row === renamed) {
		const own = all.findIndex((row) => row.id === renamed);
		if (own >= 0) return [...all.slice(0, own), slot, ...all.slice(own + 1)];
	}
	const rows = renamed === null || !all.some((row) => row.id === renamed) ? all : all.filter((row) => row.id !== renamed);
	if (!here) return rows;
	const before = entry.row === null || entry.row === undefined ? -1 : rows.findIndex((row) => row.id === entry.row);
	const at = before < 0 ? rows.length : before;
	return [...rows.slice(0, at), slot, ...rows.slice(at)];
}

/**
 * A long list that only reads (the search's finds, F252): the same TanStack Virtual dynamic list as `TaskList` (spec,
 * «Long lists»), rows in flow translated to the first one's start, each measured; the row `reveal` is brought into sight
 * by the virtualizer's `scrollToIndex` (spec, «Scroll»), as the arrows walk to it.
 */
export function ReadingList({ count, keyOf, reveal, className, children }: { readonly count: number; readonly keyOf: (index: number) => string; readonly reveal: number | null; readonly className: string; readonly children: (index: number) => ReactNode }) {
	const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
	const virtualizer = useVirtualizer({ count, getScrollElement: () => scroller, estimateSize: useCallback(() => ROW_PX, []), getItemKey: keyOf });
	useEffect(() => {
		if (reveal !== null && reveal < count) virtualizer.scrollToIndex(reveal, { align: "auto" });
	}, [reveal, count, virtualizer]);
	const items = virtualizer.getVirtualItems();
	return (
		<div ref={setScroller} className={className}>
			<div className="tc-list-items" style={{ height: virtualizer.getTotalSize() }}>
				<div className="tc-list-block" style={{ transform: `translateY(${items[0]?.start ?? 0}px)` }}>
					{items.map((item) => (
						<div key={item.key} ref={virtualizer.measureElement} data-index={item.index} className="tc-list-item">
							{children(item.index)}
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
