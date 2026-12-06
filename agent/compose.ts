import { existsSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AgentError } from "../core/application/agent/agentWire";
import { AgentWrites } from "../core/application/agent/AgentWrites";
import { type Core, composeCore } from "../core/application/composeCore";
import { metaFrom } from "../core/application/agent/agentMeta";
import type { AgentReads, Journal, MetaFile, MetaOutcome, UndoState, WriteOutcome } from "../core/application/contracts";
import { tasksFilePath } from "../core/application/documentText";
import { SETTINGS_FILE } from "../core/application/PhoneDoor";
import { type Clock, type SettingsStore, systemClock, type TaskFileStore } from "../core/application/ports";
import { type AgentProgram, type ProgramOptions, runProgram } from "./main";
import { calendarFileAt, GitConflictFiles, JsonFile, NO_NOTES, NO_TICKS, nodeTimers, ReadOnlyTaskFile, type Replace, renameReplace, runProjectsScreen, settingsAt, VaultTaskFile } from "./nodePorts";

/** Where the program reads and writes: the vault, the Subprojects tick, the clock (the system's; a test's fixed one), how the tasks file is replaced. */
export interface AgentHost {
	readonly vault: string;
	readonly subprojects: boolean;
	readonly clock?: Clock;
	readonly replace?: Replace;
	/** What `-` reads: the standard input; a test's text. */
	readonly stdin?: () => Promise<string>;
	/** The moment between a write's run and its commit: nothing on Node; a test changes the disk there, as Sync may. */
	readonly beforeCommit?: () => Promise<void>;
}

/** The vault the program reads when none is named and it sits in no vault. */
export const DEFAULT_VAULT = join(homedir(), "Obsidian");

/** The program's own folder in the vault: its journal and Jarvis's metadata (Jarvis spec, «Undo»). */
export const PROGRAM_FOLDER = "Jarvis";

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
	const reads = coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path), undefined, () => metaFile.read()).agent;
	const journalFile = new JsonFile(join(host.vault, PROGRAM_FOLDER, "journal.json"));
	const clock = host.clock ?? systemClock;

	/** The metadata as stored for a `meta` command; a broken file set aside, and a fresh start. */
	const metaNow = async (): Promise<MetaFile | null> => {
		try {
			return metaFrom(await metaFile.read());
		} catch {
			await metaFile.setAside(`meta (broken ${stamp(clock.now())}).json`);
			return null;
		}
	};

	/** The program's renames carried in the metadata, when there is any to carry (a broken file is left for a `meta` command). */
	const carry = async (moves: readonly { readonly from: string; readonly to: string }[], writes: AgentWrites): Promise<void> => {
		if (moves.length === 0) return;
		let stored: MetaFile | null;
		try {
			stored = metaFrom(await metaFile.read());
		} catch {
			return;
		}
		const carried = stored === null ? null : writes.carried(stored, moves);
		if (carried !== null) await metaFile.write(`${JSON.stringify(carried, null, "\t")}\n`);
	};

	/** A `meta` command over the read-only tasks file: the metadata saved once at its end, only when it changed. */
	const meta = async <A>(dryRun: boolean, work: (writes: AgentWrites, stored: MetaFile | null) => Promise<MetaOutcome<A>>): Promise<A> => {
		const stored = await metaNow();
		const outcome = await work(coreOver(host, settings, tasksPath, new ReadOnlyTaskFile(path)).agentWrites, stored);
		if (!dryRun && outcome.meta !== null) await metaFile.write(`${JSON.stringify(outcome.meta, null, "\t")}\n`);
		return outcome.answer;
	};

	const journalNow = async (): Promise<Journal | null> => {
		try {
			return AgentWrites.journalFrom(await journalFile.read());
		} catch {
			await journalFile.setAside(`journal (broken ${stamp(clock.now())}).json`);
			return null;
		}
	};

	/** One write command: composed afresh and run again while the disk changed under it; the journal saved after the commit. */
	const writing = async <A>(dryRun: boolean, work: (compose: (history?: UndoState) => Core, journal: Journal | null) => Promise<WriteOutcome<A>>): Promise<A> => {
		for (let tries = 0; tries < TRIES; tries++) {
			const journal = await journalNow();
			let file: VaultTaskFile | null = null;
			let core: Core | null = null;
			const compose = (history?: UndoState) => (core = coreOver(host, settings, tasksPath, (file = new VaultTaskFile(path, host.replace ?? renameReplace)), history));
			const outcome = await work(compose, journal);
			if (dryRun || file === null) return outcome.answer;
			await host.beforeCommit?.();
			if ((await (file as VaultTaskFile).commit()) === "stale") continue;
			if (outcome.journal !== null) await journalFile.write(`${JSON.stringify(outcome.journal, null, "\t")}\n`);
			await carry(outcome.moves, (core as unknown as Core).agentWrites);
			return outcome.answer;
		}
		throw new AgentError("fileChanged", `the tasks file kept changing while the program wrote it (${TRIES} tries): read again`);
	};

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
		vault: resolve(host.vault),
		input: (source) => (source === "-" ? (host.stdin ?? readStdin)() : readFile(source, "utf8")),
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
export function agentFor(clock?: Clock, vault: string = DEFAULT_VAULT, more: Pick<AgentHost, "replace" | "stdin" | "beforeCommit"> = {}): (options: ProgramOptions) => Promise<AgentProgram> {
	return (options) => composeProgram({ vault: options.vault ?? vault, subprojects: options.subprojects, ...(clock && { clock }), ...more });
}

/** The program run on Node: the command line's answer on stdout, its code as the exit code. */
export async function start(argv: readonly string[] = process.argv.slice(2)): Promise<void> {
	const { text, code } = await runProgram(argv, agentFor(undefined, vaultOf(process.argv[1])));
	process.stdout.write(`${text}\n`);
	process.exitCode = code;
}
