import type { LocalDate } from "../contracts";
import { AgentError, type WireTask } from "./agentWire";
import type { TitleMove } from "./writeWire";

/** How much energy the next step takes. */
export type MetaEnergy = "low" | "medium" | "high";
/** Where the next step can be done. */
export type MetaPlace = "home" | "computer" | "phone" | "city" | "anywhere";
/** Who does the next step: Max, or an agent's dialog. */
export type MetaWho = "max" | "agent";

const ENERGY: readonly MetaEnergy[] = ["low", "medium", "high"];
const PLACES: readonly MetaPlace[] = ["home", "computer", "phone", "city", "anywhere"];
const WHO: readonly MetaWho[] = ["max", "agent"];
const MOST_MINUTES = 600;
/** The tasks `meta sync` lists by default. */
export const META_SYNC_LIMIT = 15;

/** The next step's estimates, any of them missing. */
export interface MetaFields {
	readonly minutes?: number;
	readonly energy?: MetaEnergy;
	readonly place?: MetaPlace;
	readonly who?: MetaWho;
}

/** What Jarvis knows of a task no screen shows: since when it has seen it, and the next step's estimates with what they were set for. */
export interface MetaEntry extends MetaFields {
	readonly seen: LocalDate;
	/** What the estimates were set for: the next step's title, else the task's own. */
	readonly step?: string;
	/** The day the estimates were set. */
	readonly set?: LocalDate;
}

/** `Jarvis/meta.json`: the entries by the title as last written. */
export interface MetaFile {
	readonly version: 2;
	readonly tasks: Readonly<Record<string, MetaEntry>>;
}

/** The metadata a read joins on a task. */
export interface WireMeta extends MetaFields {
	readonly seen: LocalDate;
	readonly stale?: true;
}

/** What `meta sync` answers. */
export interface WireMetaSync {
	readonly registered: number;
	readonly merged: number;
	readonly removed: number;
	readonly tasks: readonly (WireTask & { readonly why: "missing" | "stale" })[];
	readonly more: number;
	readonly duplicates: readonly string[];
}

/** What `meta set` and `meta clear` answer: each task with its metadata as reads now join it. */
export interface WireMetaSet {
	readonly tasks: readonly { readonly ref: string; readonly title: string; readonly meta: WireMeta }[];
}

/** One task's fields for `meta set`, by its ref. */
export interface MetaAsk extends MetaFields {
	readonly task: string;
}

export const NO_META: MetaFile = { version: 2, tasks: {} };

/** The file as stored; none for no file. A broken one throws: the host sets it aside. */
export function metaFrom(text: string | null): MetaFile | null {
	if (text === null) return null;
	const parsed = JSON.parse(text) as MetaFile;
	if (parsed?.version !== 2 || parsed.tasks === null || typeof parsed.tasks !== "object") throw new Error("not Jarvis's metadata");
	return parsed;
}

/** A field given for `meta set`, checked: minutes 1–600, the words of each. */
export function metaFields(ask: Readonly<Record<string, unknown>>): MetaFields {
	const fields: { minutes?: number; energy?: MetaEnergy; place?: MetaPlace; who?: MetaWho } = {};
	if (ask.minutes !== undefined) {
		const minutes = Number(ask.minutes);
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES) throw new AgentError("badArgument", `--minutes takes a whole number from 1 to ${MOST_MINUTES}`);
		fields.minutes = minutes;
	}
	const word = <T extends string>(name: string, words: readonly T[]): T | undefined => {
		if (ask[name] === undefined) return undefined;
		if (!words.includes(ask[name] as T)) throw new AgentError("badArgument", `--${name} takes ${words.join(", ")}`);
		return ask[name] as T;
	};
	const energy = word("energy", ENERGY);
	const place = word("place", PLACES);
	const who = word("who", WHO);
	if (energy) fields.energy = energy;
	if (place) fields.place = place;
	if (who) fields.who = who;
	if (Object.keys(fields).length === 0) throw new AgentError("badArgument", "meta set takes --minutes, --energy, --place or --who");
	return fields;
}

/**
 * Jarvis's metadata over the open top-level tasks (Jarvis spec, «Metadata»), keyed by the title compared by `titleKey`:
 * an entry attaches to the one open task of its title, none when two or more have it. Entries never revive: `sync` removes
 * the entry of a title no open task has, and a title that comes back is a new task.
 */
export class AgentMeta {
	constructor(
		private readonly file: MetaFile,
		private readonly titleKey: (title: string) => string,
	) {}

	get data(): MetaFile {
		return this.file;
	}

	/** The stored key of the entry for a title, any case and spacing; none when there is no entry. */
	private keyOf(title: string): string | undefined {
		const key = this.titleKey(title);
		return Object.keys(this.file.tasks).find((stored) => this.titleKey(stored) === key);
	}

	/** The titles' keys that two or more of these open tasks have. */
	private duplicated(open: readonly WireTask[]): Set<string> {
		const counts = new Map<string, number>();
		for (const task of open) counts.set(this.titleKey(task.title), (counts.get(this.titleKey(task.title)) ?? 0) + 1);
		return new Set([...counts].filter(([, n]) => n > 1).map(([key]) => key));
	}

	/** The metadata a read joins on each open top-level task of a title no other has, by ref. */
	joined(open: readonly WireTask[]): ReadonlyMap<string, WireMeta> {
		const twice = this.duplicated(open);
		const joined = new Map<string, WireMeta>();
		for (const task of open) {
			if (twice.has(this.titleKey(task.title))) continue;
			const key = this.keyOf(task.title);
			if (key !== undefined) joined.set(task.ref, this.wire(this.file.tasks[key], task));
		}
		return joined;
	}

	private wire(entry: MetaEntry, task: WireTask): WireMeta {
		const { seen, minutes, energy, place, who } = entry;
		return { ...(minutes !== undefined && { minutes }), ...(energy && { energy }), ...(place && { place }), ...(who && { who }), seen, ...(this.isStale(entry, task) && { stale: true as const }) };
	}

	/** The estimates were set for another step than the one the task shows now (done, a new first step, a rename). */
	private isStale(entry: MetaEntry, task: WireTask): boolean {
		return entry.step !== undefined && this.titleKey(entry.step) !== this.titleKey(stepOf(task));
	}

	/**
	 * Keys of one title merged (the earliest `seen`, the newest estimates); every open task of a title no other has and no
	 * entry registered, seen today; the entries of titles no open task has removed. Then the tasks whose four fields are not
	 * all set, or stale, in `open`'s order, at most `limit`.
	 */
	sync(open: readonly WireTask[], today: LocalDate, limit = META_SYNC_LIMIT): { readonly meta: AgentMeta; readonly answer: WireMetaSync } {
		if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
		const titles = new Map(open.map((task) => [this.titleKey(task.title), task.title]));
		const groups = new Map<string, string[]>();
		for (const stored of Object.keys(this.file.tasks)) groups.set(this.titleKey(stored), [...(groups.get(this.titleKey(stored)) ?? []), stored]);
		const tasks: Record<string, MetaEntry> = {};
		let merged = 0;
		let removed = 0;
		for (const [key, stored] of groups) {
			if (!titles.has(key)) {
				removed += stored.length;
				continue;
			}
			merged += stored.length - 1;
			const entries = stored.map((k) => this.file.tasks[k]);
			const seen = entries.map((e) => e.seen).sort()[0];
			const newest = [...entries].sort((a, b) => ((b.set ?? "") > (a.set ?? "") ? 1 : (b.set ?? "") < (a.set ?? "") ? -1 : 0))[0];
			tasks[titles.get(key)!] = { ...newest, seen };
		}
		const twice = this.duplicated(open);
		let registered = 0;
		const kept = new AgentMeta({ version: 2, tasks }, this.titleKey);
		for (const task of open) {
			if (twice.has(this.titleKey(task.title)) || kept.keyOf(task.title) !== undefined) continue;
			tasks[task.title] = { seen: today };
			registered++;
		}
		const next = new AgentMeta({ version: 2, tasks }, this.titleKey);
		const wanted = open.flatMap((task) => {
			if (twice.has(this.titleKey(task.title))) return [];
			const entry = tasks[next.keyOf(task.title)!];
			const why = next.isStale(entry, task) ? ("stale" as const) : [entry.minutes, entry.energy, entry.place, entry.who].some((v) => v === undefined) ? ("missing" as const) : null;
			return why === null ? [] : [{ ...task, why }];
		});
		const duplicates = [...new Set(open.filter((task) => twice.has(this.titleKey(task.title))).map((task) => task.title))];
		return { meta: next, answer: { registered, merged, removed, tasks: wanted.slice(0, limit), more: Math.max(0, wanted.length - limit), duplicates } };
	}

	/** The fields given set on the task's entry, recorded for its step today; a new entry is seen today. */
	set(task: WireTask, open: readonly WireTask[], fields: MetaFields, today: LocalDate): AgentMeta {
		this.needUnique(task, open);
		const key = this.keyOf(task.title);
		const entry: MetaEntry = { ...(key === undefined ? { seen: today } : this.file.tasks[key]), ...fields, step: stepOf(task), set: today };
		return this.with(key, task.title, entry);
	}

	/** The four fields gone, `seen` kept. */
	clear(task: WireTask, open: readonly WireTask[]): AgentMeta {
		this.needUnique(task, open);
		const key = this.keyOf(task.title);
		if (key === undefined) return this;
		const { seen } = this.file.tasks[key];
		return this.with(key, task.title, { seen });
	}

	/**
	 * The program's renames carried: an entry moves to its task's new title, never over another task's entry (a title an
	 * entry has already keeps it; both tasks then fall under `duplicates`).
	 */
	carried(moves: readonly TitleMove[]): AgentMeta {
		let meta: AgentMeta = this;
		for (const move of moves) {
			const from = meta.keyOf(move.from);
			const there = meta.keyOf(move.to);
			if (from === undefined || (there !== undefined && there !== from)) continue;
			const { [from]: entry, ...rest } = meta.file.tasks;
			meta = new AgentMeta({ version: 2, tasks: { ...rest, [move.to]: entry } }, this.titleKey);
		}
		return meta;
	}

	private needUnique(task: WireTask, open: readonly WireTask[]): void {
		if (this.duplicated(open).has(this.titleKey(task.title))) throw new AgentError("notAllowed", "two open tasks have this title: metadata goes on neither; rename one first");
	}

	private with(key: string | undefined, title: string, entry: MetaEntry): AgentMeta {
		const tasks = { ...this.file.tasks };
		if (key !== undefined) delete tasks[key];
		tasks[title] = entry;
		return new AgentMeta({ version: 2, tasks }, this.titleKey);
	}
}

/**
 * The renames whose entry may be carried (Decision 17): a move only from a title exactly one open top-level task had
 * just before it (`open`, those tasks' titles before the first move), each move then counted as made. A title two tasks
 * share names neither of them, so its entry goes nowhere: carrying it would hand one task the other's estimates.
 */
export function carriable(moves: readonly TitleMove[], open: readonly string[], titleKey: (title: string) => string): TitleMove[] {
	const owners = new Map<string, number>();
	const count = (title: string, by: number) => owners.set(titleKey(title), (owners.get(titleKey(title)) ?? 0) + by);
	for (const title of open) count(title, 1);
	return moves.filter((move) => {
		const one = owners.get(titleKey(move.from)) === 1;
		count(move.from, -1);
		count(move.to, 1);
		return one;
	});
}

/** What the estimates are set for: the step a folded card shows, else the task itself. */
function stepOf(task: WireTask): string {
	return task.nextStep?.title ?? task.title;
}
