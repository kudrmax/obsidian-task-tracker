import { execFile, spawn } from "node:child_process";
import { chmod, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import type { ConflictFiles, FileVersion } from "../core/application/agent/conflictWire";
import { type CalendarFile, calendarPath, readCalendarFile } from "../core/application/calendarFile";
import { type CalendarSource, type ProjectsScreenState, TasksFileMissingError } from "../core/application/contracts";
import { type EventFile, SourceProblemError } from "../core/application/EventSource";
import type { Projects, ProjectsScreenStore, SettingsStore, TaskFileStore, Ticker, Timers } from "../core/application/ports";
import { DEFAULT_SETTINGS, settingsFrom, type TaskCalendarSettings } from "../core/settings";

/** What the program never writes: a write it is asked for there is a bug, never a change of Max's files. */
export class ReadOnlyError extends Error {
	constructor(what: string) {
		super(`obsidian-task-calendar never writes this: ${what}`);
		this.name = "ReadOnlyError";
	}
}

/** A file's text, null when there is none. */
async function textOf(path: string): Promise<string | null> {
	try {
		return await readFile(path, "utf8");
	} catch (e) {
		if ((e as { code?: string }).code === "ENOENT") return null;
		throw e;
	}
}

/**
 * The tasks file, read once from the disk. The reads tidy it first (a write that is no step): the change is kept in
 * memory, so later reads of the run see the file as the plugin would, and the disk stays as it is.
 */
export class ReadOnlyTaskFile implements TaskFileStore {
	private text: Promise<string | null> | null = null;
	private disk: Promise<string | null> | null = null;

	constructor(private readonly path: string | null) {}

	read(): Promise<string | null> {
		return (this.text ??= this.stored());
	}

	/** The file as the disk has it, whatever the tidy made of it in memory. */
	stored(): Promise<string | null> {
		return (this.disk ??= this.path === null ? Promise.resolve(null) : textOf(this.path));
	}

	async write(fn: (text: string) => string): Promise<void> {
		const text = await this.read();
		if (text === null) throw new TasksFileMissingError(this.path ?? "");
		this.text = Promise.resolve(fn(text));
	}

	async create(): Promise<void> {
		throw new ReadOnlyError("the tasks file is never created");
	}

	onChange(): () => void {
		return () => undefined;
	}
}

/** The file changed on the disk while the program wrote it: the command is run again over the new text, or answers `fileChanged`. */
export class FileChangedError extends Error {
	readonly code = "fileChanged";

	constructor(message: string) {
		super(message);
		this.name = "FileChangedError";
	}
}

/**
 * How a whole file is replaced: `rename` writes a hidden temp file beside it (`.<name>.tc-<pid>.tmp`, which neither
 * Obsidian indexes nor Sync carries), keeps the file's mode, and renames it over the file, so no half-written file is ever
 * there; `inPlace` writes the text over the file. Nothing else of the program writes the tasks file.
 */
export interface Replace {
	readonly way: "rename" | "inPlace";
	write(path: string, text: string): Promise<void>;
}

/** The temp file beside `path`, hidden. */
function tempOf(path: string): string {
	return join(dirname(path), `.${basename(path)}.tc-${process.pid}.tmp`);
}

/** A hidden temp file renamed over the file, its mode kept; no temp left when anything fails. */
export const renameReplace: Replace = {
	way: "rename",
	async write(path: string, text: string): Promise<void> {
		const temp = tempOf(path);
		const mode = (await stat(path).catch(() => null))?.mode;
		try {
			await writeFile(temp, text, "utf8");
			if (mode !== undefined) await chmod(temp, mode & 0o7777);
			await rename(temp, path);
		} catch (e) {
			await unlink(temp).catch(() => undefined);
			throw e;
		}
	},
};

/** The text written over the file itself. */
export const inPlaceReplace: Replace = {
	way: "inPlace",
	async write(path: string, text: string): Promise<void> {
		await writeFile(path, text, "utf8");
	},
};

/**
 * The tasks file for a write: read once from the disk (`stored`), every core write applied to that text in memory, and
 * `commit` the one write to the disk: only when the disk still has the text read, by the `Replace` way; then read back.
 */
export class VaultTaskFile implements TaskFileStore {
	private base: Promise<string | null> | null = null;
	private text: Promise<string | null> | null = null;

	constructor(
		private readonly path: string | null,
		private readonly replace: Replace = renameReplace,
	) {}

	read(): Promise<string | null> {
		return (this.text ??= this.stored());
	}

	/** The file as the disk had it when first read. */
	stored(): Promise<string | null> {
		return (this.base ??= this.path === null ? Promise.resolve(null) : textOf(this.path));
	}

	async write(fn: (text: string) => string): Promise<void> {
		const text = await this.read();
		if (text === null) throw new TasksFileMissingError(this.path ?? "");
		this.text = Promise.resolve(fn(text));
	}

	async create(): Promise<void> {
		throw new ReadOnlyError("the tasks file is never created");
	}

	onChange(): () => void {
		return () => undefined;
	}

	/** Whether the writes changed the text read. */
	async changed(): Promise<boolean> {
		return (await this.read()) !== (await this.stored());
	}

	/**
	 * The text in memory written to the disk, when it changed: `stale` when the disk no longer has the text read (the
	 * command runs again over the new one), `written` once the read-back has the new text, `unchanged` when there was
	 * nothing to write. A read-back with another text throws `FileChangedError`.
	 */
	async commit(): Promise<"written" | "unchanged" | "stale"> {
		if (this.path === null) return "unchanged";
		const base = await this.stored();
		const text = await this.read();
		if ((await textOf(this.path)) !== base) return "stale";
		if (text === base || text === null) return "unchanged";
		await this.replace.write(this.path, text);
		if ((await textOf(this.path)) !== text) throw new FileChangedError("the tasks file was written, then changed at once (Obsidian, Sync): read again");
		return "written";
	}
}

/**
 * A JSON file of the program's own in the vault (`Jarvis/journal.json`, `Jarvis/meta.json`): read as text, written whole
 * by a temp file and a rename, its folder made on the first write; a broken one set aside under another name.
 */
export class JsonFile {
	constructor(readonly path: string) {}

	read(): Promise<string | null> {
		return textOf(this.path);
	}

	async write(text: string): Promise<void> {
		await mkdir(dirname(this.path), { recursive: true });
		const temp = tempOf(this.path);
		try {
			await writeFile(temp, text, "utf8");
			await rename(temp, this.path);
		} catch (e) {
			await unlink(temp).catch(() => undefined);
			throw e;
		}
	}

	/** The file renamed to `name` beside it, kept for Max to look at. */
	async setAside(name: string): Promise<void> {
		await rename(this.path, join(dirname(this.path), name));
	}

	/**
	 * The file renamed beside it to the first name `nameOf(1)`, `nameOf(2)`… that no file has, so nothing kept earlier is
	 * ever renamed over: the name it got.
	 */
	async setAsideAs(nameOf: (n: number) => string): Promise<string> {
		for (let n = 1; ; n++) {
			const name = nameOf(n);
			if ((await stat(join(dirname(this.path), name)).catch(() => null)) !== null) continue;
			await this.setAside(name);
			return name;
		}
	}
}

/** The plugin's `data.json` as the plugin reads it (`settingsFrom`); without one, the plugin's defaults. Never written. */
export async function settingsAt(path: string): Promise<SettingsStore> {
	const text = await textOf(path);
	const settings: TaskCalendarSettings = text === null ? DEFAULT_SETTINGS : settingsFrom(JSON.parse(text));
	return {
		get: () => settings,
		update: async () => {
			throw new ReadOnlyError("the settings are never written");
		},
		onChange: () => () => undefined,
	};
}

/** A calendar's file in the vault, at the path the settings give it. */
export function calendarFileAt(vault: string, source: CalendarSource, settings: SettingsStore): EventFile {
	return {
		name: source,
		read: async (): Promise<CalendarFile> => {
			const path = join(vault, calendarPath(source, settings.get()));
			const exists = await stat(path).catch(() => null);
			if (!exists) throw new SourceProblemError({ kind: "fileMissing" }, "file missing");
			return readCalendarFile(await readFile(path, "utf8"), source);
		},
		onChange: () => () => undefined,
	};
}

/** Nothing ticks: the program answers once and ends. */
export const NO_TICKS: Ticker = { every: () => () => undefined };

/** Node's one-shot timers, by number, none keeping the process alive. */
export function nodeTimers(): Timers {
	const running = new Map<number, ReturnType<typeof setTimeout>>();
	let next = 1;
	return {
		set: (fn, ms) => {
			const id = next++;
			const timer = setTimeout(() => {
				running.delete(id);
				fn();
			}, ms);
			timer.unref();
			running.set(id, timer);
			return id;
		},
		clear: (id) => {
			clearTimeout(running.get(id));
			running.delete(id);
		},
	};
}

/** No notes here, so the old move to projects never runs from the program: its notes are never ready. */
export const NO_NOTES: Projects = { list: () => [], ready: () => false, onChange: () => () => undefined };

/** The device's Projects state for one run: the Subprojects tick as asked, Done's branch open, nothing folded. */
export function runProjectsScreen(subprojects: boolean): ProjectsScreenStore {
	let state: ProjectsScreenState = { subprojects, doneOpen: true, folded: [] };
	return { get: () => state, set: (next) => (state = next) };
}

const run = promisify(execFile);
const GIT_OUTPUT = 64 * 1024 * 1024;

/**
 * The files beside the tasks file, and the tasks file's history as the vault's git keeps it (its hourly backups): every
 * commit that changed the file, read with `git log` and `git show`, never written. No git, or no repository: no history.
 */
export class GitConflictFiles implements ConflictFiles {
	private readonly texts = new Map<string, string | null>();
	private log: { readonly since: Date; readonly commits: Promise<readonly { readonly hash: string; readonly at: Date }[]> } | null = null;

	constructor(
		private readonly vault: string,
		private readonly tasksPath: string | null,
	) {}

	async names(): Promise<readonly string[]> {
		if (this.tasksPath === null) return [];
		try {
			return await readdir(this.folder());
		} catch {
			return [];
		}
	}

	read(name: string): Promise<string | null> {
		return textOf(join(this.folder(), name));
	}

	async versions(since: Date, until: Date): Promise<readonly FileVersion[]> {
		const commits = (await this.commitsSince(since)).filter((c) => c.at >= since && c.at <= until);
		await this.showAll(commits.map((c) => c.hash).filter((hash) => !this.texts.has(hash)));
		return commits.flatMap((c) => {
			const text = this.texts.get(c.hash);
			return text === undefined || text === null ? [] : [{ at: c.at, text }];
		});
	}

	/** The commits that changed the tasks file since a moment, oldest first: one walk of the history, kept for later asks. */
	private commitsSince(since: Date): Promise<readonly { readonly hash: string; readonly at: Date }[]> {
		if (this.log === null || since < this.log.since) {
			const walk = this.tasksPath === null ? Promise.resolve(null) : this.git(["log", "--format=%H %ct", `--since=@${seconds(since)}`, "--", this.tasksPath]);
			this.log = {
				since,
				commits: walk.then((text) =>
					(text ?? "")
						.split("\n")
						.filter((line) => line.trim() !== "")
						.reverse()
						.map((line) => {
							const [hash, time] = line.split(" ");
							return { hash, at: new Date(Number(time) * 1000) };
						}),
				),
			};
		}
		return this.log.commits;
	}

	private folder(): string {
		return join(this.vault, dirname(this.tasksPath ?? ""));
	}

	/** The tasks file as each commit has it, read by one `git cat-file --batch`; a commit without it reads as null. */
	private async showAll(hashes: readonly string[]): Promise<void> {
		if (hashes.length === 0 || this.tasksPath === null) return;
		const out = await this.batch(hashes.map((hash) => `${hash}:${this.tasksPath}`).join("\n") + "\n");
		let at = 0;
		for (const hash of hashes) {
			const end = out === null ? -1 : out.indexOf(0x0a, at);
			if (out === null || end < 0) {
				this.texts.set(hash, null);
				continue;
			}
			const header = out.subarray(at, end).toString("utf8").split(" ");
			if (header[1] !== "blob") {
				this.texts.set(hash, null);
				at = end + 1;
				continue;
			}
			const size = Number(header[2]);
			this.texts.set(hash, out.subarray(end + 1, end + 1 + size).toString("utf8"));
			at = end + 1 + size + 1;
		}
	}

	private batch(input: string): Promise<Buffer | null> {
		return new Promise((resolve) => {
			const child = spawn("git", ["-C", this.vault, "--no-optional-locks", "cat-file", "--batch"], { stdio: ["pipe", "pipe", "ignore"] });
			const chunks: Buffer[] = [];
			child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
			child.on("error", () => resolve(null));
			child.on("close", (code) => resolve(code === 0 ? Buffer.concat(chunks) : null));
			child.stdin.on("error", () => undefined);
			child.stdin.end(input);
		});
	}

	private async git(args: readonly string[]): Promise<string | null> {
		try {
			const { stdout } = await run("git", ["-C", this.vault, "--no-optional-locks", ...args], { encoding: "utf8", maxBuffer: GIT_OUTPUT });
			return stdout;
		} catch {
			return null;
		}
	}
}

function seconds(at: Date): number {
	return Math.floor(at.getTime() / 1000);
}
