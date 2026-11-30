import type { TaskFileStore } from "./ports";

/** A tasks file that is only a text: read as it is, a write kept in memory and never anywhere else. */
export class TextTaskFile implements TaskFileStore {
	constructor(private text: string) {}

	async read(): Promise<string> {
		return this.text;
	}

	async write(fn: (text: string) => string): Promise<void> {
		this.text = fn(this.text);
	}

	async create(text: string): Promise<void> {
		this.text = text;
	}

	onChange(): () => void {
		return () => undefined;
	}
}
