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

function watching(sync: FakeSync) {
	const timers = new FakeTimers();
	const show = new FakeShow();
	const caught = new SyncCaughtUp(sync, timers, show);
	return { caught, timers, show };
}

describe("SyncCaughtUp (#124)", () => {
	it("is fresh at once without Sync, or with Sync paused or failing", () => {
		for (const status of ["off", "paused", "error"] as const) expect(watching(new FakeSync(status)).caught.fresh()).toBe(true);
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

	it("is fresh after the timeout whatever Sync does, as the plugin wrote before", () => {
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

	it("lets go of Sync, the screen and its timer when disposed", () => {
		const sync = new FakeSync("synced");
		const { caught, timers, show } = watching(sync);
		caught.dispose();
		expect([sync.listening, show.listening, timers.delays.length]).toEqual([0, 0, 0]);
	});
});
