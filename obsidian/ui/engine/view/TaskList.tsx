import { defaultRangeExtractor, type Range, useVirtualizer } from "@tanstack/react-virtual";
import { type CSSProperties, memo, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PROPERTY } from "../../shared/design";
import { PLUS, SortableList, SortableRow, useListTarget } from "../drag/Drag";
import { descendantsOf } from "../drag/tree";
import { pressedIn, useMenuFrom, useOriginSetter, useSectionMenuFrom } from "../layers/Layers";
import { ROW_PX } from "../layout/columns";
import type { EntryField as Field, ListId, Row, SectionRow, ShownList } from "../port";
import { DayContext, useData, useScreen, useScreenApi } from "../store";
import { Card } from "./Card";
import { MovingRow, MovingRows } from "./MovingRow";
import { ObsidianEditor } from "./ObsidianEditor";
import { useHost } from "./host";
import { EntryField } from "./QuickAdd";
import { NO_HOLD, scrollHold } from "./scrollHold";

/** Rows drawn past each edge of the list's room. */
const OVERSCAN = 6;

/**
 * The one list component (spec, «Long lists»): a list scrolls natively in its own room and mounts only the rows in sight,
 * as TanStack Virtual's dynamic list draws them (the rows in flow inside one block translated to the first one's start,
 * each measured; a carried card's row kept mounted). Every task's id stays in the list's `SortableContext`, mounted or not (stage 0, second round); every row
 * is a `MovingRow`. A task the store asks to reveal is scrolled into sight by the virtualizer's `scrollToIndex`. The
 * screen's context is the list's React key (spec, principle 3): another project mounts the list anew, drawn in place, its
 * rows coming in without motion and its scroll at the top.
 */
export const TaskList = memo(function TaskList({ list }: { readonly list: ShownList }) {
	const context = useScreen((s) => s.contextSeq);
	return <ContextList key={context} list={list} context={context} />;
});

const ContextList = memo(function ContextList({ list, context }: { readonly list: ShownList; readonly context: number }) {
	const api = useScreenApi();
	const allRows = useData((d) => d.lists[list].rows);
	const plate = useData((d) => d.lists[list].plate);
	const readRows = useData((d) => d.lists[list].rows, true);
	const lifted = useScreen((s) => s.lifted);
	const liftedDepth = useScreen((s) => s.liftedDepth);
	/** A carried task's subtasks fold away under it while it is carried (dnd-kit's «Sortable tree»): they travel with it. */
	const listed = useMemo(() => {
		if (lifted === null) return allRows;
		const under = descendantsOf(allRows, lifted);
		return under.size === 0 ? allRows : allRows.filter((row) => !under.has(row.id));
	}, [allRows, lifted]);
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
	/** A day's list draws the field only for its own day: the day sliding out keeps none. */
	const day = useContext(DayContext);
	const entry = useScreen((s) => (s.entry && !s.entry.stack && !s.entry.full && (list !== "day" || day === null || day === s.entry.at.dayOffset) ? s.entry : null));
	const entrySeq = useScreen((s) => s.entrySeq);
	/** The rows drawn: the list's, with the new task's field standing in its slot when it is in this list. */
	const naming = useScreen((s) => s.namingSection);
	const drawn = useMemo(() => withEntry(withNaming(withPlus, naming), list, entry), [withPlus, naming, list, entry]);
	const fresh = useScreen((s) => s.fresh);
	const gone = useScreen((s) => s.gone);
	const reveal = useScreen((s) => s.reveal);
	const order = useMemo(() => readRows.map((row) => row.id).join(" "), [readRows]);
	/** Every row is in the sortable list: headers move aside like cards; a card goes after a header into its section. */
	const ids = useMemo(() => withPlus.map((row) => row.id), [withPlus]);
	const sections = useMemo(() => new Set(withPlus.flatMap((row) => (row.kind === "section" ? [row.id] : []))), [withPlus]);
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
	const virtualizer = useVirtualizer({
		rangeExtractor,
		count: drawn.length,
		getScrollElement: () => scroller,
		estimateSize: useCallback(() => ROW_PX, []),
		getItemKey: useCallback((i: number) => drawn[i]?.id ?? i, [drawn]),
		overscan: OVERSCAN,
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

	/**
	 * Before the screen is painted, so a menu opening over the card finds it where it is shown. In the list's middle: the
	 * nearest edge put a found task at the list's foot, under the undo capsule, the wheel and the plus.
	 */
	useLayoutEffect(() => {
		if (!reveal) return;
		const at = rows.findIndex((row) => row.id === reveal.id);
		if (at >= 0) virtualizer.scrollToIndex(at, { align: "center" });
		// The reveal is asked once per `seq`; the rows it looks in are those drawn then.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [reveal?.seq]);

	const items = virtualizer.getVirtualItems();
	/** The room held under the rows (F66), kept from the last draw as React keeps information from previous renders. */
	const [held, setHeld] = useState(NO_HOLD);
	const hold = scrollHold(held, virtualizer.getTotalSize(), virtualizer.scrollOffset ?? 0);
	if (hold !== held) setHeld(hold);
	const height = Math.max(hold.total, hold.floor);
	/** Its cards show Select tasks' circle (the port's, F135): a list's, not Done's. */
	const pickable = useMemo(() => api.getState().listDoes(list).pick, [api, list]);
	/** Whether the pointer that pressed last was a mouse: the phone has no double click. */
	const mouse = useRef(false);
	return (
		<div
			className={`tc-list${pickable ? " is-pickable" : ""}`}
			ref={setRoom}
			data-list={list}
			onPointerDown={(event) => void (mouse.current = event.pointerType === "mouse")}
			/** A mouse's double click on the list's free room, between or under the cards, opens a new task at its end (F67); a card, a header or a field keeps its own. */
			onDoubleClick={(event) => mouse.current && !(event.target as Element).closest(".tc-drag-source, .tc-group-head, .tc-quick-row") && api.getState().openAtEnd(list)}
		>
			{plate !== null && drawn.length === 0 ? (
				/** A filtered list with nothing in it says so (F64); a tap types a new task at its end. */
				<div className="tc-group-empty" role="button" onClick={() => api.getState().openAtEnd(list)}>
					{plate}
				</div>
			) : null}
			<div className="tc-list-items" style={{ height }}>
				<div className="tc-list-block" style={{ transform: `translateY(${items[0]?.start ?? 0}px)` }}>
					<SortableList list={list} ids={ids} sections={sections}>
						<MovingRows gone={gone}>
							{items.map((item) => {
								const row = drawn[item.index];
								if (row.kind === "plus")
									return (
										<MovingRow key={row.id} id={row.id} context={context} index={item.index} measure={virtualizer.measureElement} order={order} carried fresh={false} className="tc-list-item">
											<SortableRow id={row.id} gap>
												<div className="tc-card" style={{ [PROPERTY.level]: String(liftedDepth ?? 0) } as CSSProperties} />
											</SortableRow>
										</MovingRow>
									);
								if (row.kind === "naming")
									return (
										<MovingRow key={row.id} id={row.id} context={context} index={item.index} measure={virtualizer.measureElement} order={order} carried={false} fresh={false} className="tc-list-item">
											<NewSectionName />
										</MovingRow>
									);
								if (row.kind === "entry")
									return (
										<MovingRow key={row.id} id={row.id} context={context} index={item.index} measure={virtualizer.measureElement} order={order} carried={false} fresh={false} className="tc-list-item">
											<EntryField key={entrySeq} depth={row.depth} />
										</MovingRow>
									);
								return (
									<MovingRow key={row.id} id={row.id} context={context} index={item.index} measure={virtualizer.measureElement} order={order} carried={lifted === row.id} fresh={fresh.has(row.id)} className="tc-list-item">
										<RowFace list={list} row={row.kind === "task" && row.id === lifted && liftedDepth !== null ? { ...row, depth: liftedDepth } : row} />
									</MovingRow>
								);
							})}
						</MovingRows>
					</SortableList>
				</div>
			</div>
		</div>
	);
});

/** A row's face: a section's header, or a task's card as a drag source that opens its menu when tapped. */
const RowFace = memo(function RowFace({ list, row }: { readonly list: ShownList; readonly row: Row }) {
	const api = useScreenApi();
	const openMenuFrom = useMenuFrom();
	const standBy = useOriginSetter();
	const { haptics } = useHost();
	/** Whether its cards are carried (the port's): Done's are tapped for their menu only (F257). */
	const carried = useMemo(() => api.getState().listDoes(list).carry, [api, list]);
	const fold = useCallback(() => {
		haptics.tap();
		api.getState().fold(row.id);
	}, [api, haptics, row.id]);
	/** Done draws its tasks only, never a section. */
	if (row.kind === "section") return list === "done" ? null : <SectionHead list={list} row={row} />;
	return (
		<SortableRow
			id={row.id}
			lifts={carried}
			onTap={(target, held, keys = NO_KEYS) => {
				const card = pressedIn(target, "[data-id]");
				standBy(card);
				if (!api.getState().tapPick(row.id, list, keys)) openMenuFrom(row.id, "list", card, null, !held);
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
function SectionHead({ list, row }: { readonly list: ListId; readonly row: SectionRow }) {
	const api = useScreenApi();
	const openSectionMenu = useSectionMenuFrom();
	const renaming = useScreen((s) => s.sectionField?.row === row.id);
	if (renaming)
		return (
			<div className="tc-group-slot is-rename">
				<ObsidianEditor text={row.title} className="tc-quick-field tc-title-field is-section tc-section-name" placeholder="Section name" onEnter={(text) => api.getState().endSectionName("enter", text)} onEscape={() => api.getState().endSectionName("escape", "")} onLeave={(_, text) => api.getState().endSectionName("blur", text())} />
			</div>
		);
	return (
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
	);
}

/** A row of the list as drawn: the list's own, the new task's field, the carried plus, or a new section's name over the task sent to it. */
type Drawn = Row | { readonly kind: "entry"; readonly id: string; readonly depth: number } | { readonly kind: "plus"; readonly id: string } | { readonly kind: "naming"; readonly id: string };

/**
 * The task sent to New section from its menu (`naming`), with its subtasks, waiting at the list's end under the new
 * section's name field (the design's «Поле имени»); the rows as they are in a list that doesn't hold it.
 */
function withNaming(all: readonly Drawn[], naming: string | null): readonly Drawn[] {
	if (naming === null || !all.some((row) => row.id === naming)) return all;
	const under = descendantsOf(all.filter((row): row is Row => row.kind === "task" || row.kind === "section"), naming);
	const goes = (row: Drawn) => row.id === naming || under.has(row.id);
	return [...all.filter((row) => !goes(row)), { kind: "naming", id: NAMING }, ...all.filter(goes)];
}

/** The row of a new section's name. */
const NAMING = "naming";

/**
 * A new section's name typed where its header will stand (the design's «Поле имени»): a capsule ringed in the accent,
 * «Section name» while empty, the caret in it. Enter or a tap elsewhere ends it with the name, Escape with none; once.
 */
function NewSectionName() {
	const api = useScreenApi();
	const ended = useRef(false);
	const end = (name: string | null) => {
		if (ended.current) return;
		ended.current = true;
		api.getState().endNewSection(name);
	};
	return (
		<div className="tc-new-section">
			<ObsidianEditor text="" className="tc-quick-field tc-title-field is-section" placeholder="Section name" onEnter={end} onEscape={() => end(null)} onLeave={(_, text) => end(text())} />
		</div>
	);
}

/** A touch's tap: no keys held. */
const NO_KEYS = { mod: false, shift: false } as const;

/**
 * The list's rows with the field put in its slot: before the task it goes before where that task stands in the field's
 * section, else at the end of its section (the task after a section's last is the next section's first); a
 * rename's in its card's place, the card hidden wherever the field stands (moved by the bar's place). Its level is no
 * deeper than one under the task above it.
 */
function withEntry(all: readonly Drawn[], list: ShownList, field: Field | null): readonly Drawn[] {
	if (!field) return all;
	const entry = field.at;
	const { list: where, section, before } = entry;
	const renamed = field.renaming;
	const here = where === list && entry.at === undefined;
	if (here && renamed !== null && before === renamed) {
		const own = all.findIndex((row) => row.id === renamed);
		if (own >= 0) return [...all.slice(0, own), { kind: "entry", id: "entry", depth: entry.depth ?? 0 }, ...all.slice(own + 1)];
	}
	const rows = renamed === null || !all.some((row) => row.id === renamed) ? all : all.filter((row) => row.id !== renamed);
	if (!here) return rows;
	let at = before === null ? -1 : rows.findIndex((row) => row.id === before);
	if (at >= 0 && section !== undefined && sectionAbove(rows, at) !== section) at = -1;
	if (at < 0) {
		const head = section === null || section === undefined ? -1 : rows.findIndex((row) => row.kind === "section" && row.section === section);
		const from = head + 1;
		const next = rows.findIndex((row, i) => i >= from && row.kind === "section");
		at = next < 0 ? rows.length : next;
	}
	const above = rows[at - 1];
	const depth = Math.min(entry.depth ?? 0, above?.kind === "task" ? above.depth + 1 : 0);
	const slot: Drawn = { kind: "entry", id: "entry", depth };
	return [...rows.slice(0, at), slot, ...rows.slice(at)];
}

/** The section of the row at `at`, as the header above it names it (`Destination.section`): null under none. */
function sectionAbove(rows: readonly Drawn[], at: number): string | null {
	for (let i = at - 1; i >= 0; i--) {
		const row = rows[i];
		if (row.kind === "section") return row.section;
	}
	return null;
}

/**
 * A long list that only reads (the search's finds, F252): the same TanStack Virtual dynamic list as `TaskList` (spec,
 * «Long lists»), rows in flow translated to the first one's start, each measured; the row `reveal` is brought into sight
 * by the virtualizer's `scrollToIndex` (spec, «Scroll»), as the arrows walk to it.
 */
export function ReadingList({ count, keyOf, reveal, className, children }: { readonly count: number; readonly keyOf: (index: number) => string; readonly reveal: number | null; readonly className: string; readonly children: (index: number) => ReactNode }) {
	const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
	const virtualizer = useVirtualizer({ count, getScrollElement: () => scroller, estimateSize: useCallback(() => ROW_PX, []), getItemKey: keyOf, overscan: OVERSCAN });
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
