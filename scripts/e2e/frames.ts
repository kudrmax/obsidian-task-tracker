/**
 * The frame recorder's verdict (spec §Tests 6): a step's frames, sampled every animation frame in the page (rows' boxes,
 * `document.getAnimations()`) and the animations the CDP Animation domain saw start, judged by the failure rules:
 * motion without a cause, single rows moving across a context, overshoot, a rest more than 0.5 px off, gaps or overlaps,
 * a swipe landing two places away; and the shapes of Max's past bugs: cards flying in on a project switch, a row that
 * jumps and returns under a lift, a region that jerks back and forth, a screen that never settles, a ribbon resting off
 * its column's edge. Each row is judged from the frame it first shows in. Pure: `tests/e2e/frames.test.ts` proves each
 * rule on frame logs made to reproduce each bug.
 */

export interface Row {
	readonly key: string;
	readonly list: string;
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
	/** The row right before it in the DOM, if it is a row. */
	readonly prev: string | null;
}

export interface PageAnimation {
	readonly name: string;
	readonly kind: string;
	readonly state: string;
	readonly target: string | null;
	/** The row the animated element is in, null for anything else. */
	readonly row: string | null;
}

export interface Place {
	readonly column: string | null;
	readonly index: number | null;
	readonly day: string | null;
	/** How far the leftmost column stands from the stage's edge it snaps to, px; null without a ribbon. */
	readonly snapOff?: number | null;
}

export interface Frame {
	readonly t: number;
	readonly animations: readonly PageAnimation[];
	readonly rows: readonly Row[];
	readonly place: Place | null;
}

/** What a step says caused its motion. */
export type Cause =
	/** Nothing: the screen must stand still (a check that nothing moves on its own). */
	| "none"
	/** Another mode, project or filter: drawn in place, no row moves or animates. */
	| "context"
	/** A place or day change: the region moves as a whole, each column as one. */
	| "swipe"
	/** An interaction's declared motions: a lift, a drop, the panel's slide, a menu. */
	| "interaction";

export interface StepLog {
	readonly name: string;
	readonly cause: Cause;
	readonly frames: readonly Frame[];
	/** Animations the CDP Animation domain saw start during the step. */
	readonly started: readonly { readonly name: string; readonly type: string }[];
	/** The rows sampled again once the screen was quiet for a while after the step. */
	readonly rest: readonly Row[];
	/** The screen came to rest after the step (nothing animating, the rows still) within its bound. */
	readonly settled: boolean;
	/** The card gap the CSS says (`--tc-card-gap`), px. */
	readonly gap: number;
	/** The places a swipe must move the ribbon by (+1 forward, -1 back). */
	readonly expectPlaces?: number;
	/** Row keys the step carries: they follow the finger, exempt from the motion rules. */
	readonly carried?: readonly string[];
	/** The rows the step may move (key prefixes), or every row; everything else must stand still. Default: every row. */
	readonly moves?: readonly string[] | "all";
	/** The step must move something (a drag, a swipe): a step whose gesture did nothing fails, so no rule passes on an empty recording. */
	readonly expectMotion?: boolean;
	/** Animation names a `none` step tolerates (Obsidian's own, a caret). */
	readonly tolerated?: readonly string[];
	/** The most a moving row may travel between two frames, px; more is a jerk. Default 120. */
	readonly maxStep?: number;
}

const PX = 0.5;
const near = (a: number, b: number) => Math.abs(a - b) <= PX;
const sameBox = (a: Pick<Row, "x" | "y" | "w" | "h">, b: Pick<Row, "x" | "y" | "w" | "h">) => near(a.x, b.x) && near(a.y, b.y) && near(a.w, b.w) && near(a.h, b.h);
const byKey = (rows: readonly Row[]) => new Map(rows.map((r) => [r.key, r]));

/** A row's boxes frame by frame, from the frame it first shows in. */
interface Track {
	readonly key: string;
	readonly boxes: readonly { readonly frame: number; readonly row: Row }[];
}

function tracks(step: StepLog): Track[] {
	const all = new Map<string, { frame: number; row: Row }[]>();
	step.frames.forEach((f, frame) => {
		for (const row of f.rows) {
			const list = all.get(row.key) ?? [];
			list.push({ frame, row });
			all.set(row.key, list);
		}
	});
	const carried = new Set(step.carried ?? []);
	return [...all.entries()].filter(([key]) => !carried.has(key)).map(([key, boxes]) => ({ key, boxes }));
}

const first = (t: Track) => t.boxes[0].row;
const last = (t: Track) => t.boxes[t.boxes.length - 1].row;
const mayMove = (step: StepLog, key: string) => step.moves === undefined || step.moves === "all" || step.moves.some((prefix) => key.startsWith(prefix));

function unsettled(step: StepLog): string[] {
	return step.settled ? [] : ["the screen never came to rest"];
}

function motionWithoutCause(step: StepLog): string[] {
	if (step.cause !== "none") return [];
	const out: string[] = [];
	const tolerated = (name: string) => (step.tolerated ?? []).some((t) => name.includes(t));
	const anims = new Set(step.frames.flatMap((f) => f.animations.map((a) => `${a.kind} ${a.name} on ${a.target}`)).filter((a) => !tolerated(a)));
	for (const a of anims) out.push(`motion without a cause: ${a}`);
	for (const a of step.started) if (!tolerated(a.name)) out.push(`motion without a cause: ${a.type} ${a.name} started`);
	const moved = tracks(step).find((t) => t.boxes.some((b) => !sameBox(b.row, first(t))));
	if (moved) out.push(`motion without a cause: ${moved.key} moved`);
	return out;
}

/** A context change draws in place: no row animates (no card flies in from a corner, none fades and slides). */
function rowsAnimatedAcrossContext(step: StepLog): string[] {
	if (step.cause !== "context") return [];
	const animated = [...new Set(step.frames.flatMap((f) => f.animations.filter((a) => a.row !== null).map((a) => `${a.row} (${a.kind} ${a.name})`)))];
	return animated.length ? [`rows animated across a context: ${animated.slice(0, 3).join("; ")}`] : [];
}

/** Rows standing, in a frame, between where they first showed and where they end: what is moving then, with its offset and column. */
function inBetween(step: StepLog, frame: number): { key: string; column: string; dx: number; dy: number }[] {
	return tracks(step).flatMap((t) => {
		const at = t.boxes.find((b) => b.frame === frame);
		if (!at || sameBox(at.row, first(t)) || sameBox(at.row, last(t))) return [];
		return [{ key: t.key, column: at.row.list.split("#")[0], dx: at.row.x - first(t).x, dy: at.row.y - first(t).y }];
	});
}

function rowsAcrossContext(step: StepLog): string[] {
	if (step.cause !== "context" && step.cause !== "swipe") return [];
	for (let i = 1; i < step.frames.length - 1; i++) {
		const moving = inBetween(step, i);
		if (moving.length === 0) continue;
		if (step.cause === "context") return [`single rows moving across a context at frame ${i}: ${moving.slice(0, 3).map((m) => m.key).join("; ")}`];
		/** A place change moves each column as one (the columns may change their widths as they go: RibbonColumns). */
		const whole = moving.every((m) => {
			const lead = moving.find((o) => o.column === m.column)!;
			return Math.abs(m.dx - lead.dx) <= 1 && Math.abs(m.dy - lead.dy) <= 1;
		});
		if (!whole) return [`single rows moving across a context at frame ${i}: ${moving.slice(0, 3).map((m) => `${m.key} by ${m.dx.toFixed(1)},${m.dy.toFixed(1)}`).join("; ")}`];
	}
	return [];
}

/** What the step does not move stands still; a row that ends where it began never left it (no jump and return under a lift). */
function stillness(step: StepLog): string[] {
	const out: string[] = [];
	for (const t of tracks(step)) {
		const start = first(t);
		const off = t.boxes.find((b) => !sameBox(b.row, start));
		if (!off) continue;
		if (!mayMove(step, t.key)) out.push(`${t.key} moved though the step moves only ${(step.moves as readonly string[]).join(", ") || "nothing"} (frame ${off.frame})`);
		else if (sameBox(last(t), start)) out.push(`${t.key} jumped ${Math.max(Math.abs(off.row.x - start.x), Math.abs(off.row.y - start.y)).toFixed(1)} px and came back (frame ${off.frame})`);
	}
	return out;
}

function overshoot(step: StepLog): string[] {
	const out: string[] = [];
	for (const t of tracks(step)) {
		const [start, end] = [first(t), last(t)];
		for (const axis of ["x", "y"] as const) {
			const travel = end[axis] - start[axis];
			if (Math.abs(travel) <= PX) continue;
			const most = Math.max(...t.boxes.map((b) => (b.row[axis] - end[axis]) * Math.sign(travel)));
			if (most > PX) {
				out.push(`overshoot: ${t.key} went ${most.toFixed(1)} px past its rest on ${axis}`);
				break;
			}
		}
	}
	return out;
}

/** A moving row goes one way and smoothly: no turn back (a jerk), no leap between two frames. */
function continuity(step: StepLog): string[] {
	if (step.cause === "context" || step.cause === "none") return [];
	const maxStep = step.maxStep ?? 120;
	const out: string[] = [];
	for (const t of tracks(step)) {
		for (const axis of ["x", "y"] as const) {
			let direction = 0;
			let problem: string | null = null;
			for (let i = 1; i < t.boxes.length && !problem; i++) {
				if (t.boxes[i].frame !== t.boxes[i - 1].frame + 1) continue;
				const d = t.boxes[i].row[axis] - t.boxes[i - 1].row[axis];
				if (Math.abs(d) > maxStep) problem = `leapt ${d.toFixed(0)} px on ${axis} between frames ${i - 1} and ${i}`;
				else if (Math.abs(d) > PX) {
					if (direction !== 0 && Math.sign(d) !== direction) problem = `turned back on ${axis} at frame ${t.boxes[i].frame}`;
					direction = Math.sign(d);
				}
			}
			if (problem) {
				out.push(`a jerk: ${t.key} ${problem}`);
				break;
			}
		}
	}
	return out;
}

function restOff(step: StepLog): string[] {
	const end = byKey(step.frames[step.frames.length - 1].rows);
	return step.rest.flatMap((r) => {
		const at = end.get(r.key);
		if (!at || sameBox(at, r)) return [];
		return [`a rest off: ${r.key} ended at ${at.x.toFixed(1)},${at.y.toFixed(1)} and settled at ${r.x.toFixed(1)},${r.y.toFixed(1)}`];
	});
}

/** A swipe rests with its column on the stage's edge, not where the motion happened to stop. */
function snap(step: StepLog): string[] {
	if (step.expectPlaces === undefined) return [];
	const off = step.frames[step.frames.length - 1].place?.snapOff;
	if (off === null || off === undefined) return ["a swipe ended where no column stands"];
	return off > PX ? [`the ribbon rests ${off.toFixed(1)} px off its column's edge`] : [];
}

function gapsAndOverlaps(step: StepLog): string[] {
	const rows = step.rest;
	const keys = byKey(rows);
	const out: string[] = [];
	for (const row of rows) {
		const prev = row.prev ? keys.get(row.prev) : undefined;
		if (prev && prev.list === row.list) {
			const gap = row.y - (prev.y + prev.h);
			if (Math.abs(gap - step.gap) > PX) out.push(`a ${gap < step.gap ? "gap too small" : "gap"}: ${gap.toFixed(1)} px between ${prev.key} and ${row.key}, the card gap is ${step.gap}`);
		}
	}
	for (let i = 0; i < rows.length; i++)
		for (let j = i + 1; j < rows.length; j++) {
			const [a, b] = [rows[i], rows[j]];
			if (a.list !== b.list) continue;
			const across = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
			const down = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
			if (across > PX && down > PX) out.push(`an overlap: ${a.key} and ${b.key} by ${down.toFixed(1)} px`);
		}
	return out;
}

function swipeLanding(step: StepLog): string[] {
	if (step.expectPlaces === undefined) return [];
	const before = step.frames[0].place?.index;
	const after = step.frames[step.frames.length - 1].place?.index;
	if (before === null || before === undefined || after === null || after === undefined) return [`a swipe's place unknown (${before} → ${after})`];
	return after - before === step.expectPlaces ? [] : [`a swipe landed ${after - before} places away, not ${step.expectPlaces}`];
}

function nothingMoved(step: StepLog): string[] {
	if (!step.expectMotion) return [];
	const moved = tracks(step).some((t) => t.boxes.some((b) => !sameBox(b.row, first(t)))) || step.frames.some((f) => f.animations.length > 0) || (step.carried ?? []).length > 0;
	const firstRows = byKey(step.frames[0].rows);
	const changed = step.frames[0].rows.length !== step.rest.length || step.rest.some((r) => !firstRows.has(r.key) || !sameBox(firstRows.get(r.key)!, r));
	return moved || changed ? [] : ["the gesture moved nothing"];
}

/** A row that leaves the screen for some frames and comes back: a remount drawn as a flash (the old one gone, the new one a frame or more later). */
function flash(step: StepLog): string[] {
	const out: string[] = [];
	for (const t of tracks(step)) {
		for (let i = 1; i < t.boxes.length; i++) {
			const [before, after] = [t.boxes[i - 1].frame, t.boxes[i].frame];
			if (after > before + 1) {
				out.push(`a flash: ${t.key} was gone for ${after - before - 1} frame${after - before - 1 === 1 ? "" : "s"} (${before + 1}–${after - 1}) and came back`);
				break;
			}
		}
	}
	return out;
}

export const FRAME_RULES = { unsettled, nothingMoved, flash, motionWithoutCause, rowsAnimatedAcrossContext, rowsAcrossContext, stillness, overshoot, continuity, restOff, snap, gapsAndOverlaps, swipeLanding };

/** Every failure of a step, by the rules of §Tests 6. */
export function judge(step: StepLog): string[] {
	return Object.values(FRAME_RULES).flatMap((rule) => rule(step));
}

/** One frame of a budget run, from the trace: when it began, how long it took to the next, the script run in it. */
export interface BudgetFrame {
	readonly start: number;
	readonly interval: number;
	readonly scriptMs: number;
}

export interface Budget {
	readonly frames: readonly BudgetFrame[];
	/** The page's own script events in the trace (the harness's evaluations, its frame sampler and the bare frame callbacks left out). */
	readonly scriptEvents: number;
	/** Every main-thread task over 16 ms, from the trace (not only the 50 ms the page's PerformanceObserver tells). */
	readonly longTasks: readonly { readonly t: number; readonly ms: number }[];
}

/** The budget (§Tests 6): under 8 ms of script in any frame that ran script, no task over 16 ms. */
export function judgeBudget(b: Budget): string[] {
	const out: string[] = [];
	if (b.frames.length === 0) out.push("the trace holds no frame: the gesture was not traced, or the page drew nothing");
	if (b.scriptEvents === 0) out.push("the trace holds no script of the page: the gesture ran nothing, or the trace missed the page's thread");
	const worked = b.frames.filter((f) => f.scriptMs > 0);
	const worst = worked.reduce((m, f) => Math.max(m, f.scriptMs), 0);
	if (worst >= 8) out.push(`${worst.toFixed(1)} ms of script in a frame (budget 8)`);
	for (const t of b.longTasks) if (t.ms > 16) out.push(`a long task of ${t.ms.toFixed(0)} ms`);
	return out;
}

export function budgetSummary(b: Budget): string {
	const worked = b.frames.filter((f) => f.scriptMs > 0);
	const average = worked.length ? worked.reduce((s, f) => s + f.scriptMs, 0) / worked.length : 0;
	const worst = worked.reduce((m, f) => Math.max(m, f.scriptMs), 0);
	const longest = b.frames.reduce((m, f) => Math.max(m, f.interval), 0);
	return `${b.frames.length} frames, script ${average.toFixed(2)} ms average over the ${worked.length} that ran script, ${worst.toFixed(1)} ms at most; the longest frame ${longest.toFixed(0)} ms; ${b.longTasks.length} tasks over 16 ms, the longest ${b.longTasks.reduce((m, t) => Math.max(m, t.ms), 0).toFixed(0)} ms`;
}

interface TraceEvent {
	readonly name: string;
	readonly ph: string;
	readonly ts: number;
	readonly dur?: number;
	readonly pid: number;
	readonly tid: number;
	readonly args?: { readonly name?: string; readonly data?: { readonly message?: string; readonly functionName?: string } };
}

/** The marks every harness evaluation leaves in a trace (`Cdp.eval`, `console.timeStamp`) and its frame sampler's function (`page.ts`). */
export const HARNESS = { evalBegin: "e2e:eval", evalEnd: "e2e:evaled", sampler: "__e2eTick" } as const;

type Span = readonly [number, number];

/** The union of spans, sorted and merged: nested ones counted once. */
function union(spans: readonly Span[]): [number, number][] {
	const out: [number, number][] = [];
	for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
		const top = out[out.length - 1];
		if (top && s <= top[1]) top[1] = Math.max(top[1], e);
		else out.push([s, e]);
	}
	return out;
}

/** `spans` with `cut` taken out of them. */
function minus(spans: readonly Span[], cut: readonly Span[]): [number, number][] {
	let rest: [number, number][] = spans.map(([s, e]) => [s, e]);
	for (const [cs, ce] of cut)
		rest = rest.flatMap(([s, e]): [number, number][] => {
			if (ce <= s || cs >= e) return [[s, e]];
			return [...(cs > s ? [[s, cs] as [number, number]] : []), ...(ce < e ? [[ce, e] as [number, number]] : [])];
		});
	return rest;
}

const SCRIPT_EVENTS = new Set(["FunctionCall", "EvaluateScript", "v8.compile", "V8.Execute", "RunMicrotasks", "TimerFire", "FireAnimationFrame", "EventDispatch", "v8.callFunction"]);

/**
 * The budget from a CDP trace of the gesture: the page's main thread (the renderer's main thread with the most work),
 * its frames (each `FireAnimationFrame`, the recorder asking for every frame), the script run in each (the union of
 * the script events, so nested ones count once) and every task over 16 ms.
 */
export function budgetOfTrace(events: readonly TraceEvent[]): Budget {
	const mains = events.filter((e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain").map((e) => `${e.pid}:${e.tid}`);
	const busiest = mains
		.map((id) => ({ id, n: events.filter((e) => `${e.pid}:${e.tid}` === id && e.ph === "X").length }))
		.sort((a, b) => b.n - a.n)[0]?.id;
	const main = events.filter((e) => `${e.pid}:${e.tid}` === busiest && e.ph === "X" && e.dur !== undefined);
	const starts = main.filter((e) => e.name === "FireAnimationFrame").map((e) => e.ts).sort((a, b) => a - b);
	const marks = events.filter((e) => `${e.pid}:${e.tid}` === busiest && e.name === "TimeStamp").sort((a, b) => a.ts - b.ts);
	const harness: Span[] = [];
	let open: number | null = null;
	for (const m of marks) {
		if (m.args?.data?.message === HARNESS.evalBegin) open = m.ts;
		if (m.args?.data?.message === HARNESS.evalEnd && open !== null) {
			harness.push([open, m.ts]);
			open = null;
		}
	}
	if (open !== null) harness.push([open, Number.POSITIVE_INFINITY]);
	const scriptSpans = main.filter((e) => SCRIPT_EVENTS.has(e.name)).map((e) => [e.ts, e.ts + e.dur!] as const);
	/** An evaluation's own script holds its marks: the whole event goes, with everything run between the marks. */
	const evaluations = scriptSpans.filter(([s, e]) => harness.some(([hs, he]) => s <= he && e >= hs));
	const sampler = main.filter((e) => e.name === "FunctionCall" && e.args?.data?.functionName === HARNESS.sampler).map((e) => [e.ts, e.ts + e.dur!] as const);
	const cut = union([...harness, ...evaluations, ...sampler]);
	const merged = minus(union(scriptSpans), cut).filter(([s, e]) => e > s);
	/** The page's own work: what is left of its script once the harness's is cut, the frame callbacks' wrapper aside. */
	const scriptEvents = main
		.filter((e) => SCRIPT_EVENTS.has(e.name) && e.name !== "FireAnimationFrame")
		.filter((e) => minus([[e.ts, e.ts + e.dur!]], cut).some(([a, b]) => b > a)).length;
	const frames: BudgetFrame[] = [];
	for (let i = 0; i + 1 < starts.length; i++) {
		const [from, to] = [starts[i], starts[i + 1]];
		const script = merged.reduce((sum, [s, e]) => sum + Math.max(0, Math.min(e, to) - Math.max(s, from)), 0);
		frames.push({ start: from / 1000, interval: (to - from) / 1000, scriptMs: script / 1000 });
	}
	const longTasks = main.filter((e) => (e.name === "RunTask" || e.name === "ThreadControllerImpl::RunTask") && e.dur! > 16_000).map((e) => ({ t: e.ts / 1000, ms: e.dur! / 1000 }));
	return { frames, longTasks, scriptEvents };
}

/** A function the CPU profiler sampled inside a task: its own time (the samples it was on top in) and its time with what it called. */
export interface HotFunction {
	readonly fn: string;
	readonly selfMs: number;
	readonly totalMs: number;
}

interface ProfileNode {
	readonly id: number;
	readonly parent?: number;
	readonly callFrame: { readonly functionName: string; readonly url?: string; readonly lineNumber?: number };
}

interface ProfileEvent {
	readonly name: string;
	readonly id?: string;
	readonly pid: number;
	readonly tid: number;
	readonly args?: { readonly data?: { readonly startTime?: number; readonly cpuProfile?: { readonly nodes?: readonly ProfileNode[]; readonly samples?: readonly number[] }; readonly timeDeltas?: readonly number[] } };
}

/** Frames the profiler adds of its own: never a function of the page's. */
const NOT_FUNCTIONS = new Set(["(root)", "(program)", "(idle)", "(garbage collector)"]);

/**
 * The functions the sampling profiler (`disabled-by-default-v8.cpu_profiler`, its `Profile` and `ProfileChunk` events)
 * found inside `span` (µs on the trace's clock), most time first: what a long task spent its time on, by name and place.
 * A sample's time is the gap to the next sample, cut at the span's end; a function on the stack twice (recursion) counts once in its total.
 */
export function hotFunctions(events: readonly ProfileEvent[], span: readonly [number, number]): HotFunction[] {
	const profiles = new Map<string, { start: number; nodes: Map<number, ProfileNode>; samples: number[]; deltas: number[] }>();
	for (const e of events) {
		const key = `${e.pid}:${e.id ?? ""}`;
		if (e.name === "Profile") profiles.set(key, { start: e.args?.data?.startTime ?? 0, nodes: new Map(), samples: [], deltas: [] });
		if (e.name !== "ProfileChunk") continue;
		const p = profiles.get(key);
		const data = e.args?.data;
		if (!p || !data) continue;
		for (const n of data.cpuProfile?.nodes ?? []) p.nodes.set(n.id, n);
		p.samples.push(...(data.cpuProfile?.samples ?? []));
		p.deltas.push(...(data.timeDeltas ?? []));
	}
	const self = new Map<string, number>();
	const total = new Map<string, number>();
	const nameOf = (n: ProfileNode) => `${n.callFrame.functionName || "(anonymous)"} ${(n.callFrame.url ?? "").split("/").pop() ?? ""}:${(n.callFrame.lineNumber ?? -1) + 1}`;
	for (const p of profiles.values()) {
		const times: number[] = [];
		let t = p.start;
		for (const d of p.deltas) times.push((t += d));
		for (let i = 0; i + 1 < p.samples.length; i++) {
			if (times[i] < span[0] || times[i] >= span[1]) continue;
			const ms = (Math.min(times[i + 1], span[1]) - times[i]) / 1000;
			let node = p.nodes.get(p.samples[i]);
			if (!node || NOT_FUNCTIONS.has(node.callFrame.functionName)) continue;
			const leaf = nameOf(node);
			self.set(leaf, (self.get(leaf) ?? 0) + ms);
			const seen = new Set<string>();
			while (node && !NOT_FUNCTIONS.has(node.callFrame.functionName)) {
				const name = nameOf(node);
				if (!seen.has(name)) total.set(name, (total.get(name) ?? 0) + ms);
				seen.add(name);
				node = node.parent === undefined ? undefined : p.nodes.get(node.parent);
			}
		}
	}
	return [...total].map(([fn, totalMs]) => ({ fn, selfMs: self.get(fn) ?? 0, totalMs })).sort((a, b) => b.totalMs - a.totalMs);
}

/** Each long task of a budget with what the profiler found inside it: the heaviest by time with callees, and by own time. */
export function namedLongTasks(events: readonly ProfileEvent[], b: Budget, top = 12) {
	return b.longTasks.map((task) => {
		const hot = hotFunctions(events, [task.t * 1000, (task.t + task.ms) * 1000]);
		const line = (h: HotFunction) => `${h.totalMs.toFixed(1)} total, ${h.selfMs.toFixed(1)} self  ${h.fn}`;
		return { ...task, byTotal: hot.slice(0, top).map(line), bySelf: [...hot].sort((x, y) => y.selfMs - x.selfMs).slice(0, top).map(line) };
	});
}
