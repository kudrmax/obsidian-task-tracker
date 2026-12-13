import type { App, TFile } from "obsidian";
import { TasksFileMissingError } from "../../core/application/contracts";
import type { TaskFileStore } from "../../core/application/ports";
import { VaultPathWatcher } from "./VaultPathWatcher";

/** Thrown inside `vault.process` to leave the file unwritten. */
const UNCHANGED = Symbol("unchanged");

export class VaultTaskFileStore implements TaskFileStore {
	constructor(
		private readonly app: App,
		private readonly path: () => string,
	) {}

	async read(): Promise<string | null> {
		const file = this.file();
		return file ? this.app.vault.cachedRead(file) : null;
	}

	/**
	 * A write that leaves the text as it was touches nothing: Obsidian would write the file anyway, and Sync takes a file written
	 * on a phone that has not yet caught up for a change, keeping the stale text as a Conflicted copy (#56).
	 */
	async write(fn: (text: string) => string): Promise<void> {
		const file = this.file();
		if (!file) throw new TasksFileMissingError(this.path());
		try {
			await this.app.vault.process(file, (text) => {
				const next = fn(text);
				if (next === text) throw UNCHANGED;
				return next;
			});
		} catch (e) {
			if (e !== UNCHANGED) throw e;
		}
	}

	async create(text: string): Promise<void> {
		await this.app.vault.create(this.path(), text);
	}

	onChange(listener: () => void): () => void {
		return new VaultPathWatcher(this.app.vault).watch(this.path, listener);
	}

	private file(): TFile | null {
		return this.app.vault.getFileByPath(this.path());
	}
}
