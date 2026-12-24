import type { Clock, Ticker, Timers } from "../../core/application/ports";
import { SYNC_TIMEOUT_MS, type SyncControl } from "./SyncWait";

/** Obsidian coming back on screen: the phone wakes it from the background, or the plugin starts. */
export interface ShowSignal {
	/** Calls `listener` when Obsidian shows again after it was hidden. Returns the unsubscribe. */
	onShow(listener: () => void): () => void;
}

/** How often the watch marks that Obsidian runs, and the silence after which it has slept: the Mac's lid closed, the phone's app frozen. */
const BEAT_MS = 60_000;
const SLEPT_MS = 3 * BEAT_MS;

/**
 * Whether the tasks file has caught up with the other devices since Obsidian started, came back on screen or woke from sleep (#124): the
 * day's tidy writes the file only then, so a file days old is never written over before Sync brings the fresh one, which
 * left a conflict copy beside it. Caught up: no Sync in this vault, Sync paused, a run that started after the start or
 * the return ended synced with the server ready, or SYNC_TIMEOUT_MS gone by online (Sync failing or stuck), as the
 * plugin wrote before. A failing Sync is waited for too: right after waking the network is often not back yet. Without a
 * connection to the server the file is never caught up, however long: another device may have changed it, and a tidy
 * written offline alone makes a conflict copy; the connection back, the file waits for a run again.
 */
export class SyncCaughtUp {
	private caught = false;
	/** A run has started since the start or the return: its end is the catching up. */
	private ran = false;
	/** A tidy was turned away since the start or the return: catching up tells `onCaughtUp`. */
	private refused = false;
	private timeout: number | null = null;
	/** When Obsidian was last seen running. */
	private beatAt: number;
	private readonly stops: readonly (() => void)[];

	constructor(
		private readonly sync: SyncControl,
		private readonly timers: Timers,
		show: ShowSignal,
		private readonly clock: Clock,
		ticker: Ticker,
		/** The file has caught up after a tidy was turned away: it may be written now. */
		private readonly onCaughtUp: () => void,
	) {
		this.beatAt = clock.now().getTime();
		this.stops = [sync.onChange(() => this.step()), show.onShow(() => this.restart()), ticker.every(BEAT_MS, () => this.beat())];
		this.restart();
	}

	/** The tasks file may be written by a tidy now. */
	fresh(): boolean {
		this.beat();
		this.step();
		if (!this.caught) this.refused = true;
		return this.caught;
	}

	dispose(): void {
		for (const stop of this.stops) stop();
		this.stopTimeout();
	}

	/** Obsidian runs; after a long silence it has slept, whatever the screen said: a timer may fire before the screen shows again. */
	private beat(): void {
		const now = this.clock.now().getTime();
		const slept = now - this.beatAt > SLEPT_MS;
		this.beatAt = now;
		if (slept) this.restart();
	}

	private restart(): void {
		this.caught = false;
		this.ran = this.sync.snapshot().running;
		this.stopTimeout();
		this.step();
	}

	private step(): void {
		const now = this.sync.snapshot();
		if (now.status === "off" || now.status === "paused") {
			if (!this.caught) this.catchUp();
			return;
		}
		if (!now.connected) return this.offline(now.running);
		if (this.caught) return;
		this.timeout ??= this.timers.set(() => {
			this.timeout = null;
			if (this.sync.snapshot().connected) this.catchUp();
		}, SYNC_TIMEOUT_MS);
		if (now.running) {
			this.ran = true;
			return;
		}
		if (this.ran && now.status === "synced" && now.ready) this.catchUp();
	}

	/** No connection to the server: what it has is unknown until a run that ends connected; one going now may connect yet. */
	private offline(running: boolean): void {
		this.caught = false;
		this.ran = running;
		this.stopTimeout();
	}

	private catchUp(): void {
		this.caught = true;
		this.stopTimeout();
		if (!this.refused) return;
		this.refused = false;
		this.onCaughtUp();
	}

	private stopTimeout(): void {
		if (this.timeout === null) return;
		this.timers.clear(this.timeout);
		this.timeout = null;
	}
}
