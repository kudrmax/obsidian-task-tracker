import type { MenuPort, PickKeys, Picks, PicksPort, ShownList } from "../port";
import { type Anchor, NO_ANCHOR } from "./layers";
import type { Kit, Screen } from "./kit";

/** Select tasks' picks as the port's rules take them. */
export const picksOf = (s: Screen): Picks => ({ picking: s.picking, picked: s.picked, anchor: s.pickAnchor });

/** The picks set back from what the port's rules give: nothing changes when they are the same. */
export function setPicks(get: () => Screen, set: (patch: Partial<Screen>) => void, picks: Picks): void {
	const s = get();
	const samePicked = picks.picked.length === s.picked.length && picks.picked.every((id, i) => id === s.picked[i]);
	if (picks.picking !== s.picking || !samePicked || picks.anchor !== s.pickAnchor) set({ picking: picks.picking, picked: picks.picked, pickAnchor: picks.anchor });
}

/** Select tasks (F135–F149): the tasks picked, in their order, as the core's rules take a tap, a ⌘- or Shift-click, a press beside the cards and a lift; the menu for them all. */
export interface PicksState {
	/** Select tasks is on (F135): every list card shows its circle, a tap picks it. */
	readonly picking: boolean;
	/** The tasks picked, in the order they were picked (F135, F138); the menu for them all opens over them. */
	readonly picked: readonly string[];
	/** The card a Shift-click picks a run from: the one picked or run to last; none once a ⌘-click let one go (F138). */
	readonly pickAnchor: string | null;
}

export interface PicksActions {
	/** Select tasks on (F135), or off: the picked tasks go (F137). */
	setPicking(on: boolean): void;
	/** The picked tasks let go, and Select tasks ends (F137, F145). */
	clearPicks(): void;
	/** A press beside the cards (F145): the ⌘-picked ones go, Select tasks keeps its picks (the port's `pressedBeside`). */
	pressedBeside(): void;
	/** The menu for every picked task (F137, F139), standing by `at`. */
	openBulk(at?: Anchor): void;
	/**
	 * A list card tapped or clicked, with the keys held (F135–F139), as the port's `tapPick` says: in Select tasks it is
	 * picked or let go; ⌘ picks it, Shift a run; a click on one of several picked opens their menu. Whether the selection
	 * took the tap; else the picks go and the card's own menu opens.
	 */
	tapPick(id: string, list: ShownList, keys: PickKeys, at?: Anchor): boolean;
	/** The picked tasks that go along with `id` carried (the port's, F149): none when it is not picked. */
	carriedWith(id: string): readonly string[];
}

/** The store's picks part, over its port and the store's one way to change and to write (`Kit`). */
export function picksSlice(kit: Kit<PicksPort & MenuPort>): PicksState & PicksActions {
	const { port, get, set, opening, shutting } = kit;
	return {
		picking: port.noPicks.picking,
		picked: port.noPicks.picked,
		pickAnchor: port.noPicks.anchor,
		setPicking(on) {
			setPicks(get, set, port.setPicking(picksOf(get()), on));
			if (on) set(shutting("more"));
		},
		clearPicks() {
			setPicks(get, set, port.noPicks);
		},
		pressedBeside() {
			setPicks(get, set, port.pressedBeside(picksOf(get())));
		},
		openBulk(at = NO_ANCHOR) {
			const { picked, dayOffset } = get();
			if (picked.length === 0) return;
			set(opening({ kind: "menu", id: picked[0], from: "list", model: port.bulkMenu(picked, dayOffset), page: "menu", asking: null, asked: null, stack: null, repeat: null, many: picked, at }));
		},
		tapPick(id, list, keys, at = NO_ANCHOR) {
			const cards = get().shown.lists[list].rows.flatMap((row) => (row.kind === "task" ? [row.id] : []));
			const tap = port.tapPick(picksOf(get()), id, list, cards, keys);
			setPicks(get, set, tap.picks);
			if (tap.opens === "bulk") get().openBulk(at);
			return tap.took;
		},
		carriedWith(id) {
			return port.carriedWith(id, get().picked);
		},
	};
}
