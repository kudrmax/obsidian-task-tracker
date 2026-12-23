import { memo, useRef } from "react";
import { type Placement, Popover } from "../layers/Popover";
import type { MenuAction } from "../port";
import { layerOf, useScreen, useScreenApi } from "../store";
import { useHost } from "./host";
import { ControlCopy } from "./Capsule";
import { hasMonth, taskGroups } from "./TaskMenu";

/**
 * Where the menu for every picked task stands (the design's «Массовые действия», «Выбор задач»): over the circle in the
 * plus's place by its right edge, over the capsule's count by its left, beside the card clicked on the Mac.
 */
function standingBy(element: Element | null): { readonly placement: Placement; readonly copy: "picks" | "circle" | null } {
	if (element?.closest(".tc-capsule")) return { placement: "top-start", copy: "picks" };
	if (element?.closest("[data-picked-menu]")) return { placement: "top-end", copy: "circle" };
	return { placement: "right-start", copy: null };
}

/**
 * The menu for every picked task at once (F137, F139–F144): «N tasks» over the groups the port offers for them all, the
 * same tiles and pages as one task's menu, each tap written on them all; a label or a project keeps the menu and the
 * picks for the next, any other action ends Select tasks.
 */
export const BulkMenu = memo(function BulkMenu() {
	const api = useScreenApi();
	const { layerRoot } = useHost();
	const layer = useScreen((s) => {
		const menu = layerOf(s.layers, "menu");
		return menu?.many ? menu : null;
	});
	/** Drawn as it last stood while it fades out. */
	const last = useRef(layer);
	if (layer) last.current = layer;
	const shown = last.current;
	if (!shown || shown.model.kind !== "task") return null;
	const model = shown.model;
	const steps = { ...api.getState(), pick: (action: MenuAction) => api.getState().pick(action) };
	const by = standingBy(shown.at.element);
	return (
		<Popover
			open={layer !== null}
			onClose={() => api.getState().closeLayer()}
			onGone={api.getState().layerGone}
			root={layerRoot}
			reference={shown.at.element}
			placement={by.placement}
			copy={by.copy ? <ControlCopy of={by.copy} /> : null}
			label="Picked tasks menu"
			className={`is-menu is-task is-bulk${hasMonth(shown.page) ? " is-picker" : ""}`}
		>
			<div className="tc-menu-title">{model.title}</div>
			{taskGroups(shown, false, model, steps)}
		</Popover>
	);
});
