import { type CSSProperties, memo, type TouchEvent, useState } from "react";
import { DESIGN, PROPERTY } from "../../shared/design";
import type { IconName } from "../../shared/icons";
import type { FollowGestures } from "../gestures/FollowRibbon";
import { StripWheel } from "../gestures/RibbonTrack";
import { useWheelTurn } from "../gestures/WheelTurn";
import { standAt, wheelStop } from "../layout/columns";
import type { ListId, WheelKey } from "../port";
import { useRules } from "../rules";
import { useData, useScreen, useScreenApi } from "../store";
import { Icon } from "./Icon";
import { SourcesWindow } from "./SourcesWindow";

/** Each wheel icon's glyph by the core's key (`WheelIcon.key`): the icons, their order and their names are the core's. */
const GLYPHS: Readonly<Record<WheelKey, IconName>> = { inbox: "inbox", soon: "soon", soonFar: "soonFar", soonNear: "soonNear", now: "now", calendar: "calendar" };


/**
 * The wheel at the bottom centre (F28–F30, F33; the design's «Колёсико»): a window two icons wide stands still, the four
 * icons roll under it with the ribbon, and the track holds one neighbour on either side where there is one. A tap on an
 * icon out of the window turns the ribbon to the nearest stop showing it; a finger turns the wheel (a quick swipe one
 * stop, a slow one freely), and the columns slide once it is let go. A dot on the calendar's icon says a calendar in use
 * has gone old (orange) or broken (red). ← and → are the screen's keys (F31), the same steps.
 */
export const Wheel = memo(function Wheel({ at }: { readonly at: FollowGestures["at"] }) {
	const api = useScreenApi();
	const rules = useRules();
	const alert = useData((d) => d.day.alert);
	const icons = useScreen((s) => s.funnel.wheel);
	const strip = useScreen((s) => s.strip);
	const [held, setHeld] = useState<number | null>(null);
	const [landing, setLanding] = useState<{ readonly from: number; readonly to: number } | null>(null);
	const [element, setElement] = useState<HTMLDivElement | null>(null);
	const standing = () => api.getState().strip.offsetOf(api.getState().stop);
	const slowSpeed = useScreen((s) => s.slowSpeed);
	/** The wheel lands on `to` from where it stood (`from`); a place other than the one shown turns the ribbon there. */
	const go = (from: number, to: number) => {
		setLanding({ from, to });
		if (to !== standing()) standAt(api.getState().strip, api.getState(), to);
	};
	const { bind, heldLong } = useWheelTurn({
		standing,
		last: strip.calendar,
		step: () => DESIGN.wheelIcon,
		slowSpeed,
		turned: setHeld,
		landed: (from, to) => {
			setHeld(null);
			go(from, to ?? standing());
		},
		held: () => api.getState().openSources(),
	});
	/** A finger let go after the long press sends no click: the window just opened under it stays (the mouse's click goes to the wheel it holds). */
	const endTouch = (event: TouchEvent) => {
		if (heldLong()) event.preventDefault();
	};
	const tap = (list: ListId | null) => {
		if (heldLong()) return;
		const { stop: from, strip: now, view } = api.getState();
		const to = wheelStop(from, list, (at, shown) => now.stopShowing(at, shown, view.layout, (shown2, spot) => rules.placeShowing(shown2, spot)));
		if (to !== from) go(now.offsetOf(from), now.offsetOf(to));
	};
	const reel = (lens: boolean) => (
		<span className="tc-seg-reel">
			{icons.map((icon, i) => (
				<span key={icon.key} className="tc-seg-icon" style={{ [PROPERTY.wheelIcon]: String(i) } as CSSProperties} aria-hidden={lens || undefined} aria-label={lens ? undefined : icon.name} onClick={lens ? undefined : () => tap(icon.shows)}>
					<Icon name={GLYPHS[icon.key]} />
					{icon.key === "calendar" && alert !== "none" ? <span className={`tc-dot${alert === "broken" ? " is-broken" : ""}`} /> : null}
				</span>
			))}
		</span>
	);
	const face = (
		<>
			<span className="tc-seg-view">{reel(false)}</span>
			<span className="tc-seg-pill">{reel(true)}</span>
		</>
	);
	return (
		<>
			<StripWheel ref={setElement} at={at} last={strip.calendar} held={held} landing={landing} onLanded={() => setLanding(null)} className="tc-seg" role="group" aria-label="Columns" tabIndex={0} onTouchEnd={endTouch} {...bind()}>
				{face}
			</StripWheel>
			<SourcesWindow
				wheel={element}
				copy={
					<StripWheel at={at} last={strip.calendar} held={null} landing={null} onLanded={() => undefined} className="tc-seg" aria-hidden="true">
						{face}
					</StripWheel>
				}
			/>
		</>
	);
});
