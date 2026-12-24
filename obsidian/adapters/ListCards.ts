import { fitLevel, type GapPlace, type GroupName, type ListCard, type ListGroupKind, type ListPlace, placeOfDrop, subtreeEnd } from "../../core/application/contracts";
import type { Destination } from "../ui/engine/port";

/** A list's groups as `ListCards` reads them: a funnel column's (`ColumnList`), or By project's parts (`ProjectsList`). */
export interface CardGroups {
	/** Every card stands in a part (By project): what is above the first header is that part's top, as `placeAt` reads it. */
	readonly parts?: boolean;
	readonly groups: readonly { readonly id: string; readonly kind?: ListGroupKind; readonly name: GroupName; readonly header: boolean; readonly rows: readonly { readonly item: { readonly id: string; readonly key: ListCard["key"] }; readonly level: number }[] }[];
}

/**
 * A column's cards as the core's nesting rules read them (`ListCard`: a level, a section, a key), and the gap a
 * `Destination` names among them. The engine names a place by the card it goes before, its depth and its section's id; the
 * core by the gap's index, level and section's name. The level is fitted by the core's `fitLevel` (pair E7).
 */
export class ListCards {
	readonly cards: readonly ListCard[];
	private readonly sectionNames: ReadonlyMap<string, GroupName>;
	/** The ids of the sections whose headers the column draws, the tasks outside any too once the column shows headers. */
	private readonly sectionIds: ReadonlyMap<GroupName, string>;
	/** Where each section's cards end among all the cards: its end's gap. */
	private readonly ends: ReadonlyMap<GroupName, number>;
	/** The last group a task is put in: Decide later, always under it, takes none. */
	private readonly lastGroup: GroupName;
	/** The Decide later section among the groups, by its place in `order`; null without one. */
	private readonly putOff: number | null;
	/** The groups in order: the row its header is drawn as (null: none drawn), and where its cards start and end among all. */
	private readonly order: readonly { readonly header: string | null; readonly first: number; readonly end: number }[];
	/** The part whose top is above the first header; null for a list whose tasks stand outside any section there. */
	private readonly topPart: { readonly name: GroupName } | null;
	/** Each group's place in `order`. */
	private readonly position: ReadonlyMap<GroupName, number>;
	/** Where the card left out stood among the others: letting it go there changes nothing. */
	private readonly home: GapPlace | null = null;

	/** `headerRow`: the row a group's header is drawn as, by the group's id (By project's parts are drawn by their ids). */
	constructor(column: CardGroups, without: string | null = null, headerRow: (group: string) => string = (group) => group) {
		const cards: ListCard[] = [];
		const order: { header: string | null; first: number; end: number }[] = [];
		const position = new Map<GroupName, number>();
		const names = new Map<string, GroupName>();
		const ids = new Map<GroupName, string>();
		const ends = new Map<GroupName, number>();
		for (const group of column.groups) {
			position.set(group.name, order.length);
			const first = cards.length;
			names.set(group.id, group.name);
			if (group.header) ids.set(group.name, group.id);
			const levels = group.rows.map((row) => row.level);
			for (let at = 0; at < group.rows.length; at++) {
				const { item, level } = group.rows[at];
				if (item.id === without) {
					this.home = { kind: "gap", index: cards.length, level, group: group.name };
					at = subtreeEnd(levels, at) - 1;
					continue;
				}
				cards.push({ level, group: group.name, key: item.key, id: item.id });
			}
			ends.set(group.name, cards.length);
			order.push({ header: group.header ? headerRow(group.id) : null, first, end: cards.length });
		}
		this.topPart = column.parts && column.groups[0]?.header ? { name: column.groups[0].name } : null;
		/** The tasks outside any section while there are none: written above the first header, so they stand before every group (the core's `gapOfPlace`). */
		if (!position.has(null)) {
			position.set(null, -1);
			ends.set(null, 0);
		}
		this.cards = cards;
		this.sectionNames = names;
		this.sectionIds = ids;
		this.ends = ends;
		this.order = order;
		this.position = position;
		const putOff = column.groups.findIndex((group) => group.kind === "decideLater");
		this.putOff = putOff < 0 ? null : putOff;
		const takes = column.groups.filter((group) => group.kind !== "decideLater");
		this.lastGroup = takes.length ? takes[takes.length - 1].name : null;
	}

	/**
	 * The gap `to` names: before its card (its level by default), else the end of its section (the last one when none is
	 * named; the tasks outside any for null), the level fitted. Null for a section the list no longer has (removed since, or
	 * never there): no place, the place refuses, as a drop on a header that is gone. A task's own place in Decide later is the
	 * end of the last section above it, but for the card left out let go where it stood.
	 */
	gapOf(to: Pick<Destination, "before" | "depth" | "section">): GapPlace | null {
		const gap = this.namedGap(to);
		if (!gap || gap.level > 0 || this.position.get(gap.group) !== this.putOff || this.isHome(gap)) return gap;
		return { kind: "gap", index: this.ends.get(this.lastGroup) ?? 0, level: 0, group: this.lastGroup };
	}

	private isHome(gap: GapPlace): boolean {
		return this.home !== null && placeOfDrop(this.cards, gap, this.home) === null;
	}

	private namedGap(to: Pick<Destination, "before" | "depth" | "section">): GapPlace | null {
		const at = to.before === null ? -1 : this.cards.findIndex((card) => card.id === to.before);
		/** A card of another section than the one named: the gap is that section's end, the card only drawn after it. */
		const across = at >= 0 && to.section !== undefined && (this.sectionIds.get(this.cards[at].group) ?? null) !== to.section;
		if (at >= 0 && !across) return fitLevel(this.cards, { kind: "gap", index: at, level: to.depth ?? this.cards[at].level, group: this.cards[at].group });
		if (to.section === null && this.topPart) return fitLevel(this.cards, { kind: "gap", index: 0, level: 0, group: this.topPart.name });
		if (typeof to.section === "string" && !this.sectionNames.has(to.section)) return null;
		const group = to.section === undefined ? this.lastGroup : to.section === null ? null : this.sectionNames.get(to.section)!;
		return fitLevel(this.cards, { kind: "gap", index: this.ends.get(group) ?? this.cards.length, level: to.depth ?? 0, group });
	}

	/** The section a header names by its id (the core's `ListGroup.id`); undefined for one the list no longer has. */
	groupOf(section: string): GroupName | undefined {
		return this.sectionNames.get(section);
	}

	/**
	 * What letting the card left out go at `to` means (`placeOfDrop`): `home` where it was lifted from, which changes
	 * nothing; null for no place (`gapOf`). The cards carried along with it, waiting in their places, are no neighbours of it.
	 */
	dropOf(to: Pick<Destination, "before" | "depth" | "section" | "along">): ListPlace | "home" | null {
		const gap = this.gapOf(to);
		return gap && (placeOfDrop(this.cards, gap, this.home, new Set(to.along)) ?? "home");
	}

	/** The engine's words for a gap: the card it stands before, its depth, its section's id as its header is drawn (null: no header, the tasks outside any), the drawn row it stands before. */
	destinationOf(gap: GapPlace): Pick<Destination, "before" | "depth" | "section" | "row"> {
		return { before: this.cards[gap.index]?.id ?? null, depth: gap.level, section: this.sectionIds.get(gap.group) ?? null, row: this.rowOf(gap) };
	}

	/**
	 * The drawn row a gap stands before: its card when the card is of the gap's section, else what is drawn after the
	 * section (the next section's header, or its first card when it draws none); null at the list's end.
	 */
	private rowOf(gap: GapPlace): string | null {
		const own = this.position.get(gap.group) ?? this.order.length;
		if (own >= 0 && gap.index < (this.order[own]?.end ?? this.cards.length)) return this.cards[gap.index]?.id ?? null;
		for (const group of this.order.slice(own + 1)) {
			if (group.header !== null) return group.header;
			if (group.first < group.end) return this.cards[group.first].id ?? null;
		}
		return null;
	}
}
