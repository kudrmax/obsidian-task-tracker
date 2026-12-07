import type { LocalDate } from "../contracts";
import { AgentError, type WireTask } from "./agentWire";
import type { TitleMove } from "./writeWire";

/** How much energy the next step takes. */
export type MetaEnergy = "low" | "medium" | "high";
/** Where the next step can be done. */
export type MetaPlace = "home" | "computer" | "phone" | "city" | "anywhere";
/** Who does the next step: Max, or an agent's dialog. */
export type MetaWho = "max" | "agent";
/** Who gave a value: Max said it, or Jarvis guessed it. A value Max gave is never overwritten by a guess while it is fresh. */
export type MetaSource = "max" | "jarvis";
/** The four estimates by name. */
export type MetaField = "minutes" | "energy" | "place" | "who";

const FIELD_NAMES: readonly MetaField[] = ["minutes", "energy", "place", "who"];
const SOURCES: readonly MetaSource[] = ["max", "jarvis"];
/** The word that records a field as not known (`null` in a JSON list and in the file). */
const UNKNOWN = "unknown";

const ENERGY: readonly MetaEnergy[] = ["low", "medium", "high"];
const PLACES: readonly MetaPlace[] = ["home", "computer", "phone", "city", "anywhere"];
const WHO: readonly MetaWho[] = ["max", "agent"];
const MOST_MINUTES = 600;
/** The tasks `meta sync` lists by default. */
export const META_SYNC_LIMIT = 15;

/** The next step's estimates, any of them missing; null: recorded as not known (`meta sync` no longer asks for it). */
export interface MetaFields {
	readonly minutes?: number | null;
	readonly energy?: MetaEnergy | null;
	readonly place?: MetaPlace | null;
	readonly who?: MetaWho | null;
}

/** What Jarvis knows of a task no screen shows: since when it has seen it, and the next step's estimates with what they were set for. */
export interface MetaEntry extends MetaFields {
	readonly seen: LocalDate;
	/** What the estimates were set for: the next step's title, else the task's own. */
	readonly step?: string;
	/** The day the estimates were set. */
	readonly set?: LocalDate;
	/** Who gave each field (none: Jarvis, as before the field was kept). */
	readonly by?: Readonly<Partial<Record<MetaField, MetaSource>>>;
	/** The task was made a step by the program's `nest`: the entry stays while an open step has the title, and joins it again once it is a task. */
	readonly nested?: true;
}

/** `Jarvis/meta.json`: the entries by the title as last written. */
export interface MetaFile {
	readonly version: 2;
	readonly tasks: Readonly<Record<string, MetaEntry>>;
}

/** The metadata a read joins on a task: the values known; `unknown`, the fields recorded as not known; `byMax`, the fields Max gave. */
export interface WireMeta {
	readonly minutes?: number;
	readonly energy?: MetaEnergy;
	readonly place?: MetaPlace;
	readonly who?: MetaWho;
	readonly unknown?: readonly MetaField[];
	readonly byMax?: readonly MetaField[];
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

/** What `meta set` and `meta clear` answer: each task with its metadata as reads now join it; `kept`, fields Max gave that a guess left alone. */
export interface WireMetaSet {
	readonly tasks: readonly { readonly ref: string; readonly title: string; readonly meta: WireMeta; readonly kept?: readonly MetaField[] }[];
}

/** One task's fields for `meta set`, by its ref: a value, `unknown` (or null), and who gave them (`jarvis` when left out). */
export interface MetaAsk {
	readonly task: string;
	readonly minutes?: number | string | null;
	readonly energy?: string | null;
	readonly place?: string | null;
	readonly who?: string | null;
	readonly by?: string;
}

export const NO_META: MetaFile = { version: 2, tasks: {} };

/** The file as stored; none for no file. A broken one throws: the host sets it aside. */
export function metaFrom(text: string | null): MetaFile | null {
	if (text === null) return null;
	const parsed = JSON.parse(text) as MetaFile;
	if (parsed?.version !== 2 || parsed.tasks === null || typeof parsed.tasks !== "object") throw new Error("not Jarvis's metadata");
	return parsed;
}

/** The fields given for `meta set`, checked: minutes 1–600, the words of each, `unknown` (or null) for any; and who gave them. */
export function metaFields(ask: Readonly<Record<string, unknown>>): { readonly fields: MetaFields; readonly by: MetaSource } {
	const fields: { -readonly [K in MetaField]?: MetaFields[K] } = {};
	const by = ask.by === undefined ? "jarvis" : (ask.by as MetaSource);
	if (!SOURCES.includes(by)) throw new AgentError("badArgument", `--by takes ${SOURCES.join(" or ")}: who gave the values`);
	const unknown = (v: unknown) => v === null || v === UNKNOWN;
	for (const name of FIELD_NAMES) if (ask[name] !== undefined && unknown(ask[name])) fields[name] = null;
	if (ask.minutes !== undefined && !unknown(ask.minutes)) {
		const minutes = Number(ask.minutes);
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > MOST_MINUTES) throw new AgentError("badArgument", `--minutes takes a whole number from 1 to ${MOST_MINUTES}`);
		fields.minutes = minutes;
	}
	const word = <T extends string>(name: string, words: readonly T[]): T | undefined => {
		if (ask[name] === undefined || unknown(ask[name])) return undefined;
		if (!words.includes(ask[name] as T)) throw new AgentError("badArgument", `--${name} takes ${words.join(", ")} or ${UNKNOWN}`);
		return ask[name] as T;
	};
	const energy = word("energy", ENERGY);
	const place = word("place", PLACES);
	const who = word("who", WHO);
	if (energy) fields.energy = energy;
	if (place) fields.place = place;
	if (who) fields.who = who;
	if (Object.keys(fields).length === 0) throw new AgentError("badArgument", "meta set takes --minutes, --energy, --place or --who");
	return { fields, by };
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
		const unknown = FIELD_NAMES.filter((name) => entry[name] === null);
		const byMax = FIELD_NAMES.filter((name) => entry[name] !== undefined && entry.by?.[name] === "max");
		return {
			...(typeof minutes === "number" && { minutes }),
			...(energy && { energy }),
			...(place && { place }),
			...(who && { who }),
			...(unknown.length > 0 && { unknown }),
			...(byMax.length > 0 && { byMax }),
			seen,
			...(this.isStale(entry, task) && { stale: true as const }),
		};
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
	sync(open: readonly WireTask[], today: LocalDate, limit = META_SYNC_LIMIT, steps: readonly string[] = []): { readonly meta: AgentMeta; readonly answer: WireMetaSync } {
		if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
		const titles = new Map(open.map((task) => [this.titleKey(task.title), task.title]));
		const stepKeys = new Set(steps.map((title) => this.titleKey(title)));
		const groups = new Map<string, string[]>();
		for (const stored of Object.keys(this.file.tasks)) groups.set(this.titleKey(stored), [...(groups.get(this.titleKey(stored)) ?? []), stored]);
		const tasks: Record<string, MetaEntry> = {};
		let merged = 0;
		let removed = 0;
		for (const [key, stored] of groups) {
			const entries = stored.map((k) => this.file.tasks[k]);
			if (!titles.has(key)) {
				const kept = stepKeys.has(key) ? stored.filter((k) => this.file.tasks[k].nested) : [];
				for (const k of kept) tasks[k] = this.file.tasks[k];
				removed += stored.length - kept.length;
				continue;
			}
			merged += stored.length - 1;
			const seen = entries.map((e) => e.seen).sort()[0];
			const newest = [...entries].sort((a, b) => ((b.set ?? "") > (a.set ?? "") ? 1 : (b.set ?? "") < (a.set ?? "") ? -1 : 0))[0];
			const { nested: _nested, ...entry } = newest;
			tasks[titles.get(key)!] = { ...entry, seen };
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
			const why = next.isStale(entry, task) ? ("stale" as const) : FIELD_NAMES.some((name) => entry[name] === undefined) ? ("missing" as const) : null;
			return why === null ? [] : [{ ...task, why }];
		});
		const duplicates = [...new Set(open.filter((task) => twice.has(this.titleKey(task.title))).map((task) => task.title))];
		return { meta: next, answer: { registered, merged, removed, tasks: wanted.slice(0, limit), more: Math.max(0, wanted.length - limit), duplicates } };
	}

	/**
	 * The fields given set on the task's entry, recorded for its step today, each with who gave it; a new entry is seen
	 * today. A guess (`jarvis`) leaves alone a field Max gave while the entry is fresh (`kept`); Max's word sets any.
	 */
	set(task: WireTask, open: readonly WireTask[], fields: MetaFields, by: MetaSource, today: LocalDate): { readonly meta: AgentMeta; readonly kept: readonly MetaField[] } {
		this.needUnique(task, open);
		const key = this.keyOf(task.title);
		const was: MetaEntry = key === undefined ? { seen: today } : this.file.tasks[key];
		const fresh = !this.isStale(was, task);
		const kept = FIELD_NAMES.filter((name) => fields[name] !== undefined && by === "jarvis" && fresh && was[name] !== undefined && was.by?.[name] === "max");
		const given = FIELD_NAMES.filter((name) => fields[name] !== undefined && !kept.includes(name));
		if (given.length === 0) return { meta: this, kept };
		const values = Object.fromEntries(given.map((name) => [name, fields[name]]));
		const sources = { ...was.by, ...Object.fromEntries(given.map((name) => [name, by])) };
		const entry: MetaEntry = { ...was, ...values, by: sources, step: stepOf(task), set: today };
		return { meta: this.with(key, task.title, entry), kept };
	}

	/** The titles a `nest` made steps: their entries kept while the step is open (`sync`). */
	nested(titles: readonly string[]): AgentMeta {
		let meta: AgentMeta = this;
		for (const title of titles) {
			const key = meta.keyOf(title);
			if (key !== undefined) meta = meta.with(key, key, { ...meta.file.tasks[key], nested: true });
		}
		return meta;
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
