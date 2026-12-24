import { describe, expect, it } from "vitest";
import { SyncCaughtUp } from "../../obsidian/infrastructure/SyncCaughtUp";
import { SYNC_TIMEOUT_MS } from "../../obsidian/infrastructure/SyncWait";
import { FakeSync } from "../fakes/FakeSync";
import { FakeTimers } from "../fakes/FakeTimers";

/** Obsidian hidden and shown again by hand. */
class FakeShow {
	private readonly listeners = new Set<() => void>();
	get listening(): number {
		return this.listeners.size;
	}
	onShow(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}
	show(): void {
		for (const listener of [...this.listeners]) listener();
	}
}

const MINUTE_MS = 60_000;

function watching(sync: FakeSync) {
	const timers = new FakeTimers();
	const show = new FakeShow();
	const at = { ms: 0, ticks: new Set<() => void>(), told: 0 };
	const ticker = { every: (_ms: number, tick: () => void) => (at.ticks.add(tick), () => void at.ticks.delete(tick)) };
	const caught = new SyncCaughtUp(sync, timers, show, { now: () => new Date(at.ms) }, ticker, () => void at.told++);
	return { caught, timers, show, at };
}

/** A run of Sync's that ends with the server heard. */
function run(sync: FakeSync): void {
	sync.startRun();
	sync.finish("synced");
}

describe("SyncCaughtUp (#124)", () => {
	it("is fresh at once without Sync, or with Sync paused", () => {
		for (const status of ["off", "paused"] as const) expect(watching(new FakeSync(status)).caught.fresh()).toBe(true);
	});

	it("is not fresh after the start until a run has ended synced, even though Sync said synced before it", () => {
		const sync = new FakeSync("synced");
		const { caught } = watching(sync);
		expect(caught.fresh()).toBe(false);
		sync.startRun();
		expect(caught.fresh()).toBe(false);
		sync.finish("synced");
		expect(caught.fresh()).toBe(true);
	});

	it("waits while Sync is still loading", () => {
		const sync = new FakeSync("loading");
		const { caught } = watching(sync);
		expect(caught.fresh()).toBe(false);
		sync.startRun();
		sync.finish("synced");
		expect(caught.fresh()).toBe(true);
	});

	it("counts a run that ends synced without the server ready as not caught up", () => {
		const sync = new FakeSync("synced");
		const { caught } = watching(sync);
		sync.startRun();
		sync.finish("synced", { ready: false });
		expect(caught.fresh()).toBe(false);
	});

	it("is fresh after the timeout online whatever Sync does, as the plugin wrote before", () => {
		const sync = new FakeSync("synced");
		const { caught, timers } = watching(sync);
		expect(timers.delays).toEqual([SYNC_TIMEOUT_MS]);
		const [[id, timer]] = [...timers.pending];
		timers.pending.delete(id);
		timer.fn();
		expect(caught.fresh()).toBe(true);
	});

	it("waits again for a run when Obsidian comes back on screen", () => {
		const sync = new FakeSync("synced");
		const { caught, show } = watching(sync);
		sync.startRun();
		sync.finish("synced");
		expect(caught.fresh()).toBe(true);
		show.show();
		expect(caught.fresh()).toBe(false);
		sync.startRun();
		sync.finish("synced");
		expect(caught.fresh()).toBe(true);
	});

	it("waits for a failing Sync as for a slow one: after waking the network may not be back yet", () => {
		const sync = new FakeSync("error");
		const { caught } = watching(sync);
		expect(caught.fresh()).toBe(false);
		run(sync);
		expect(caught.fresh()).toBe(true);
	});

	it("waits again after a sleep, even when a timer fires before the screen shows", () => {
		const sync = new FakeSync("synced");
		const { caught, at } = watching(sync);
		run(sync);
		for (let i = 0; i < 10; i++) {
			at.ms += MINUTE_MS;
			for (const tick of at.ticks) tick();
		}
		expect(caught.fresh()).toBe(true);
		at.ms += 8 * 60 * MINUTE_MS;
		expect(caught.fresh()).toBe(false);
		run(sync);
		expect(caught.fresh()).toBe(true);
	});

	it("is never fresh without a connection, however long, and waits for a run once it is back", () => {
		const sync = new FakeSync("synced");
		const { caught, timers, at } = watching(sync);
		run(sync);
		expect(caught.fresh()).toBe(true);
		sync.startRun();
		sync.finish("error", { connected: false });
		expect(caught.fresh()).toBe(false);
		expect(timers.delays).toEqual([]);
		sync.startRun();
		sync.finish("synced", { connected: true });
		expect(caught.fresh()).toBe(true);
		expect(at.told).toBe(1);
	});

	it("times out online only: the wait starts anew with the connection back", () => {
		const sync = new FakeSync("error");
		const { caught, timers } = watching(sync);
		sync.finish("error", { connected: false });
		expect(caught.fresh()).toBe(false);
		expect(timers.delays).toEqual([]);
		sync.finish("error", { connected: true });
		expect(timers.delays).toEqual([SYNC_TIMEOUT_MS]);
		timers.fire();
		expect(caught.fresh()).toBe(true);
	});

	it("tells once it has caught up, only when a tidy was turned away", () => {
		const sync = new FakeSync("synced");
		const { caught, show, timers, at } = watching(sync);
		run(sync);
		expect(at.told).toBe(0);
		show.show();
		caught.fresh();
		run(sync);
		expect(at.told).toBe(1);
		show.show();
		caught.fresh();
		timers.fire();
		expect(at.told).toBe(2);
	});

	it("lets go of Sync, the screen and its timer when disposed", () => {
		const sync = new FakeSync("synced");
		const { caught, timers, show, at } = watching(sync);
		caught.dispose();
		expect([sync.listening, show.listening, timers.delays.length, at.ticks.size]).toEqual([0, 0, 0, 0]);
	});
});
