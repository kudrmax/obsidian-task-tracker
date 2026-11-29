import type { DragEndEvent, DragMoveEvent } from "@dnd-kit/core";
import type { Screen } from "../store";
import type { Carry } from "./carry";
import { PLUS } from "./sensors";
import { liftedNode, SCREEN_ROOM, TREE_ROOM, TREE_ROW } from "./targets";

/** How near the narrow screen's left edge a carried card brings the projects' panel out (F222): the panel's own edge swipe width. */
const CARRY_EDGE_PX = 24;

/** How far sideways the pointer went since the lift: a step per the tree's indent nests a project or takes it out (F215). */
const shiftOf = (event: { readonly delta: { readonly x: number } }): number => event.delta.x;

/**
 * A carry over the projects' tree (F215, F221–F226; dnd-kit's «Sortable tree» pattern): a project lifted in the tree, or
 * the plus, stands at a gap of its rows, measured by dnd-kit; a card lights the row that takes it, and the port opens a
 * row it stays over, or the panel at the narrow screen's left edge.
 */
export class TreeCarry {
	constructor(
		private readonly screen: () => Screen,
		private readonly carry: Carry,
	) {}

	/** The gap of the tree's rows the pointer stands at (before the first row whose middle is below it), as dnd-kit measured the rows. */
	gapAt(): number | null {
		const { carry } = this;
		const y = carry.pointer?.y;
		const rows = this.screen().projects?.panel.rows ?? [];
		if (y === undefined || rows.length === 0) return null;
		const box = carry.rects.get(TREE_ROOM);
		if (!box || y < box.top || y > box.bottom) return null;
		const gap = rows.findIndex((row) => {
			const rect = carry.rects.get(`${TREE_ROW}${row.node}`);
			return rect !== undefined && rect.top + rect.height / 2 > y;
		});
		return gap < 0 ? rows.length : gap;
	}

	/** The pointer moved, or its target changed: whether the pointer is the tree's now. */
	over(event: DragMoveEvent): boolean {
		const screen = this.screen();
		const { active: lifted, over } = event;
		if (liftedNode(lifted.id) !== null) {
			screen.setTreeGap(this.gapAt(), shiftOf(event));
			return true;
		}
		if (lifted.id === PLUS) {
			const gap = over?.id === TREE_ROOM ? this.gapAt() : null;
			screen.setTreeGap(gap, shiftOf(event));
			if (gap !== null) screen.setPlusAt(null);
			return gap !== null;
		}
		const row = over && String(over.id).startsWith(TREE_ROW) ? String(over.id).slice(TREE_ROW.length) : null;
		const panel = screen.projects?.panel;
		const edge = row === null && !!panel && !panel.docked && !panel.open && (this.carry.pointer?.x ?? Infinity) - (this.carry.rects.get(SCREEN_ROOM)?.left ?? 0) < CARRY_EDGE_PX;
		screen.setTreeOver(row);
		screen.carryAt(edge, row);
		return row !== null;
	}

	/** Let go: a lifted project moves to its gap, the plus at a gap opens a new project's name there (`tick` when it lands). Whether the drop was the tree's. */
	end(event: DragEndEvent, tick: () => void): boolean {
		const screen = this.screen();
		const { active: lifted } = event;
		if (liftedNode(lifted.id) !== null) {
			if (screen.dropProject(this.gapAt(), shiftOf(event))) tick();
		} else if (lifted.id === PLUS && screen.treeGap !== null) {
			if (screen.openTreeName(screen.treeGap.gap, shiftOf(event))) tick();
		} else return false;
		screen.release("drag");
		return true;
	}
}
