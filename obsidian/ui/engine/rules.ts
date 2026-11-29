import { createContext, useContext } from "react";
import type { ScreenRules } from "./port";

/**
 * The port's answers that hold no screen's state (`ScreenRules`: the snap, the levels between two cards, the clock, what a
 * list does, a title's drop, whether a drop changes anything): a view asks them here, as it draws or as a gesture runs,
 * never through the store, which keeps only the screen's state and its actions (issue #52).
 */
export const RulesContext = createContext<ScreenRules | null>(null);

export function useRules(): ScreenRules {
	const rules = useContext(RulesContext);
	if (!rules) throw new Error("a screen's component outside its screen");
	return rules;
}
