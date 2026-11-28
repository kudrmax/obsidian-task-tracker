import type { ScreenSettings } from "../../../core/application/contracts";
import { showLabelPaint, showPriorityColors } from "./priorityColors";

/** The settings' levels and labels on every window's body: what the host paints as the settings change. The card's size is the design's (Max, 2026-11-28). */
export function showScreenPaint(shown: Pick<ScreenSettings, "priorities" | "labels" | "labelPaint">): void {
	showPriorityColors(shown.priorities, shown.labels);
	showLabelPaint(shown.labelPaint);
}
