import { existsSync, realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AgentError } from "../core/application/agent/agentWire";
import { AgentWrites } from "../core/application/agent/AgentWrites";
import { type Core, composeCore } from "../core/application/composeCore";
import { metaFrom } from "../core/application/agent/agentMeta";
import type { AgentReads, Journal, MetaFile, MetaOutcome, UndoState, WriteOutcome } from "../core/application/contracts";
import { tasksFilePath } from "../core/application/documentText";
import { SETTINGS_FILE } from "../core/application/PhoneDoor";
import { type Clock, type Random, type SettingsStore, systemClock, systemRandom, type TaskFileStore } from "../core/application/ports";
import { type AgentProgram, type ProgramOptions, runProgram, START_DAYS, type WireBroken, type WireLog, type WireMemory } from "./main";
import { calendarFileAt, GitConflictFiles, JsonFile, NO_NOTES, NO_TICKS, nodeTimers, ProgramLock, ReadOnlyTaskFile, type Replace, renameReplace, runProjectsScreen, settingsAt, VaultTaskFile } from "./nodePorts";

/** Where the program reads and writes: the vault, the Subprojects tick, the clock (the system's; a test's fixed one), how the tasks file is replaced. */
export interface AgentHost {
	readonly vault: string;
	readonly subprojects: boolean;
	readonly clock?: Clock;
	/** The chance Decide later spreads by: the system's; a test's fixed one. */
	readonly random?: Random;
	readonly replace?: Replace;
	/** What `-` reads: the standard input; a test's text. */
	readonly stdin?: () => Promise<string>;
	/** The moment between a write's run and its commit: nothing on Node; a test changes the disk there, as Sync may. */
	readonly beforeCommit?: () => Promise<void>;
	/** How long a write waits for another run's lock, in milliseconds: `LOCK_WAIT`; a test's shorter one. */
	readonly lockWait?: number;
}

/** The vault the program reads when none is named and it sits in no vault. */
export const DEFAULT_VAULT = join(homedir(), "Obsidian");

/** The program's own folder in the vault: its journal and Jarvis's metadata (Jarvis spec, «Undo»). */
export const PROGRAM_FOLDER = "Jarvis";

/** What a read, a dry run or a failed write says of a broken program file. */
const LEFT_BROKEN = "unreadable JSON: left as it is; the next real write sets it aside beside it and starts afresh";

/** How long a write waits for another run of the program to finish its write. */
const LOCK_WAIT = 20_000;
/** A lock held longer than this is a run that died without letting go: no write takes nearly so long. */
const LOCK_STALE = 60_000;

/** How many times a write runs again over a file changed while it ran, before it answers `fileChanged`. */
const TRIES = 3;

/** The vault the program file sits in (it is kept in the vault's `.claude/skills/`, so an agent that sees only the vault runs it there); else the default. */
export function vaultOf(program: string | undefined): string {
	if (!program || !existsSync(program)) return DEFAULT_VAULT;
	for (let dir = dirname(realpathSync(program)); dir !== dirname(dir); dir = dirname(dir)) {
		if (existsSync(join(dir, ".obsidian"))) return dir;
	}
	return DEFAULT_VAULT;
}

/** The core over the vault's files and a tasks file store; `history`, the undo steps to start from. */
function coreOver(host: AgentHost, settings: SettingsStore, tasksPath: string | null, tasksFile: TaskFileStore & { stored(): Promise<string | null> }, history?: UndoState, agentMeta?: () => Promise<string | null>): Core {
	return composeCore({
		tasksFile,
		storedTasks: () => tasksFile.stored(),
		settings,
		clock: host.clock ?? systemClock,
		random: host.random ?? systemRandom,
		ticker: NO_TICKS,
		timers: nodeTimers(),
		calendarFiles: { google: calendarFileAt(host.vault, "google", settings), iphone: calendarFileAt(host.vault, "iphone", settings), work: calendarFileAt(host.vault, "work", settings) },
		feeds: [],
		work: { export: () => undefined },
		isPhone: () => false,
		projects: NO_NOTES,
		projectsScreen: runProjectsScreen(host.subprojects),
		/** The program answers as the plugin's screen reads, which has no Rows (Decision 176). */
		drawsRows: false,
		conflictFiles: new GitConflictFiles(host.vault, tasksPath),
		...(history && { history }),
		...(agentMeta && { agentMeta }),
	});
}

/** The core over the vault's files, read only, and its answers for agents. */
export async function composeAgent(host: AgentHost): Promise<AgentReads> {
	const settings = await settingsAt(join(host.vault, SETTINGS_FILE));
	const tasksPath = tasksFilePath(settings.get());
	return coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(tasksPath === null ? null : join(host.vault, tasksPath))).agent;
}

/**
 * The program over a vault: reads over the read-only file; each write over a `VaultTaskFile`, committed once, run again
 * from the fresh text when the disk changed meanwhile, its journal saved only after the commit's read-back.
 */
export async function composeProgram(host: AgentHost): Promise<AgentProgram> {
	const settings = await settingsAt(join(host.vault, SETTINGS_FILE));
	const tasksPath = tasksFilePath(settings.get());
	const path = tasksPath === null ? null : join(host.vault, tasksPath);
	const metaFile = new JsonFile(join(host.vault, PROGRAM_FOLDER, "meta.json"));
	const journalFile = new JsonFile(join(host.vault, PROGRAM_FOLDER, "journal.json"));
	const clock = host.clock ?? systemClock;
	/** One write at a time per vault: held by every real write and `meta` command, never by a read or a dry run. */
	const lock = new ProgramLock(new JsonFile(join(host.vault, PROGRAM_FOLDER, ".lock")), host.lockWait ?? LOCK_WAIT, LOCK_STALE);
	const locked = <T>(dryRun: boolean, work: () => Promise<T>): Promise<T> => (dryRun ? work() : lock.hold(work));

	/**
	 * The program's files found broken in this run, by name: a read, a dry run or a failed write only says so (`note`); a
	 * real write sets the file aside when it saves the new one (`setAside`), never earlier.
	 */
	const broken = new Map<string, WireBroken>();
	/** A program file's JSON as stored; none for no file, and none for a broken one, which is noted and left as it is. */
	const stored = async <T>(file: JsonFile, name: string, parse: (text: string | null) => T | null): Promise<T | null> => {
		const text = await file.read();
		try {
			return parse(text);
		} catch {
			if (!broken.has(name)) broken.set(name, { file: `${PROGRAM_FOLDER}/${name}`, note: LEFT_BROKEN });
			return null;
		}
	};
	/** A program file saved by a real write: a broken one found in this run set aside first, under a name no file has. */
	const save = async (file: JsonFile, name: string, value: unknown): Promise<void> => {
		if (broken.get(name)?.note !== undefined) {
			const stem = name.replace(/\.json$/u, "");
			const at = stamp(clock.now());
			const aside = await file.setAsideAs((n) => `${stem} (broken ${at}${n === 1 ? "" : `-${n}`}).json`);
			broken.set(name, { file: `${PROGRAM_FOLDER}/${name}`, setAside: `${PROGRAM_FOLDER}/${aside}` });
		}
		await file.write(`${JSON.stringify(value, null, "\t")}\n`);
	};

	const reads = coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path), undefined, async () => ((await stored(metaFile, "meta.json", metaFrom)) === null ? null : metaFile.read())).agent;

	/** The program's renames carried in the metadata, when there is any to carry (a broken file is left for a `meta` command). */
	const carry = async (moves: readonly { readonly from: string; readonly to: string }[], nested: readonly string[], writes: AgentWrites): Promise<void> => {
		if (moves.length === 0 && nested.length === 0) return;
		const meta = await stored(metaFile, "meta.json", metaFrom);
		const carried = meta === null ? null : writes.carried(meta, moves, nested);
		if (carried !== null) await save(metaFile, "meta.json", carried);
	};

	/** A `meta` command over the read-only tasks file: the metadata saved once at its end, only when it changed. */
	const meta = <A>(dryRun: boolean, work: (writes: AgentWrites, stored: MetaFile | null) => Promise<MetaOutcome<A>>): Promise<A> =>
		locked(dryRun, async () => {
			const now = await stored(metaFile, "meta.json", metaFrom);
			const outcome = await work(coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path)).agentWrites, now);
			if (!dryRun && outcome.meta !== null) await save(metaFile, "meta.json", outcome.meta);
			return outcome.answer;
		});

	const journalNow = (): Promise<Journal | null> => stored(journalFile, "journal.json", AgentWrites.journalFrom);

	/** One write command: composed afresh and run again while the disk changed under it; the journal saved after the commit. */
	const writing = <A>(dryRun: boolean, work: (compose: (history?: UndoState) => Core, journal: Journal | null) => Promise<WriteOutcome<A>>): Promise<A> =>
		locked(dryRun, async () => {
			for (let tries = 0; tries < TRIES; tries++) {
				const journal = await journalNow();
				let file: VaultTaskFile | null = null;
				let core: Core | null = null;
				const compose = (history?: UndoState) => (core = coreOver(host, settings, tasksPath, (file = new VaultTaskFile(path, host.replace ?? renameReplace)), history));
				const outcome = await work(compose, journal);
				if (dryRun || file === null) return outcome.answer;
				await host.beforeCommit?.();
				if ((await (file as VaultTaskFile).commit()) === "stale") continue;
				if (outcome.journal !== null) await save(journalFile, "journal.json", outcome.journal);
				await carry(outcome.moves, outcome.nested ?? [], (core as unknown as Core).agentWrites);
				return outcome.answer;
			}
			throw new AgentError("fileChanged", `the tasks file kept changing while the program wrote it (${TRIES} tries): read again`);
		});

	return {
		reads,
		apply: (steps, run) => writing(run.dryRun ?? false, (compose, journal) => compose().agentWrites.apply(steps, run, journal)),
		undo: (id, dryRun) =>
			writing(dryRun, (compose, journal) => {
				const pack = AgentWrites.packToUndo(journal, id);
				return compose({ done: [pack.step], undone: [] }).agentWrites.undo(pack, journal!, dryRun);
			}),
		journal: async (limit) => coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path)).agentWrites.journal(await journalNow(), limit),
		metaSync: (limit, dryRun) => meta(dryRun, (writes, stored) => writes.metaSync(stored, limit)),
		metaSet: (asks, dryRun) => meta(dryRun, (writes, stored) => writes.metaSet(stored, asks)),
		metaClear: (ref, dryRun) => meta(dryRun, (writes, stored) => writes.metaClear(stored, ref)),
		memory: (day) => jarvisMemory(join(host.vault, PROGRAM_FOLDER), day),
		vault: resolve(host.vault),
		broken: () => [...broken.values()],
		input: (source) => (source === "-" ? (host.stdin ?? readStdin)() : readFile(source, "utf8")),
	};
}

/** A log's name: the plugin's day it holds. */
const LOG_NAME = /^\d{4}-\d{2}-\d{2}\.md$/u;

/** Jarvis's memory files as text (`start`): only reads, each missing file null; the logs chosen by name, then only those read. */
async function jarvisMemory(folder: string, day: string): Promise<WireMemory> {
	const text = async (path: string): Promise<string | null> => {
		try {
			return await readFile(path, "utf8");
		} catch {
			return null;
		}
	};
	if (!existsSync(folder)) return { folder: false, profile: null, now: null, words: null, archive: null, log: null, earlierLogs: [] };
	let names: string[] = [];
	try {
		names = (await readdir(join(folder, "log"))).filter((name) => LOG_NAME.test(name)).sort().reverse();
	} catch {
		names = [];
	}
	const from = new Date(Date.parse(`${day}T00:00:00Z`) - START_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
	const logOf = async (name: string): Promise<WireLog | null> => {
		const read = await text(join(folder, "log", name));
		return read === null ? null : { name, text: read };
	};
	const [newest, ...earlier] = names;
	const earlierLogs = (await Promise.all(earlier.filter((name) => name.slice(0, 10) >= from).map(logOf))).filter((log): log is WireLog => log !== null);
	return {
		folder: true,
		profile: await text(join(folder, "profile.md")),
		now: await text(join(folder, "now.md")),
		words: await text(join(folder, "words.md")),
		archive: await text(join(folder, "archive.md")),
		log: newest === undefined ? null : await logOf(newest),
		earlierLogs,
	};
}

/** A moment as a file name may hold it: `20261206-143210`. */
function stamp(at: Date): string {
	const pad2 = (n: number) => String(n).padStart(2, "0");
	return `${at.getFullYear()}${pad2(at.getMonth() + 1)}${pad2(at.getDate())}-${pad2(at.getHours())}${pad2(at.getMinutes())}${pad2(at.getSeconds())}`;
}

async function readStdin(): Promise<string> {
	const chunks: Buffer[] = [];
	for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
	return Buffer.concat(chunks).toString("utf8");
}

/** The program's composition for the options a command line gives. */
export function agentFor(clock?: Clock, vault: string = DEFAULT_VAULT, more: Pick<AgentHost, "replace" | "stdin" | "beforeCommit" | "lockWait" | "random"> = {}): (options: ProgramOptions) => Promise<AgentProgram> {
	return (options) => composeProgram({ vault: options.vault ?? vault, subprojects: options.subprojects, ...(clock && { clock }), ...more });
}

/** The variable that pins the program's clock to one moment: a quality-gate scene (`tests/jarvis/fixture.mjs`), never set in Max's use. */
export const PINNED_NOW = "OBSIDIAN_TASK_CALENDAR_NOW";

/** The clock of a run: the system's, or the local moment `YYYY-MM-DDTHH:MM` the variable pins, standing still for the whole run. */
export function clockOf(pinned: string | undefined): Clock | undefined {
	if (pinned === undefined || pinned === "") return undefined;
	const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(pinned);
	const at = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), Number(parts[4]), Number(parts[5])) : null;
	if (!parts || !at || at.getDate() !== Number(parts[3]) || at.getHours() !== Number(parts[4]) || at.getMinutes() !== Number(parts[5])) {
		throw new AgentError("badArgument", `${PINNED_NOW} takes a local moment YYYY-MM-DDTHH:MM, not ${JSON.stringify(pinned)}`);
	}
	return { now: () => new Date(at) };
}

/** The program run on Node: the command line's answer on stdout, its code as the exit code. */
export async function start(argv: readonly string[] = process.argv.slice(2)): Promise<void> {
	const vault = vaultOf(process.argv[1]);
	const { text, code } = await runProgram(argv, (options) => agentFor(clockOf(process.env[PINNED_NOW]), vault)(options));
	process.stdout.write(`${text}\n`);
	process.exitCode = code;
}
