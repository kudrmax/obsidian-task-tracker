import { useDrag } from "@use-gesture/react";
import { useEffect, useRef } from "react";
import { type Screen, useScreenApi } from "../store";

/** What a divider sets in the store: the day list against the calendar (F51–F53), or the docked tree against the lists (F54). */
export interface DividerTarget {
	drag(screen: Screen, wanted: number, viewWidth: number): void;
	follow(screen: Screen, follow: boolean): void;
}

const LIST_DIVIDER: DividerTarget = {
	drag: (screen, wanted, view) => screen.dragDivider(wanted, view),
	follow: (screen, follow) => screen.followList(follow),
};

export const TREE_DIVIDER: DividerTarget = {
	drag: (screen, wanted, view) => screen.dragTree(wanted, view),
	follow: (screen, follow) => screen.followTree(follow),
};

/** The ribbon's width and the list's width as the browser draws them, read as the drag begins. */
export interface DrawnWidths {
	readonly view: number;
	readonly list: number;
}

/**
 * The divider between the day's list and its calendar (F51–F53): dragged by its line or its handle, it sets the list's
 * width, the columns following the finger at once, with no hold anywhere on the way (#64). Where it stands is the port's
 * rule (`dividerAt`, the core's). It holds the gesture slot while it runs, so nothing else moves under it; the host keeps
 * the share it was let go at.
 */
export function useDivider(drawn: () => DrawnWidths, perPx = 1, target: DividerTarget = LIST_DIVIDER) {
	const api = useScreenApi();
	const press = useRef<DrawnWidths | null>(null);
	useEffect(
		() => () => {
			if (!press.current) return;
			target.follow(api.getState(), false);
			api.getState().release("divider");
		},
		[api, target],
	);

	return useDrag(
		({ first, last, movement: [mx], cancel }) => {
			const screen = api.getState();
			if (first) {
				if (!screen.claim("divider")) return cancel();
				press.current = drawn();
				target.follow(screen, true);
			}
			const held = press.current;
			if (!held) return;
			if (!first || mx !== 0) target.drag(screen, held.list + mx * perPx, held.view);
			if (!last) return;
			press.current = null;
			target.follow(screen, false);
			screen.release("divider");
		},
		{ pointer: { capture: true } },
	);
}
