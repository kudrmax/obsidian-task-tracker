/**
 * The trackpad's self-test: real macOS scroll events, with the trackpad's phases, played into a test Obsidian's own
 * window, so the plugin's trackpad module (native/trackpad) hears touch and lift as from real fingers and the ribbon's
 * trackpad path runs end to end (Decision 194 of docs/superpowers/specs/2026-11-18-ui-engine.md).
 *
 *   node scripts/trackpad-selftest.mjs --port 9496 [--json <file>] [gesture ...]
 *
 * It connects over the DevTools Protocol to the test Obsidian listening on `--port`, refuses ~/Obsidian and Obsidian's
 * own profile, loads native/trackpad-selftest/selftest.node into that Obsidian's main process
 * (`require("electron").remote.require`), opens Task Calendar and plays each named gesture (all when none is named):
 * the module posts the events through `-[NSWindow sendEvent:]` into that process's own window only, never the system's
 * event stream, so nothing else on the Mac sees them and no window takes the focus. Each gesture is checked against
 * the ribbon's rules: what the module heard (its touch and lift reach the page over its IPC channel), where the columns
 * stood while the fingers rested, and where they landed. Exit code 1 when a check fails.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const NATIVE = path.join(ROOT, "native", "trackpad-selftest");

/** The committed build, copied under its source's hash: a process keeps a module it loaded, so a rebuild needs a new path. */
function addon() {
	const { sha256 } = JSON.parse(readFileSync(path.join(NATIVE, "selftest.node.json"), "utf8"));
	const copy = path.join(tmpdir(), `task-calendar-trackpad-selftest-${sha256.slice(0, 12)}.node`);
	if (!existsSync(copy)) copyFileSync(path.join(NATIVE, "selftest.node"), copy);
	return copy;
}
const ADDON = addon();
const PLUGIN = "task-calendar";
const CHANNEL = "task-calendar:trackpad";

const PHASE = { none: 0, began: 1, changed: 2, ended: 4, cancelled: 8, mayBegin: 128 };
const MOMENTUM = { none: 0, began: 1, changed: 2, ended: 3 };
const FRAME = 8;
const MOMENTUM_FRAME = 8.3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
	#ws;
	#id = 0;
	#pending = new Map();
	#listeners = new Map();

	constructor(ws) {
		this.#ws = ws;
		ws.onmessage = (message) => {
			const msg = JSON.parse(message.data);
			if (msg.id && this.#pending.has(msg.id)) {
				const { resolve, reject } = this.#pending.get(msg.id);
				this.#pending.delete(msg.id);
				if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
				else resolve(msg.result);
			} else if (msg.method) for (const listener of this.#listeners.get(msg.method) ?? []) listener(msg.params);
		};
	}

	static async connect(port) {
		const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
		const page = list.find((target) => target.type === "page" && target.url.startsWith("app://obsidian.md/index.html"));
		if (!page) throw new Error(`no Obsidian window on port ${port}`);
		const ws = new WebSocket(page.webSocketDebuggerUrl);
		await new Promise((resolve, reject) => {
			ws.onopen = resolve;
			ws.onerror = reject;
		});
		return new Cdp(ws);
	}

	send(method, params = {}) {
		const id = ++this.#id;
		return new Promise((resolve, reject) => {
			this.#pending.set(id, { resolve, reject });
			this.#ws.send(JSON.stringify({ id, method, params }));
		});
	}

	on(method, listener) {
		this.#listeners.set(method, [...(this.#listeners.get(method) ?? []), listener]);
	}

	async eval(expression) {
		const result = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
		if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? JSON.stringify(result.exceptionDetails));
		return result.result.value;
	}

	close() {
		this.#ws.close();
	}
}

/** A step macOS sends: [phase, momentum phase, dx, dy, ms after the step before]. */
const step = (phase, momentum, dx, dy, after) => [phase, momentum, dx, dy, after];
const touch = (dx = 0, dy = 0) => [step(PHASE.mayBegin, 0, 0, 0, 0), step(PHASE.began, 0, dx, dy, 30)];
const move = (n, dx, dy = 0, frame = FRAME) => Array.from({ length: n }, () => step(PHASE.changed, 0, dx, dy, frame));
const lift = (after = FRAME) => [step(PHASE.ended, 0, 0, 0, after)];
const momentum = (n, first, decay = 0.9) => [
	step(0, MOMENTUM.began, first, 0, 9),
	...Array.from({ length: n }, (_, i) => step(0, MOMENTUM.changed, Math.sign(first) * Math.max(1, Math.round(Math.abs(first) * decay ** (i + 1))), 0, MOMENTUM_FRAME)),
	step(0, MOMENTUM.ended, 0, 0, MOMENTUM_FRAME),
];
const fling = (way) => [...touch(-5 * way), ...move(10, -12 * way), ...lift(), ...momentum(40, -20 * way)];

/**
 * The gestures: `from` the place the ribbon stands at first, counted back from today's calendar (0 the day and its
 * calendar, 1 the place before it: Soon, or This week with Soon split), `steps` what macOS sends (a function of the
 * column's width where the way the fingers go is what the rule weighs), `expect` where it lands, by the same count or
 * by the titles a person sees, `check` what else the rules say of the frames. Every place is read from the screen, so
 * the gestures run alike with Soon whole or split.
 */
const GESTURES = {
	"fling-left": {
		says: "a fling towards the calendar: one place on, the momentum moves nothing",
		from: 1,
		steps: fling(1),
		expect: { back: 0 },
		check: [oneWay, momentumMovesNothing],
	},
	"fling-right": {
		says: "a fling back from the calendar: one place back",
		from: 0,
		steps: fling(-1),
		expect: { back: 1 },
		check: [oneWay, momentumMovesNothing],
	},
	"fling-left-lists": {
		says: "a fling on from two places before the calendar (This month and This week with Soon split): one place on",
		from: 2,
		steps: fling(1),
		expect: { back: 1 },
		check: [oneWay, momentumMovesNothing],
	},
	"fling-right-lists": {
		says: "a fling back from the place before the calendar (This week and the day with Soon split): one place back",
		from: 1,
		steps: fling(-1),
		expect: { back: 2 },
		check: [oneWay, momentumMovesNothing],
	},
	"hold-and-lift": {
		says: "drag past half a column, rest the fingers 600 ms, lift: the columns stay under the fingers, then land on the nearest place",
		from: 1,
		steps: (column) => [...touch(-2), ...move(Math.ceil((column * 0.6) / 10), -10), ...lift(600)],
		expect: { back: 0 },
		check: [heldWhileResting],
	},
	catch: {
		says: "a fling, then the fingers catch the landing and pull back: the columns stop at the touch and land back where they began",
		from: 1,
		steps: [...touch(-5), ...move(10, -12), ...lift(), ...momentum(4, -20), step(PHASE.mayBegin, 0, 0, 0, 40), step(PHASE.began, 0, 3, 0, 30), ...move(14, 14), ...lift()],
		expect: { back: 1 },
		check: [stoppedAtCatch],
	},
	"slow-drag": {
		says: "a slow drag past half a column, lifted without speed: lands on the nearest place",
		from: 1,
		steps: (column) => [...touch(-2), ...move(Math.ceil((column * 0.6) / 5), -5, 0, 16), ...lift(120)],
		expect: { back: 0 },
		check: [oneWay],
	},
	"day-turn": {
		says: "past the calendar a fling turns the day: the columns stay, the day's page turns to tomorrow",
		from: 0,
		steps: [...touch(-6), ...move(10, -14), ...lift(), ...momentum(20, -20)],
		expect: { titles: ["Tomorrow"] },
		check: [stripStill],
	},
	"day-back": {
		says: "and a fling back turns it to today",
		from: null,
		steps: [...touch(6), ...move(10, 14), ...lift(), ...momentum(20, 20)],
		expect: { back: 0 },
		check: [stripStill],
	},
	"vertical-then-horizontal": {
		says: "a stroke that starts down and turns sideways: left to the lists, no column moves",
		from: 1,
		steps: [...touch(0, -3), ...move(10, -1, -15), ...move(10, -20, 0), ...lift()],
		expect: { back: 1 },
		check: [stripStill, leftToTheLists],
	},
	"horizontal-then-vertical": {
		says: "a stroke that starts sideways and turns down: no list scrolls",
		from: 1,
		steps: [...touch(-6), step(PHASE.changed, 0, -8, 0, FRAME), step(PHASE.changed, 0, -6, -1, FRAME), step(PHASE.changed, 0, -2, -10, FRAME), ...move(8, 0, -20), ...lift()],
		expect: { back: 1 },
		check: [keptFromTheLists],
	},
};

function oneWay(run) {
	const xs = run.frames.map((f) => f.x);
	const way = Math.sign(xs.at(-1) - xs[0]);
	const back = xs.some((x, i) => i > 0 && Math.sign(x - xs[i - 1]) === -way && Math.abs(x - xs[i - 1]) > 0.5);
	return back ? "the columns went back on their way" : null;
}

function momentumMovesNothing(run) {
	const began = run.signals.find((s) => s.kind === "momentumBegan");
	return began ? null : "the module heard no momentum";
}

function heldWhileResting(run) {
	const up = run.signals.find((s) => s.kind === "up");
	if (!up) return "the module heard no lift";
	const resting = run.frames.filter((f) => f.t > up.t - 550 && f.t < up.t - 20).map((f) => f.x);
	if (resting.length < 20) return `only ${resting.length} frames while the fingers rested`;
	const spread = Math.max(...resting) - Math.min(...resting);
	run.note = `${resting.length} frames resting, columns at ${resting[0].toFixed(1)} px within ${spread.toFixed(2)} px`;
	return spread > 0.5 ? `the columns moved ${spread.toFixed(1)} px while the fingers rested` : null;
}

function stoppedAtCatch(run) {
	const second = run.signals.filter((s) => s.kind === "down")[1];
	if (!second) return "the module heard no second touch";
	const near = run.frames.filter((f) => f.t >= second.t && f.t <= second.t + 30).map((f) => f.x);
	if (near.length < 2) return "no frames at the catch";
	const spread = Math.max(...near) - Math.min(...near);
	run.note = `caught at ${near[0].toFixed(1)} px, still within ${spread.toFixed(2)} px for 30 ms`;
	return spread > 0.5 ? `the columns moved ${spread.toFixed(1)} px after the catch` : null;
}

function stripStill(run) {
	const xs = run.frames.map((f) => f.x);
	const spread = Math.max(...xs) - Math.min(...xs);
	return spread > 30 ? `the columns moved ${spread.toFixed(0)} px` : null;
}

/**
 * Whether the ribbon left the stroke's wheel events to the lists (no `preventDefault`), as CLAUDE.md says the check reads.
 * The scrolling itself is the browser's and needs the window drawn on the screen (a window in the background or covered
 * by others scrolls nothing it is sent, whatever `visibilityState` says), so a list's own scroll is reported, never required.
 */
function leftToTheLists(run) {
	const free = run.wheels.slice(-10).filter((w) => !w.prevented).length;
	run.note = `the last 10 wheel events: ${free} left to the lists; list scrolled ${run.scrolled} px (the browser scrolls only a window drawn on the screen)`;
	return free < 10 ? `the ribbon kept ${10 - free} of the stroke's last 10 wheel events from the lists` : null;
}

function keptFromTheLists(run) {
	const free = run.wheels.filter((w) => !w.prevented).length;
	run.note = `${run.wheels.length - free} of ${run.wheels.length} wheel events kept from scrolling`;
	if (free > 0) return `${free} wheel events of a sideways stroke were left to scroll the lists`;
	return run.scrolled === 0 ? null : `a list scrolled ${run.scrolled} px`;
}

const PAGE_TITLES = `(() => {
	const view = document.querySelector(".task-calendar");
	if (!view) return [];
	const box = view.getBoundingClientRect();
	return [...view.querySelectorAll(".tc-stage-head .tc-head-title, .tc-pane-head .tc-head-title")]
		.map((el) => ({ el, r: el.getBoundingClientRect() }))
		.filter(({ r }) => r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1)
		.filter(({ el, r }) => {
			for (let up = el.parentElement; up && up !== view; up = up.parentElement) {
				if (getComputedStyle(up).overflowX === "visible") continue;
				const c = up.getBoundingClientRect();
				if (r.right <= c.left + 1 || r.left >= c.right - 1) return false;
			}
			return true;
		})
		.sort((a, b) => a.r.left - b.r.left)
		.map(({ el }) => el.textContent.trim());
})()`;

/** The ribbon's places on the screen: as many as the wheel's icons less one (the calendar's icon shares the day's place). */
const PLACES = `document.querySelectorAll(".task-calendar > .tc-seg .tc-seg-view .tc-seg-icon").length - 1`;

/** The ribbon `back` places before today's calendar: back to its first place, then on, a step a key, as a key steps it. */
async function standAt(cdp, back) {
	const places = await cdp.eval(PLACES);
	if (back >= places) throw new Error(`the ribbon has ${places} places, none ${back} back from the calendar`);
	for (let i = 0; i < places + 6; i++) {
		await cdp.eval(`app.commands.executeCommandById("${PLUGIN}:step-back")`);
		await sleep(120);
	}
	await sleep(700);
	for (let i = 0; i < places - 1 - back; i++) {
		await cdp.eval(`app.commands.executeCommandById("${PLUGIN}:step-on")`);
		await sleep(700);
	}
}

/** The titles a person sees at each place, counted back from today's calendar: what `expect` compares with. */
async function titlesByPlace(cdp) {
	const places = await cdp.eval(PLACES);
	const titles = [];
	for (let back = 0; back < places; back++) {
		await standAt(cdp, back);
		titles.push(await cdp.eval(PAGE_TITLES));
	}
	return titles;
}

/** A column's width, px: half the ribbon, as a swipe's place is drawn. */
const COLUMN = `document.querySelector(".task-calendar .tc-ribbon").getBoundingClientRect().width / 2`;

async function play(cdp, gesture) {
	const steps = typeof gesture.steps === "function" ? gesture.steps(await cdp.eval(COLUMN)) : gesture.steps;
	const length = steps.reduce((sum, s) => sum + s[4], 0);
	return cdp.eval(`(async () => {
		const electron = require("electron");
		const remote = electron.remote;
		const lists = [...document.querySelectorAll(".task-calendar [data-list]")];
		lists.forEach((l) => (l.scrollTop = 0));
		await new Promise((ok) => setTimeout(ok, 300));
		const track = document.querySelector(".task-calendar .tc-ribbon-track");
		const ribbon = track.parentElement.getBoundingClientRect();
		const zoom = electron.webFrame.getZoomFactor();
		const t0 = performance.now();
		const frames = [];
		let on = true;
		const frame = () => {
			if (!on) return;
			frames.push({ t: performance.now() - t0, x: track.getBoundingClientRect().left });
			requestAnimationFrame(frame);
		};
		requestAnimationFrame(frame);
		const signals = [];
		const heard = (_, s) => signals.push({ ...s, kind: s.kind, t: performance.now() - t0 });
		electron.ipcRenderer.on(${JSON.stringify(CHANNEL)}, heard);
		const wheels = [];
		const wheel = (e) => wheels.push({ t: performance.now() - t0, stamp: e.timeStamp - t0, dx: e.deltaX, dy: e.deltaY, prevented: e.defaultPrevented });
		document.addEventListener("wheel", wheel, { passive: true });
		const selftest = remote.require(${JSON.stringify(ADDON)});
		selftest.play(remote.getCurrentWindow().getNativeWindowHandle(), (ribbon.left + ribbon.width / 4) * zoom, (ribbon.top + ribbon.height / 2) * zoom, ${JSON.stringify(steps)});
		await new Promise((ok) => setTimeout(ok, ${Math.round(length) + 900}));
		on = false;
		electron.ipcRenderer.removeListener(${JSON.stringify(CHANNEL)}, heard);
		document.removeEventListener("wheel", wheel);
		return { frames, signals, wheels, visible: document.visibilityState === "visible", scrolled: Math.max(0, ...lists.map((l) => Math.round(l.scrollTop))) };
	})()`);
}

function args(argv) {
	const names = [];
	let port = null;
	let json = null;
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--port") port = Number(argv[++i]);
		else if (argv[i] === "--json") json = argv[++i];
		else names.push(argv[i]);
	}
	if (!port) throw new Error("usage: node scripts/trackpad-selftest.mjs --port <test Obsidian's debugging port> [gesture ...]");
	for (const name of names) if (!GESTURES[name]) throw new Error(`no gesture «${name}»: ${Object.keys(GESTURES).join(", ")}`);
	return { port, json, names: names.length ? names : Object.keys(GESTURES) };
}

async function refuseMaxsObsidian(cdp) {
	const where = await cdp.eval(`({ vault: app.vault.adapter.basePath, userData: require("electron").remote.app.getPath("userData") })`);
	const home = homedir();
	if (path.resolve(where.vault) === path.join(home, "Obsidian")) throw new Error(`refused: ${where.vault} is Max's vault`);
	if (path.resolve(where.userData) === path.join(home, "Library", "Application Support", "obsidian")) throw new Error("refused: this Obsidian runs on Obsidian's own profile, not a test one");
	return where;
}

const { port, json, names } = args(process.argv.slice(2));
const cdp = await Cdp.connect(port);
const where = await refuseMaxsObsidian(cdp);
const logs = [];
cdp.on("Runtime.consoleAPICalled", (p) => {
	const line = p.args.map((a) => a.value ?? a.description).join(" ");
	if (line.includes(`[${PLUGIN}]`)) logs.push(line);
});
await cdp.send("Runtime.enable");
await sleep(300);
const replayed = logs.length;
await cdp.eval(`(async () => {
	require("electron").remote.getCurrentWebContents().setBackgroundThrottling(false);
	await app.plugins.disablePlugin("${PLUGIN}");
	await app.plugins.enablePlugin("${PLUGIN}");
	await new Promise((ok) => setTimeout(ok, 800));
	app.commands.executeCommandById("${PLUGIN}:open");
	await new Promise((ok) => setTimeout(ok, 1200));
	const leaf = app.workspace.getLeavesOfType("task-calendar")[0] ?? app.workspace.getMostRecentLeaf();
	if (leaf) app.workspace.setActiveLeaf(leaf, { focus: false });
	return 1;
})()`);
await sleep(500);
const reload = logs.slice(replayed).filter((line) => line.includes("trackpad"));
const native = reload.find((line) => line.includes("trackpad: native module"));
console.log(`vault ${where.vault}`);
console.log(`plugin log on its reload: ${reload.join(" | ") || "(no trackpad line)"}`);
let failed = !native;
if (!native) console.log("FAIL the plugin did not load the native module: the ribbon would read the trackpad by WheelFollow");
const runs = {};
const placeTitles = await titlesByPlace(cdp);
console.log(`places, from today's calendar back: ${placeTitles.map((t) => JSON.stringify(t)).join(" ← ")}`);
for (const name of names) {
	const gesture = GESTURES[name];
	if (gesture.from !== null) await standAt(cdp, gesture.from);
	const expected = gesture.expect.titles ?? placeTitles[gesture.expect.back];
	const run = await play(cdp, gesture);
	runs[name] = run;
	const titles = await cdp.eval(PAGE_TITLES);
	const faults = [];
	const downs = run.signals.filter((s) => s.kind === "down").length;
	const ups = run.signals.filter((s) => s.kind === "up").length;
	if (!downs || !ups) faults.push(`the module heard ${downs} touches and ${ups} lifts`);
	if (JSON.stringify(titles) !== JSON.stringify(expected)) faults.push(`landed on ${JSON.stringify(titles)}, the rules say ${JSON.stringify(expected)}`);
	for (const check of gesture.check) {
		const fault = check(run);
		if (fault) faults.push(fault);
	}
	failed ||= faults.length > 0;
	const xs = run.frames.map((f) => f.x);
	console.log(`\n${faults.length ? "FAIL" : "ok  "} ${name}: ${gesture.says}`);
	console.log(`     module heard ${run.signals.map((s) => `${s.kind}@${Math.round(s.t)}`).join(" ")}`);
	console.log(`     columns ${xs[0].toFixed(1)} → ${xs.at(-1).toFixed(1)} px (min ${Math.min(...xs).toFixed(1)}, max ${Math.max(...xs).toFixed(1)}), lists scrolled ${run.scrolled} px, titles ${JSON.stringify(titles)}`);
	if (run.note) console.log(`     ${run.note}`);
	for (const fault of faults) console.log(`     ${fault}`);
}
if (json) writeFileSync(json, JSON.stringify(runs, null, "\t"));
cdp.close();
process.exit(failed ? 1 : 0);
