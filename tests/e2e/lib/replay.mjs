import { existsSync, readFileSync } from "node:fs";
import { sleep } from "./cdp.mjs";
import { FrameRecorder, frameFaults } from "./frames.mjs";

/** Pauses in a recording longer than this are shortened to it: a recording can span minutes of thinking. */
const LONGEST_PAUSE_MS = 2000;
/** The person's hand rests between strokes when no wheel event comes for this long: there the screen is read. */
const REST_MS = 600;
/** The ribbon stands on a place when it is this close to it, in places. */
const ON_PLACE = 0.01;
/** The frames are taken out of the page every this many events. */
const DRAIN_EVERY = 400;
/** Frames the ribbon may stand between places, not moving, before it counts as stalled. */
const STALL_FRAMES = 60;
/**
 * How long the screen may take to come to rest after a burst of strokes: strokes faster than a day's slide queue their
 * days (F46), each landing before the next, so a long burst past the calendar lands seconds after the hand rests.
 */
const SETTLE_MS = 20000;

/**
 * Replays a recording of a person's real trackpad input (`tests/e2e/recordings/*.json`: wheel deltas with their timestamps
 * and positions) over CDP, in a window of its size, and checks what the person saw. Each event carries its recorded time
 * (CDP's `timestamp`) and is sent only once the page has handled the one before (the ribbon's wheel listener is not
 * passive, so CDP answers once it ran): a loaded machine delays the events but never merges two (the browser coalesces
 * wheel events that wait for a busy page), so the page's pager reads exactly the person's events at their times, the same
 * run every time. Wherever the hand rests (`REST_MS` without an event), the replay waits for the screen to stand and reads
 * where it stands (the place, and past the calendar the day by its title): each rest must be exactly where the strokes so
 * far lead, one place a stroke, clamped at Inbox (`pager`, the pager's rule over the same events; with an `.expect.json`,
 * the strokes the person meant must be the rule's). Besides: never a stall between places, and the shared frame checks.
 */
export async function replay(cdp, file, { startPlace = 1, pager } = {}) {
	const rec = JSON.parse(readFileSync(file, "utf8"));
	let removed = 0;
	let prev = rec.events[0].t;
	for (const e of rec.events) {
		const gap = e.t - prev;
		if (gap > LONGEST_PAUSE_MS) removed += gap - LONGEST_PAUSE_MS;
		prev = e.t;
		e.t -= removed;
	}
	/**
	 * The wheel's events alone: the person's pointer moves and presses are not sent, their screen held other things and a
	 * press at their position here can land on Obsidian's own chrome (a run closed the window this way).
	 */
	const wheels = rec.events.filter((e) => e.type === "wheel");
	const rule = pager();
	const steps = wheels.map((e) => rule.feed({ dx: e.dx, dy: e.dy, t: e.t, ctrl: e.ctrl }));
	const expectFile = file.replace(/\.json$/, ".expect.json");
	const meant = existsSync(expectFile) ? JSON.parse(readFileSync(expectFile, "utf8")).swipes : null;
	const ruled = steps.filter((step) => step !== 0);
	const ruleAgrees = meant === null || JSON.stringify(meant) === JSON.stringify(ruled);

	const frames = new FrameRecorder(cdp);
	await frames.start();
	const t0 = wheels[0].t;
	const start = performance.now();
	const epoch = Date.now() / 1000;
	let place = startPlace;
	const rests = [];
	for (const [i, e] of wheels.entries()) {
		if ((i + 1) % DRAIN_EVERY === 0) await frames.drain();
		const due = e.t - t0 - (performance.now() - start);
		if (due > 1) await sleep(due);
		await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: e.x, y: e.y, deltaX: e.dx, deltaY: e.dy, modifiers: e.ctrl ? 2 : 0, timestamp: epoch + (e.t - t0) / 1000 });
		place = Math.max(0, place + steps[i]);
		const next = wheels[i + 1];
		if (next && next.t - e.t < REST_MS) continue;
		rests.push({ at: Math.round(e.t - t0), expected: place, seen: await standing(cdp) });
	}
	const shown = await frames.stop();
	const places = shown.map((f) => f.place).filter((p) => p !== null);
	let stalls = 0;
	for (let i = 0; i + STALL_FRAMES <= places.length; i++) {
		const window = places.slice(i, i + STALL_FRAMES);
		if (Math.abs(window[0] - Math.round(window[0])) > ON_PLACE && window.every((p) => Math.abs(p - window[0]) < 0.002)) {
			stalls++;
			i += STALL_FRAMES;
		}
	}
	const astray = rests.filter((r) => r.seen !== r.expected);
	const faults = frameFaults(shown);
	return {
		recording: file.split("/").pop(),
		strokes: ruled.length,
		rests: rests.length,
		astray: astray.slice(0, 5),
		allRests: rests,
		ruleAgrees,
		stalls,
		faults,
		frames: shown.length,
		ok: ruleAgrees && astray.length === 0 && stalls === 0 && faults.length === 0,
	};
}

/**
 * Where the screen stands once it has come to rest, as a person reads it: the place (0 Inbox–Soon, 1 Soon–Now,
 * 2 Now–calendar) where the strip stands, and past it the day, by the calendar's title.
 */
async function standing(cdp) {
	const read = () =>
		cdp.eval(`(() => {
			const t = document.querySelector(".tc-ribbon-track"), r = document.querySelector(".tc-ribbon");
			const cols = t ? t.querySelectorAll(":scope > .tc-stage-col") : [];
			if (!t || !r || cols.length < 2) return null;
			const step = cols[1].getBoundingClientRect().left - cols[0].getBoundingClientRect().left;
			return { place: (r.getBoundingClientRect().left - t.getBoundingClientRect().left) / step, day: document.querySelector(".tc-day-title")?.textContent ?? null, moving: document.querySelectorAll(".tc-day-slide").length > 1 };
		})()`);
	const until = performance.now() + SETTLE_MS;
	let last = await read();
	for (;;) {
		await sleep(80);
		const now = await read();
		const still = now && last && !now.moving && Math.abs(now.place - Math.round(now.place)) < ON_PLACE && Math.abs(now.place - last.place) < 0.001 && now.day === last.day;
		last = now;
		if (still || performance.now() > until) break;
	}
	if (!last) return null;
	const at = Math.round(last.place);
	return at + (at === 2 ? dayOffset(last.day) : 0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** How many days after today the calendar's title is: Today 0, Tomorrow 1, Yesterday -1, «Fri, 20 Nov» by its date. */
function dayOffset(title) {
	if (title === "Today") return 0;
	if (title === "Tomorrow") return 1;
	if (title === "Yesterday") return -1;
	const m = /(\d+) (\w{3})(?: (\d{4}))?$/.exec(title ?? "");
	if (!m) return 0;
	const now = new Date(Date.now() - 5 * 3600_000);
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const date = new Date(m[3] ? Number(m[3]) : today.getFullYear(), MONTHS.indexOf(m[2]), Number(m[1]));
	return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}
