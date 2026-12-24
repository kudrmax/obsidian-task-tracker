import type { AgentErrorCode, AgentFilter, AgentReads, MetaAsk, PackRun, WireError, WireJournal, WireMetaSet, WireMetaSync, WirePackAnswer, WireUndoAnswer, WriteCommand, WriteStep } from "../core/application/contracts";

/** What the program is run with, besides the command: the vault (none: the default) and the Subprojects tick. */
export interface ProgramOptions {
	readonly vault: string | null;
	readonly subprojects: boolean;
}

/** What the program prints and the code it exits with. */
export interface ProgramOutput {
	readonly text: string;
	readonly code: 0 | 1;
}

/** The program over one vault: its reads, its writes through the core, and what `-` or a file name gives it to read. */
export interface AgentProgram {
	readonly reads: AgentReads;
	apply(steps: readonly WriteStep[], run: PackRun): Promise<WirePackAnswer>;
	undo(pack: string | undefined, dryRun: boolean): Promise<WireUndoAnswer>;
	journal(limit?: number): Promise<WireJournal>;
	metaSync(limit: number | undefined, dryRun: boolean): Promise<WireMetaSync>;
	metaSet(asks: readonly MetaAsk[], dryRun: boolean): Promise<WireMetaSet>;
	metaClear(ref: string, dryRun: boolean): Promise<WireMetaSet>;
	/** The text of a file, or of the standard input for `-`. */
	input(source: string): Promise<string>;
	/** Jarvis's memory in the vault's `Jarvis/` folder, read as text for `start` on the plugin's day `day`; reads only. */
	memory(day: string): Promise<WireMemory>;
	/** The vault the program runs in: where `claude-link` opens a dialog. */
	readonly vault: string;
	/** The program's own files (`Jarvis/journal.json`, `Jarvis/meta.json`) this run found broken, and what became of them. */
	broken(): readonly WireBroken[];
}

/** A program file found broken: left as it is (`note`), or set aside by a real write under another name (`setAside`). */
export interface WireBroken {
	readonly file: string;
	readonly note?: string;
	readonly setAside?: string;
}

/** A file of Jarvis's `log/`: its name (the plugin's day, `YYYY-MM-DD.md`) and its text. */
export interface WireLog {
	readonly name: string;
	readonly text: string;
}

/**
 * Jarvis's memory as `start` answers it: whether `Jarvis/` is there at all (none: the first run), `profile.md`, `now.md`,
 * `words.md` (his own words: what they mean when he writes them) and `archive.md` as text, null when missing; the newest log whatever its age, and the earlier logs of the two weeks
 * before the plugin's day, newest first (the skill's memory.md: the last two weeks of logs).
 */
export interface WireMemory {
	readonly folder: boolean;
	readonly profile: string | null;
	readonly now: string | null;
	readonly words: string | null;
	readonly archive: string | null;
	readonly log: WireLog | null;
	readonly earlierLogs: readonly WireLog[];
}

/** How far back `start` reads Jarvis's logs, and `start --done` the closed tasks: the two weeks the skill starts from. */
export const START_DAYS = 14;
/** The closed tasks `start --done` answers at most: the skill's own `done --since -14 --limit 200`. */
const START_DONE_LIMIT = 200;
/** Why `start` answers no `done`: the closed tasks' dates come from the vault's git, which the opening read never pays for. */
const DONE_LEFT_OUT = `left out: when a task was closed is read from the vault's git (its hourly backups), about a second or more; start reads no git. Ask start --done, or run done --since -${START_DAYS} --limit ${START_DONE_LIMIT}`;

/** The program over the vault the options name. */
export type AgentFor = (options: ProgramOptions) => Promise<AgentProgram>;

interface Parsed {
	readonly command: string;
	readonly words: readonly string[];
	readonly vault: string | null;
	readonly values: ReadonlyMap<string, readonly string[]>;
	readonly flags: ReadonlySet<string>;
	readonly pretty: boolean;
}

class UsageError extends Error {
	constructor(
		readonly code: "unknownCommand" | "badArgument",
		message: string,
	) {
		super(message);
	}
}

/** Every option that takes a value; `--project` and `--label` may come more than once. */
const VALUED = ["--vault", "--project", "--days", "--to", "--section", "--under", "--time", "--label", "--note", "--day", "--desc", "--dialog", "--result", "--stopped", "--limit", "--minutes", "--energy", "--place", "--who", "--before", "--since", "--by"];
const FLAGS = ["--pretty", "--no-subprojects", "--no-project", "--done", "--brief", "--dry-run", "--skip-stale", "--off", "--new", "--history"];
/** What every command takes. */
const ANY = ["--vault", "--pretty"];

/**
 * Each write command: the options it takes (besides `--vault`, `--pretty`, `--dry-run`) and how its words make a step:
 * `ref` first, then the rest as one text (`text`), each word a text (`texts`), or none; `textOrNone`, a text that may be left out.
 */
const WRITES: Readonly<Record<WriteCommand, { readonly options: readonly string[]; readonly words: "text" | "textOrNone" | "texts" | "none"; readonly ref: boolean; readonly field?: keyof WriteStep }>> = {
	add: { options: ["--to", "--section", "--under", "--time", "--project", "--label", "--note"], words: "text", ref: false },
	rename: { options: [], words: "text", ref: true },
	"first-step": { options: [], words: "text", ref: true },
	subtasks: { options: [], words: "texts", ref: true },
	fold: { options: [], words: "none", ref: true },
	unfold: { options: [], words: "none", ref: true },
	move: { options: ["--section"], words: "text", ref: true, field: "to" },
	time: { options: ["--day"], words: "text", ref: true, field: "time" },
	undate: { options: [], words: "none", ref: true },
	status: { options: [], words: "text", ref: true, field: "status" },
	section: { options: ["--new"], words: "text", ref: true, field: "name" },
	label: { options: ["--off"], words: "text", ref: true, field: "name" },
	assign: { options: ["--off", "--new"], words: "text", ref: true, field: "name" },
	describe: { options: ["--desc"], words: "text", ref: true, field: "markdown" },
	note: { options: ["--desc"], words: "text", ref: true },
	context: { options: ["--desc"], words: "text", ref: true },
	trace: { options: ["--dialog", "--result", "--stopped", "--desc"], words: "none", ref: true },
	nest: { options: ["--before"], words: "text", ref: true, field: "under" },
	lift: { options: ["--section"], words: "text", ref: true, field: "to" },
	repeat: { options: [], words: "text", ref: true, field: "rule" },
	"decide-later": { options: [], words: "textOrNone", ref: true, field: "to" },
};

/** The options of each read and of the commands around the writes. */
const OTHERS: Readonly<Record<string, readonly string[]>> = {
	today: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	day: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	week: ["--project", "--no-project", "--no-subprojects", "--brief", "--days", "--history"],
	soon: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	inbox: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	backlog: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	all: ["--project", "--no-project", "--no-subprojects", "--brief", "--history"],
	start: ["--done"],
	projects: [],
	project: ["--no-subprojects", "--done", "--brief", "--history"],
	search: ["--brief", "--history"],
	task: ["--history"],
	history: ["--days"],
	done: ["--since", "--limit", "--days"],
	review: ["--days"],
	conflicts: [],
	help: [],
	apply: ["--dry-run", "--skip-stale"],
	undo: ["--dry-run"],
	journal: ["--limit"],
	meta: ["--limit", "--minutes", "--energy", "--place", "--who", "--by", "--dry-run"],
	"claude-link": [],
};

/** Every command the program runs: what `help` lists, and nothing else. */
export const PROGRAM_COMMANDS: readonly string[] = [...Object.keys(OTHERS), ...Object.keys(WRITES)];

/** A pack step's arguments: texts, lists of texts, flags and the item's number. */
const STEP_TEXTS: readonly (keyof WriteStep)[] = ["task", "as", "text", "to", "section", "under", "time", "day", "note", "status", "name", "markdown", "desc", "dialog", "result", "stopped", "before"];
const STEP_LISTS: readonly (keyof WriteStep)[] = ["texts", "project", "label"];
const STEP_FLAGS: readonly (keyof WriteStep)[] = ["off", "new"];

const CODES: ReadonlySet<string> = new Set<AgentErrorCode>([
	"tasksFileMissing",
	"unknownCommand",
	"badArgument",
	"unknownProject",
	"unknownSection",
	"unknownLabel",
	"staleTask",
	"unknownTask",
	"notAllowed",
	"blank",
	"fileChanged",
	"undoConflict",
	"unknownPack",
	"nothingToUndo",
	"busy",
]);

/** Runs one command: argv turned into a call of the program, the answer printed as one JSON object. */
export async function runProgram(argv: readonly string[], agentFor: AgentFor): Promise<ProgramOutput> {
	let pretty = argv.includes("--pretty");
	let program: AgentProgram | null = null;
	/** The answer with the broken program files the run found, when it found any. */
	const told = (value: unknown): unknown => {
		const broken = program?.broken() ?? [];
		return broken.length > 0 && value !== null && typeof value === "object" && !Array.isArray(value) ? { ...value, broken } : value;
	};
	try {
		const parsed = parse(argv);
		pretty = parsed.pretty;
		program = await agentFor({ vault: parsed.vault, subprojects: !parsed.flags.has("--no-subprojects") });
		return { text: json(told(await answer(program, parsed)), pretty), code: 0 };
	} catch (e) {
		return { text: json(told(errorOf(e)), pretty), code: 1 };
	}
}

async function answer(program: AgentProgram, p: Parsed): Promise<unknown> {
	const agent = program.reads;
	const value = (option: string) => p.values.get(option)?.[0];
	const filter: AgentFilter = { ...(value("--project") !== undefined && { project: value("--project") }), ...(p.flags.has("--no-project") && { noProject: true }), ...(p.flags.has("--brief") && { brief: true }), ...(p.flags.has("--history") && { history: true }) };
	if (p.command in WRITES) return program.apply([stepOf(p)], { dryRun: p.flags.has("--dry-run") });
	switch (p.command) {
		case "today":
			return none(p) ?? agent.today(filter);
		case "day":
			return agent.day(one(p, "a day: YYYY-MM-DD, today, tomorrow, yesterday, +N or -N"), filter);
		case "week": {
			if (p.words.length > 1) throw new UsageError("badArgument", "week takes this, next or a day");
			const days = value("--days");
			return agent.week({ ...(p.words[0] !== undefined && { which: p.words[0] }), ...(days !== undefined && { count: /^\d+$/.test(days) ? Number(days) : Number.NaN }) }, filter);
		}
		case "soon":
			return none(p) ?? agent.soon(filter);
		case "inbox":
			return none(p) ?? agent.inbox(filter);
		case "backlog":
			return none(p) ?? agent.backlog(filter);
		case "all":
			return none(p) ?? agent.all(filter);
		case "projects":
			return none(p) ?? agent.projects();
		case "start":
			return none(p) ?? start(program, p.flags.has("--done"));
		case "project":
			return agent.project(all(p, "a project's name"), p.flags.has("--done"), p.flags.has("--brief"), p.flags.has("--history"));
		case "search":
			return agent.search(all(p, "the text to search"), p.flags.has("--brief"), p.flags.has("--history"));
		case "task":
			return agent.task(one(p, "a task's ref"), p.flags.has("--history"));
		case "history":
			return agent.history(one(p, "a task's ref"), whole(value("--days")));
		case "done": {
			none(p);
			const since = value("--since");
			const days = whole(value("--days"));
			const limit = whole(value("--limit"));
			return agent.done({ ...(since !== undefined && { since }), ...(days !== undefined && { days }), ...(limit !== undefined && { limit }) });
		}
		case "review":
			return none(p) ?? agent.review(whole(value("--days")));
		case "conflicts":
			return none(p) ?? agent.conflicts();
		case "help":
			return agent.help();
		case "apply":
			return program.apply(packOf(await program.input(one(p, "a pack: a JSON file, or - for the standard input"))), { dryRun: p.flags.has("--dry-run"), skipStale: p.flags.has("--skip-stale") });
		case "undo":
			if (p.words.length > 1) throw new UsageError("badArgument", "undo takes one pack's id");
			return program.undo(p.words[0], p.flags.has("--dry-run"));
		case "meta":
			return meta(program, p);
		case "claude-link":
			none(p);
			return agent.claudeLink(await program.input("-"), program.vault);
		case "journal": {
			none(p);
			const limit = value("--limit");
			return program.journal(limit === undefined ? undefined : /^\d+$/.test(limit) ? Number(limit) : Number.NaN);
		}
		default:
			throw new UsageError("unknownCommand", `no command ${JSON.stringify(p.command)}; run help`);
	}
}

/**
 * `start`: the opening read of a conversation in one answer, the separate reads' own answers side by side: the moment and
 * the plugin's day, `today --brief`, `all --brief`, the near tasks whole (`near`: today's list and the next three days, each
 * as `task <ref>` gives it), Jarvis's memory; `done --since -14 --limit 200` only with `--done`
 * (it reads git). Writes nothing.
 */
async function start(program: AgentProgram, withDone: boolean): Promise<unknown> {
	const today = await program.reads.today({ brief: true });
	const all = await program.reads.all({ brief: true });
	const near = await program.reads.near();
	const done = withDone ? await program.reads.done({ since: `-${START_DAYS}`, limit: START_DONE_LIMIT }) : null;
	return { date: today.date, now: today.now, today, all, near, done, ...(done === null && { doneLeftOut: DONE_LEFT_OUT }), memory: await program.memory(today.date) };
}

/** `meta sync [--limit N]`, `meta set <ref> [--minutes N] [--energy E] [--place P] [--who W]` or `meta set -`, `meta clear <ref>`. */
async function meta(program: AgentProgram, p: Parsed): Promise<unknown> {
	const [sub, ...rest] = p.words;
	const dryRun = p.flags.has("--dry-run");
	const value = (option: string) => p.values.get(option)?.[0];
	const fields = ["--minutes", "--energy", "--place", "--who"].filter((option) => value(option) !== undefined);
	if (sub !== "set" && value("--by") !== undefined) throw new UsageError("badArgument", "--by goes with meta set");
	if (sub !== "set" && fields.length > 0) throw new UsageError("badArgument", `${fields[0]} goes with meta set`);
	if (sub !== "sync" && value("--limit") !== undefined) throw new UsageError("badArgument", "--limit goes with meta sync");
	switch (sub) {
		case "sync": {
			if (rest.length > 0) throw new UsageError("badArgument", "meta sync takes no words");
			const limit = value("--limit");
			return program.metaSync(limit === undefined ? undefined : /^\d+$/.test(limit) ? Number(limit) : Number.NaN, dryRun);
		}
		case "set": {
			if (rest.length !== 1) throw new UsageError("badArgument", "meta set takes a task's ref, or - for a JSON list on the standard input");
			if (rest[0] === "-") {
				if (fields.length > 0 || value("--by") !== undefined) throw new UsageError("badArgument", "meta set - takes its fields from the list");
				let asks: unknown;
				try {
					asks = JSON.parse(await program.input("-"));
				} catch {
					throw new UsageError("badArgument", "meta set - reads a JSON list: [ { \"task\": \"t…\", \"minutes\": 15 } ]");
				}
				if (!Array.isArray(asks) || asks.some((ask) => ask === null || typeof ask !== "object" || typeof (ask as { task?: unknown }).task !== "string")) throw new UsageError("badArgument", "meta set - reads a JSON list of { task, minutes?, energy?, place?, who?, by? }");
				return program.metaSet(asks as MetaAsk[], dryRun);
			}
			const ask: Record<string, unknown> = { task: rest[0] };
			for (const option of fields) ask[option.slice(2)] = value(option);
			if (value("--by") !== undefined) ask.by = value("--by");
			return program.metaSet([ask as unknown as MetaAsk], dryRun);
		}
		case "clear":
			if (rest.length !== 1) throw new UsageError("badArgument", "meta clear takes a task's ref");
			return program.metaClear(rest[0], dryRun);
		default:
			throw new UsageError("badArgument", "meta takes sync, set or clear");
	}
}

/** A write command's words and options as one step of a pack. */
function stepOf(p: Parsed): WriteStep {
	const command = p.command as WriteCommand;
	const shape = WRITES[command];
	const words = [...p.words];
	const task = shape.ref ? words.shift() : undefined;
	if (shape.ref && task === undefined) throw new UsageError("badArgument", `${command} takes a task's ref first`);
	if (shape.words === "none" && words.length > 0) throw new UsageError("badArgument", `${command} takes no words after the ref: ${words.join(" ")}`);
	if ((shape.words === "text" || shape.words === "texts") && words.length === 0) throw new UsageError("badArgument", `${command} takes a text after ${shape.ref ? "the ref" : "the command"}`);
	if (command === "nest" && words.length !== 1) throw new UsageError("badArgument", "nest takes the task's ref, then the parent's ref: nest <ref> <parent-ref> [--before <step-ref>]");
	if (command === "lift" && words.length !== 1) throw new UsageError("badArgument", "lift takes the step's ref, then a place: lift <ref> <place> [--section <name>]");
	const text = words.join(" ");
	const value = (option: string) => p.values.get(option)?.[0];
	const list = (option: string) => p.values.get(option);
	const step: Record<string, unknown> = { do: command, task };
	if (shape.words === "texts") step.texts = words;
	else if (words.length > 0) step[shape.field ?? "text"] = text;
	const options: Readonly<Record<string, keyof WriteStep>> = { "--to": "to", "--section": "section", "--under": "under", "--time": "time", "--note": "note", "--day": "day", "--desc": "desc", "--dialog": "dialog", "--result": "result", "--stopped": "stopped", "--before": "before" };
	for (const [option, field] of Object.entries(options)) if (value(option) !== undefined) step[field] = value(option);
	if (list("--project")) step.project = list("--project");
	if (list("--label")) step.label = list("--label");
	if (p.flags.has("--off")) step.off = true;
	if (p.flags.has("--new")) step.new = true;
	return Object.fromEntries(Object.entries(step).filter(([, v]) => v !== undefined)) as unknown as WriteStep;
}

/** A pack's JSON: `{ steps: [...] }`, each step a write command's name and its arguments by name; anything else names the step. */
function packOf(text: string): WriteStep[] {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		throw new UsageError("badArgument", "the pack is not JSON: { \"steps\": [ { \"do\": \"rename\", \"task\": \"t…\", \"text\": \"…\" } ] }");
	}
	const steps = (parsed as { steps?: unknown })?.steps;
	if (!Array.isArray(steps)) throw new UsageError("badArgument", "the pack has no steps: { \"steps\": [ … ] }");
	return steps.map((step, i) => {
		const bad = (what: string) => new UsageError("badArgument", `step ${i}: ${what}`);
		if (step === null || typeof step !== "object" || Array.isArray(step)) throw bad("not an object");
		const fields = step as Record<string, unknown>;
		if (typeof fields.do !== "string" || !(fields.do in WRITES)) throw bad(`do ${JSON.stringify(fields.do)} is no write command`);
		for (const [field, v] of Object.entries(fields)) {
			if (field === "do") continue;
			if (field === "item") {
				if (!Number.isInteger(v) || (v as number) < 1) throw bad("item takes a whole number from 1");
			} else if (field === "rule") {
				if (v !== null && typeof v !== "string") throw bad("rule takes a text (every week on Mon, Fri), or null to take the repeat off");
			} else if (STEP_TEXTS.includes(field as keyof WriteStep)) {
				if (typeof v !== "string") throw bad(`${field} takes a text`);
			} else if (STEP_LISTS.includes(field as keyof WriteStep)) {
				if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw bad(`${field} takes a list of texts`);
			} else if (STEP_FLAGS.includes(field as keyof WriteStep)) {
				if (typeof v !== "boolean") throw bad(`${field} takes true or false`);
			} else throw bad(`no argument ${field}`);
		}
		return fields as unknown as WriteStep;
	});
}

/** A whole number given to an option; NaN for anything else (the read says what it takes); none when not given. */
function whole(text: string | undefined): number | undefined {
	return text === undefined ? undefined : /^\d+$/.test(text) ? Number(text) : Number.NaN;
}

/** A command that takes no words. */
function none(p: Parsed): null {
	if (p.words.length > 0) throw new UsageError("badArgument", `${p.command} takes no words: ${p.words.join(" ")}`);
	return null;
}

function one(p: Parsed, what: string): string {
	if (p.words.length !== 1) throw new UsageError("badArgument", `${p.command} takes ${what}`);
	return p.words[0];
}

/** The words as one text: a project's name or a query with spaces, quoted or not. */
function all(p: Parsed, what: string): string {
	if (p.words.length === 0) throw new UsageError("badArgument", `${p.command} takes ${what}`);
	return p.words.join(" ");
}

function parse(argv: readonly string[]): Parsed {
	const words: string[] = [];
	const flags = new Set<string>();
	const values = new Map<string, string[]>();
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (!arg.startsWith("--") || arg === "--") words.push(arg);
		else if (VALUED.includes(arg)) {
			const value = argv[++i];
			if (value === undefined) throw new UsageError("badArgument", `${arg} takes a value`);
			values.set(arg, [...(values.get(arg) ?? []), value]);
		} else if (FLAGS.includes(arg)) flags.add(arg);
		else throw new UsageError("badArgument", `no option ${arg}; run help`);
	}
	const command = words.shift() ?? "help";
	const allowed = command in WRITES ? [...WRITES[command as WriteCommand].options, "--dry-run"] : OTHERS[command];
	if (allowed !== undefined) {
		const given = [...values.keys(), ...flags];
		const stray = given.find((option) => !ANY.includes(option) && !allowed.includes(option));
		if (stray !== undefined) throw new UsageError("badArgument", `${command} takes no ${stray}; run help`);
	}
	for (const [option, list] of values) if (list.length > 1 && !(option === "--label" || (option === "--project" && command === "add"))) throw new UsageError("badArgument", `${option} once`);
	if (flags.has("--no-subprojects") && !values.has("--project") && command !== "project") throw new UsageError("badArgument", "--no-subprojects goes with --project or project");
	return { command, words, vault: values.get("--vault")?.[0] ?? null, values, flags, pretty: flags.has("--pretty") };
}

function errorOf(e: unknown): WireError {
	const code = (e as { code?: unknown }).code;
	const message = e instanceof Error ? e.message : String(e);
	const candidates = (e as { candidates?: readonly string[] }).candidates;
	const place = (e as { place?: { item?: number; step?: number } }).place;
	const detail = (e as { detail?: Readonly<Record<string, unknown>> }).detail;
	if (typeof code === "string" && CODES.has(code)) return { error: { code: code as AgentErrorCode, message, ...(candidates !== undefined && { candidates }), ...place, ...detail } };
	return { error: { code: "failed", message } };
}

function json(value: unknown, pretty: boolean): string {
	return JSON.stringify(value, null, pretty ? 2 : undefined);
}
