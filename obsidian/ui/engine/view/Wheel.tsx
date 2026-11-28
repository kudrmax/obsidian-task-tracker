import { type CSSProperties, memo, type TouchEvent, useRef, useState } from "react";
import { DESIGN, PROPERTY } from "../../shared/design";
import type { IconName } from "../../shared/icons";
import type { FollowGestures } from "../gestures/FollowRibbon";
import { StripWheel } from "../gestures/RibbonTrack";
import { useWheelTurn } from "../gestures/WheelTurn";
import { CALENDAR, offsetOf, standAt, type Stop, stopShowing } from "../layout/columns";
import type { ListId } from "../port";
import { useData, useScreen, useScreenApi } from "../store";
import { Icon } from "./Icon";
import { SourcesWindow } from "./SourcesWindow";

/** The wheel's icons, left to right: the columns of the strip, the day's list as Now. */
const ICONS: readonly { readonly name: IconName; readonly label: string; readonly shows: ListId | null }[] = [
	{ name: "inbox", label: "Inbox", shows: "inbox" },
	{ name: "soon", label: "Soon", shows: "soon" },
	{ name: "now", label: "Now", shows: "day" },
	{ name: "calendar", label: "Calendar", shows: null },
];

/**
 * The stop a tap on an icon turns to: where it stands, when it shows the icon's column; else the nearest that does; the
 * calendar's own for the calendar. From Done the wheel leaves it, as Inbox's own stop does (F257).
 */
const stopFor = (list: ListId | null, from: Stop): Stop => (list === null ? "calendar" : stopShowing(from === "done" ? "inbox" : from, list));

/**
 * The wheel at the bottom centre (F28–F30, F33; the design's «Колёсико»): a window two icons wide stands still, the four
 * icons roll under it with the ribbon, and the track holds one neighbour on either side where there is one. A tap on an
 * icon out of the window turns the ribbon to the nearest stop showing it; a finger turns the wheel (a quick swipe one
 * stop, a slow one freely), and the columns slide once it is let go. A dot on the calendar's icon says a calendar in use
 * has gone old (orange) or broken (red). ← and → are the screen's keys (F31), the same steps.
 */
export const Wheel = memo(function Wheel({ at }: { readonly at: FollowGestures["at"] }) {
	const api = useScreenApi();
	const alert = useData((d) => d.day.alert);
	const [held, setHeld] = useState<number | null>(null);
	const [landing, setLanding] = useState<{ readonly from: number; readonly to: number } | null>(null);
	const [element, setElement] = useState<HTMLDivElement | null>(null);
	/** The click that ends a long press is no tap on an icon. */
	const pressedLong = useRef(false);
	const standing = () => offsetOf(api.getState().stop);
	const slowSpeed = useScreen((s) => s.slowSpeed);
	/** The wheel lands on `to` from where it stood (`from`); a place other than the one shown turns the ribbon there. */
	const go = (from: number, to: number) => {
		setLanding({ from, to });
		if (to !== standing()) standAt(api.getState(), to);
	};
	const bind = useWheelTurn({
		standing,
		last: CALENDAR,
		step: () => DESIGN.wheelIcon,
		slowSpeed,
		turned: setHeld,
		landed: (from, to) => {
			setHeld(null);
			go(from, to ?? standing());
		},
		held: () => {
			pressedLong.current = true;
			api.getState().openSources();
		},
	});
	/** A finger let go after the long press sends no click: the window just opened under it stays (the mouse's click goes to the wheel it holds). */
	const endTouch = (event: TouchEvent) => {
		if (pressedLong.current) event.preventDefault();
	};
	const tap = (list: ListId | null) => {
		if (pressedLong.current) {
			pressedLong.current = false;
			return;
		}
		const from = api.getState().stop;
		const to = stopFor(list, from);
		if (to !== from) go(offsetOf(from), offsetOf(to));
	};
	const reel = (lens: boolean) => (
		<span className="tc-seg-reel">
			{ICONS.map((icon, i) => (
				<span key={icon.name} className="tc-seg-icon" style={{ [PROPERTY.wheelIcon]: String(i) } as CSSProperties} aria-hidden={lens || undefined} aria-label={lens ? undefined : icon.label} onClick={lens ? undefined : () => tap(icon.shows)}>
					<Icon name={icon.name} />
					{icon.name === "calendar" && alert !== "none" ? <span className={`tc-dot${alert === "broken" ? " is-broken" : ""}`} /> : null}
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
			<StripWheel ref={setElement} at={at} last={CALENDAR} held={held} landing={landing} onLanded={() => setLanding(null)} className="tc-seg" role="group" aria-label="Columns" tabIndex={0} onPointerDownCapture={() => (pressedLong.current = false)} onTouchEnd={endTouch} {...bind()}>
				{face}
			</StripWheel>
			<SourcesWindow
				wheel={element}
				copy={
					<StripWheel at={at} last={CALENDAR} held={null} landing={null} onLanded={() => undefined} className="tc-seg" aria-hidden="true">
						{face}
					</StripWheel>
				}
			/>
		</>
	);
});
