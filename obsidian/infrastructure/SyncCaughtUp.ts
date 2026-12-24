import type { Timers } from "../../core/application/ports";
import { SYNC_TIMEOUT_MS, type SyncControl } from "./SyncWait";

/** Obsidian coming back on screen: the phone wakes it from the background, or the plugin starts. */
export interface ShowSignal {
	/** Calls `listener` when Obsidian shows again after it was hidden. Returns the unsubscribe. */
	onShow(listener: () => void): () => void;
}

/**
 * Whether the tasks file has caught up with the other devices since Obsidian started or came back on screen (#124): the
 * day's tidy writes the file only then, so a file days old is never written over before Sync brings the fresh one, which
 * left a conflict copy beside it. Caught up: no Sync in this vault, Sync paused or failing, a run that started after the
 * start or the return ended synced with the server ready, or SYNC_TIMEOUT_MS gone by (offline, Sync stuck), as the
 * plugin wrote before.
 */
export class SyncCaughtUp {
	private caught = false;
	/** A run has started since the start or the return: its end is the catching up. */
	private ran = false;
	private timeout: number | null = null;
	private readonly unsubscribe: () => void;
	private readonly stopShow: () => void;

	constructor(
		private readonly sync: SyncControl,
		private readonly timers: Timers,
		show: ShowSignal,
	) {
		this.unsubscribe = sync.onChange(() => this.step());
		this.stopShow = show.onShow(() => this.restart());
		this.restart();
	}

	/** The tasks file may be written by a tidy now. */
	fresh(): boolean {
		this.step();
		return this.caught;
	}

	dispose(): void {
		this.unsubscribe();
		this.stopShow();
		this.stopTimeout();
	}

	private restart(): void {
		this.caught = false;
		this.ran = this.sync.snapshot().running;
		this.stopTimeout();
		this.timeout = this.timers.set(() => {
			this.timeout = null;
			this.caught = true;
		}, SYNC_TIMEOUT_MS);
		this.step();
	}

	private step(): void {
		if (this.caught) return;
		const now = this.sync.snapshot();
		if (now.status === "off" || now.status === "paused" || now.status === "error") return this.catchUp();
		if (now.running) {
			this.ran = true;
			return;
		}
		if (this.ran && now.status === "synced" && now.ready) this.catchUp();
	}

	private catchUp(): void {
		this.caught = true;
		this.stopTimeout();
	}

	private stopTimeout(): void {
		if (this.timeout === null) return;
		this.timers.clear(this.timeout);
		this.timeout = null;
	}
}
