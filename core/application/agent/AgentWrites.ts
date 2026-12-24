import {
	type Clock,
	type DayBoundary,
	type DayService,
	type DescriptionEdit,
	type GroupedList,
	type NewTaskPlace,
	type Placement,
	projectNodeOf,
	type ProjectRef,
	type TaskItem,
	type TaskKey,
	type TaskService,
	type TaskStatus,
	type TypedAs,
	type TypedStructure,
	type UndoService,
	type UndoState,
	labelTitle,
	type LocalDate,
	type DropTo,
	type DropColumn,
	originOf,
	type RepeatRule,
	sameRule,
} from "../contracts";
import { AgentMeta, carriable, type MetaAsk, type MetaField, type MetaFile, metaFields, NO_META, type WireMetaSet, type WireMetaSync } from "./agentMeta";
import type { AgentReads } from "./AgentReads";
import { AgentError, descHash, type PackPlace, textHash, type WireTask } from "./agentWire";
import type {
	AgentDropRules,
	DropRefusal,
	Journal,
	JournalHunk,
	JournalPack,
	JournalStep,
	PackRun,
	StepEffects,
	TitleMove,
	WireField,
	WireItemAnswer,
	WireJournal,
	WirePackAnswer,
	WireSkipped,
	WireStepAnswer,
	WireUndoAnswer,
	WriteCommand,
	WriteOutcome,
	WriteStep,
} from "./writeWire";

/** The services a write goes through, each the very one the screens write with. */
export interface AgentWriteServices {
	readonly tasks: TaskService;
	readonly days: DayService;
	readonly undo: UndoService;
	readonly reads: AgentReads;
	readonly clock: Clock;
	/** The tasks file's text as the writes left it in memory (null: none). */
	readonly text: () => Promise<string | null>;
	/** The undo steps as plain data: the pack's step is the last one done. */
	readonly undoState: () => UndoState;
	/** A title as an agent's memory compares it (`titleKey`). */
	readonly titleKey: (title: string) => string;
	/** What the program may not drag, before the screen's `takes` is asked (`AGENT_DROPS`). */
	readonly drops: AgentDropRules;
	/** The structure a typed text would make in the file (`typedStructure`, by the settings' markers); null for plain text. */
	readonly typedStructure: (text: string, as: TypedAs) => TypedStructure | null;
	/** A rule in the product's words, without its anchor, drawn from a task's `repeatDay` (`repeatNamed`); null for words the product does not take. */
	readonly repeatNamed: (text: string, day: LocalDate) => RepeatRule | null;
}

/** A `meta` command's outcome: the answer, and the metadata to save (null: unchanged). */
export interface MetaOutcome<A> {
	readonly answer: A;
	readonly meta: MetaFile | null;
}

/** The packs the journal keeps: an evening of packs. */
export const JOURNAL_PACKS = 50;
/** The packs `journal` answers by default. */
const JOURNAL_SHOWN = 10;

const STATUS: Readonly<Record<string, TaskStatus>> = { open: "todo", "in-progress": "inProgress", done: "done", "wont-do": "cancelled" };

const FIELDS: readonly Exclude<WireField, "parent">[] = ["title", "status", "place", "date", "due", "time", "section", "part", "labels", "projects", "repeat", "decideLater", "description", "subtasks", "collapsed", "nextStep"];

/** Why the core's `TaskItem.can` (or the task's state) refuses a step, by what refuses it. */
const NOT_ALLOWED = {
	move: "a subtask stands under its task, a closed task lies in Done: name the task, or reopen it first",
	toList: "the task stands on the timeline: a list takes no time; take its time off first (time <ref> none), then move it",
	removeDue: "the task has no due date the core takes off (today's stays)",
	setProject: "a subtask's projects are its task's: assign the task",
	firstStep: "a closed task gets no first step",
	fold: "a task without an open subtask has nothing to fold",
	annotate: "the task is closed: reopen it first",
	folder: "a folder only holds projects: no task is given one",
	nestInside: "a task goes under no task of its own: not itself, not one of its subtasks",
	closed: "the task is closed: reopen it first",
	timed: "the task stands on the timeline: a task on a time goes into no task and no list; take its time off first (time <ref> none)",
	nestTakes: "the parent does not take this task, as on the screen: under a task of Inbox or Backlog only a task of Inbox, Backlog or undated Soon; under a closed task none; move the task or the parent first",
	liftTop: "the task is no step: lift takes a subtask out of its task (a task moves by move)",
	repeat: "the task is closed: a closed task repeats no more; reopen it first",
	decideLater: "a closed task is put off no more, and a repeating one comes back by itself: reopen it, or take its repeat off (repeat <ref> none), first",
	liftTakes: "that list does not take this step, as on the screen: Inbox and Backlog take only a step of a task in Inbox, Backlog or undated Soon; lift it to soon or a day, then move it",
} as const;

/** The refusal the application names, in the table's words. */
const REFUSED: Readonly<Record<DropRefusal, keyof typeof NOT_ALLOWED>> = { inside: "nestInside", closed: "closed", timed: "timed", notStep: "liftTop" };

/** The column of the screen a list is drawn in: where a drop on its title lands. */
const COLUMN: Readonly<Record<Exclude<GroupedList, "now">, DropColumn>> = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soonFar", soonNear: "soonNear" };

/** What to use instead of typing a structure into a text (Decision 32): the option or command that writes it. */
const USE_INSTEAD: Readonly<Record<TypedStructure, string>> = {
	project: "a project goes by --project (add) or assign, never in the text",
	label: "a label goes by --label (add) or label, never in the text",
	date: "a date goes by --to <day> (add) or move, never in the text",
	time: "a time goes by --time (add) or time, never in the text",
	repeat: "a repeat goes by repeat <ref> <rule>, never in the text",
	fold: "folding goes by fold or unfold, never in the text",
	decideLater: "putting a task off goes by decide-later, never in the text",
	status: "a status goes by status, never in the text",
	checkbox: "a checkbox line is a subtask: make it by subtasks (or first-step), never in a description",
};

/** The writes of the whole task, whichever of its steps they name (Decide later spec, Decisions 9 and 11). */
const WHOLE_TASK: ReadonlySet<WriteCommand> = new Set(["repeat", "decide-later"]);

/** The rules `repeat` takes, for its refusal. */
const REPEAT_FORMS = "repeat takes a rule in the product's words: every day, every 3 days, every week (on the task's weekday), every week on Mon, Wed, every 2 weeks on Mon, Fri, every month (on the task's day), every month on the 5th, every 2 months on the 5th, every 3 days when done (or after done: counted from the day it is done), daily, weekly, monthly; none (null in a pack) takes the repeat off";

const NOTHING = {
	same: "nothing to write: the task already is so",
	moved: "only the task's line moved: its place and its fields are the same, its order in the list may differ",
	reordered: "the step stands elsewhere among its task's steps",
};

/** A task named by a step: by its id for this run, found again after every write. */
interface Named {
	readonly id: string;
}

/** The tasks a step names besides its own: `under` (add, nest) and `before` (nest). */
type NamedFields = { task?: Named; under?: Named; before?: Named };
/** The step's fields that name a task by a ref or `@name`. */
const REF_FIELDS = ["task", "under", "before"] as const;

/**
 * The program's writes (Jarvis spec, «Stage 1»): each step one call of the task service, the very write a menu, the quick
 * entry or the full screen makes; never a line, a date or a place of its own. A pack is one undo step, written all at once
 * or not at all by the host; each step finds its task by the step before (the task's id for this run).
 */
export class AgentWrites {
	constructor(private readonly s: AgentWriteServices) {}

	/** A pack of steps (a single command is a pack of one): what each did, the journal with it, the titles it moved. */
	async apply(steps: readonly WriteStep[], run: PackRun, journal: Journal | null): Promise<WriteOutcome<WirePackAnswer>> {
		const tidied = await this.tidy();
		this.checkShape(steps);
		const named = new Map<number, NamedFields>();
		const skipped = new Map<number, WireSkipped>();
		for (const [i, step] of steps.entries()) {
			if (step.item !== undefined && skipped.has(step.item)) continue;
			try {
				named.set(i, await this.resolve(step));
			} catch (e) {
				if (run.skipStale && step.item !== undefined && e instanceof AgentError && e.code === "staleTask") skipped.set(step.item, { item: step.item, error: { code: e.code, message: e.message } });
				else throw placed(e, step, i);
			}
		}
		this.skipDependents(steps, skipped);
		const before = await this.s.text();
		const aliases = new Map<string, string>();
		const answers: { readonly step: WriteStep; readonly answer: WireStepAnswer }[] = [];
		const moves: TitleMove[] = [];
		const nested: string[] = [];
		await this.s.undo.together(async () => {
			for (const [i, step] of steps.entries()) {
				if (step.item !== undefined && skipped.has(step.item)) continue;
				try {
					const open = step.do === "rename" || step.do === "nest" ? (await this.openTasks()).map((task) => task.title) : [];
					const { answer, top } = await this.step(step, named.get(i) ?? {}, aliases);
					answers.push({ step, answer });
					moves.push(...carriable(movedTitle(answer), open, this.s.titleKey));
					if (top) nested.push(...nestedTitle(answer, open, this.s.titleKey));
				} catch (e) {
					throw placed(e, step, i);
				}
			}
		});
		const wrote = (await this.s.text()) !== before;
		const items = itemsOf(answers);
		const id = wrote && !run.dryRun ? this.packId(this.packStep(), journal) : undefined;
		const answer: WirePackAnswer = {
			...(id !== undefined && { pack: id }),
			dryRun: run.dryRun ?? false,
			...(tidied && { tidied: true as const }),
			items,
			...(skipped.size > 0 && { skipped: [...skipped.values()] }),
		};
		if (id === undefined) return { answer, journal: null, moves: run.dryRun ? moves : [], ...(run.dryRun && nested.length > 0 && { nested }) };
		const pack: JournalPack = { id, at: this.moment(), items: items.map((item) => ({ ...(item.item !== undefined && { item: item.item }), steps: item.steps.map(journalStep) })), step: this.packStep() };
		return { answer, journal: { version: 1, packs: [...(journal?.packs ?? []), pack].slice(-JOURNAL_PACKS) }, moves, ...(nested.length > 0 && { nested }) };
	}

	/**
	 * The pack `id` taken back over the file as it is now, everything else changed since kept: the core is composed with
	 * that pack's step as its one step to undo (`packToUndo`). A line of it changed since: `undoConflict`, nothing written.
	 */
	async undo(pack: JournalPack, journal: Journal, dryRun: boolean): Promise<WriteOutcome<WireUndoAnswer>> {
		const tidied = await this.tidy();
		const open = (await this.openTasks()).map((task) => task.title);
		const outcome = await this.s.undo.undo();
		if (outcome !== "done") throw new AgentError("undoConflict", "a line the pack wrote, or one beside it, changed since (by hand, Sync or a later pack): nothing was taken back; propose the reverse as a new pack", undefined, undefined, { pack: pack.id, items: pack.items });
		const answer: WireUndoAnswer = { undone: pack.id, at: pack.at, dryRun, items: pack.items, ...(tidied && { tidied: true as const }) };
		const moves = carriable(pack.items.flatMap((item) => item.steps.flatMap((step) => (step.was === undefined ? [] : [{ from: step.title, to: step.was }]))).reverse(), open, this.s.titleKey);
		if (dryRun) return { answer, journal: null, moves };
		const at = this.moment();
		return { answer, journal: { ...journal, packs: journal.packs.map((p) => (p.id === pack.id ? { ...p, undone: at } : p)) }, moves };
	}

	/** The last packs, newest first, each with what its items did and whether it was taken back. */
	journal(journal: Journal | null, limit = JOURNAL_SHOWN): WireJournal {
		if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
		const packs = [...(journal?.packs ?? [])].reverse().slice(0, limit);
		return { packs: packs.map(({ id, at, items, undone }) => ({ id, at, items, ...(undone !== undefined && { undone }) })) };
	}

	/** `meta sync`: Jarvis's metadata brought up to the open tasks, and the tasks it lacks or holds stale. */
	async metaSync(stored: MetaFile | null, limit?: number): Promise<MetaOutcome<WireMetaSync>> {
		const open = await this.openTasks();
		const { meta, answer } = this.metaOver(stored).sync(open, this.s.days.today(), limit, await this.openSteps());
		return { answer, meta: changedMeta(stored, meta.data) };
	}

	/** `meta set`: the fields given on each task's entry, recorded for its next step today. */
	async metaSet(stored: MetaFile | null, asks: readonly MetaAsk[]): Promise<MetaOutcome<WireMetaSet>> {
		if (asks.length === 0) throw new AgentError("badArgument", "meta set takes at least one task");
		const open = await this.openTasks();
		let meta = this.metaOver(stored);
		const named: WireTask[] = [];
		const kept = new Map<string, readonly MetaField[]>();
		for (const ask of asks) {
			const task = await this.metaTask(ask.task, open);
			const { fields, by } = metaFields(ask as unknown as Readonly<Record<string, unknown>>);
			const set = meta.set(task, open, fields, by, this.s.days.today());
			meta = set.meta;
			if (set.kept.length > 0) kept.set(task.ref, set.kept);
			named.push(task);
		}
		const answer = this.metaAnswer(meta, named, open);
		return { answer: { tasks: answer.tasks.map((t) => (kept.has(t.ref) ? { ...t, kept: kept.get(t.ref)! } : t)) }, meta: changedMeta(stored, meta.data) };
	}

	/** `meta clear`: the task's four fields gone, `seen` kept. */
	async metaClear(stored: MetaFile | null, ref: string): Promise<MetaOutcome<WireMetaSet>> {
		const open = await this.openTasks();
		const task = await this.metaTask(ref, open);
		const meta = this.metaOver(stored).clear(task, open);
		return { answer: this.metaAnswer(meta, [task], open), meta: changedMeta(stored, meta.data) };
	}

	/** The metadata with the program's renames carried (`TitleMove`) and its nested titles kept (`nested`): null when nothing changed. */
	carried(stored: MetaFile, moves: readonly TitleMove[], nested: readonly string[] = []): MetaFile | null {
		return changedMeta(stored, this.metaOver(stored).carried(moves).nested(nested).data);
	}

	private metaOver(stored: MetaFile | null): AgentMeta {
		return new AgentMeta(stored ?? NO_META, this.s.titleKey);
	}

	/** The titles of the open steps (subtasks) at every depth: where a nested task's entry waits (`AgentMeta.sync`). */
	private async openSteps(): Promise<readonly string[]> {
		return this.s.drops.openStepTitles((await this.s.tasks.openTasks()).map(({ item }) => item));
	}

	/** The open top-level tasks, in `all`'s order, brief. */
	private async openTasks(): Promise<readonly WireTask[]> {
		return (await this.s.reads.all({ brief: true })).tasks;
	}

	/** The open top-level task a ref names: a subtask is `badArgument` (a step is described on its task), a closed task `notAllowed`. */
	private async metaTask(ref: string, open: readonly WireTask[]): Promise<WireTask> {
		const found = open.find((task) => task.ref === ref.trim());
		if (found !== undefined) return found;
		const key = await this.s.reads.keyOfRef(ref);
		if (key.path.length > 0) throw new AgentError("badArgument", "a subtask is a step: its estimates go on its task (meta set <the task's ref>)");
		throw new AgentError("notAllowed", "the task is closed: metadata is kept for open tasks only");
	}

	private metaAnswer(meta: AgentMeta, named: readonly WireTask[], open: readonly WireTask[]): WireMetaSet {
		const joined = meta.joined(open);
		return { tasks: named.map((task) => ({ ref: task.ref, title: task.title, meta: joined.get(task.ref)! })) };
	}

	/** The step a pack's id names, to compose the core with: no id `badArgument`, none in the journal `unknownPack`, taken back already `nothingToUndo`. */
	static packToUndo(journal: Journal | null, id: string | undefined): JournalPack {
		if (id === undefined || id.trim() === "") throw new AgentError("badArgument", "undo takes a pack's id: the pack a write answered");
		const pack = journal?.packs.find((p) => p.id === id.trim());
		if (pack === undefined) throw new AgentError("unknownPack", `no pack ${JSON.stringify(id)} in the journal: run journal`);
		if (pack.undone !== undefined) throw new AgentError("nothingToUndo", `the pack ${id} was taken back already (${pack.undone})`);
		return pack;
	}

	/** The journal as the file holds it; none for no file. A broken one throws: the host sets it aside. */
	static journalFrom(text: string | null): Journal | null {
		if (text === null) return null;
		const parsed = JSON.parse(text) as Journal;
		if (parsed?.version !== 1 || !Array.isArray(parsed.packs)) throw new Error("not a journal");
		return parsed;
	}

	/**
	 * The tasks file there (`tasksFileMissing` without it) and today's tidy written first, outside the pack's step, as the
	 * plugin does (every read tidies too): whether it changed the file.
	 */
	private async tidy(): Promise<boolean> {
		const before = await this.s.text();
		await this.s.reads.ready();
		await this.s.tasks.normalize();
		return (await this.s.text()) !== before;
	}

	/** The pack's shape: aliases made once and named after they are made, the arguments each command needs. */
	private checkShape(steps: readonly WriteStep[]): void {
		if (steps.length === 0) throw new AgentError("badArgument", "a pack takes at least one step");
		const made = new Set<string>();
		steps.forEach((step, i) => {
			const bad = (message: string) => new AgentError("badArgument", message, undefined, placeOf(step, i));
			for (const field of REF_FIELDS) {
				const ref = step[field];
				if (ref?.startsWith("@") && !made.has(ref.slice(1))) throw bad(`${ref} names no task an earlier add made (as)`);
			}
			if (step.as !== undefined) {
				if (step.do !== "add") throw bad("as goes with add");
				if (made.has(step.as)) throw bad(`as ${JSON.stringify(step.as)} twice`);
				made.add(step.as);
			}
			if (step.do !== "add" && step.task === undefined) throw bad(`${step.do} takes a task`);
			if (step.do === "add" && step.task !== undefined) throw bad("add takes no task: --under names its parent");
			if (step.do === "describe" && step.desc === undefined) throw bad("describe replaces the description: give --desc, its descHash as last read");
			if (step.do === "trace" && step.stopped !== undefined && step.desc === undefined) throw bad("trace --stopped replaces where the work stopped: give --desc, the descHash as last read");
			if (step.do === "trace" && step.dialog === undefined && step.result === undefined && step.stopped === undefined) throw bad("trace takes --dialog, --result or --stopped");
			if (step.do !== "nest" && step.before !== undefined) throw bad("before goes with nest");
			if (step.do === "repeat" && step.rule === undefined) throw bad(`repeat takes rule: ${REPEAT_FORMS}`);
			if (step.do !== "repeat" && step.rule !== undefined) throw bad("rule goes with repeat");
			if (step.do === "nest" && step.under === undefined) throw bad("nest takes under: the task it goes under");
			if (step.do === "nest" && (step.to !== undefined || step.section !== undefined)) throw bad("nest takes no to or section: a step stands under its task");
			if (step.do === "lift" && step.to === undefined) throw bad("lift takes a place: to");
			if (step.do !== "add" && step.do !== "nest" && step.under !== undefined) throw bad("under goes with add or nest");
			if (step.do === "add" && step.under !== undefined && (step.to !== undefined || step.section !== undefined || step.time !== undefined || (step.project?.length ?? 0) > 0)) throw bad("--under takes no --to, --section, --time or --project: a subtask stands under its task");
		});
	}

	/** The tasks a step names, by their ids for this run, from the refs read; a `desc` given checked against the description now. */
	private async resolve(step: WriteStep): Promise<NamedFields> {
		const named: NamedFields = {};
		for (const field of REF_FIELDS) {
			const ref = step[field];
			if (ref !== undefined && !ref.startsWith("@")) named[field] = await this.named(ref);
		}
		if (named.task !== undefined && step.desc !== undefined) {
			const item = await this.itemOf(named.task);
			if (descHash(item.description ?? undefined) !== step.desc.trim()) throw new AgentError("staleTask", "the description changed since the read (its descHash differs): read the task again");
		}
		return named;
	}

	private async named(ref: string): Promise<Named> {
		const key = await this.s.reads.keyOfRef(ref);
		const item = await this.s.tasks.find(key, "");
		if (item === null) throw new AgentError("staleTask", "the task is no longer where the ref says: read again");
		return { id: item.id };
	}

	/** Items with a step naming a task an item left out would have made are left out too (`after`). */
	private skipDependents(steps: readonly WriteStep[], skipped: Map<number, WireSkipped>): void {
		for (let grew = true; grew; ) {
			grew = false;
			const lost = new Map<string, number>();
			for (const step of steps) if (step.as !== undefined && step.item !== undefined && skipped.has(step.item)) lost.set(step.as, step.item);
			for (const step of steps) {
				if (step.item === undefined || skipped.has(step.item)) continue;
				const after = REF_FIELDS.map((field) => step[field]).flatMap((ref) => (ref?.startsWith("@") && lost.has(ref.slice(1)) ? [lost.get(ref.slice(1))!] : []))[0];
				if (after !== undefined) {
					skipped.set(step.item, { item: step.item, after });
					grew = true;
				}
			}
		}
	}

	/** One step: its task found by its id, the one core write it means, the task before and after. */
	private async step(step: WriteStep, named: NamedFields, aliases: Map<string, string>): Promise<{ readonly answer: WireStepAnswer; readonly top: boolean }> {
		const idOf = (ref: string | undefined, resolved: Named | undefined): string | undefined => (ref?.startsWith("@") ? aliases.get(ref.slice(1)) : resolved?.id);
		if (step.do === "add") {
			const id = await this.add(step, idOf(step.under, named.under));
			if (step.as !== undefined) aliases.set(step.as, id);
			const after = await this.wired(id);
			return { answer: { do: step.do, task: after?.ref ?? "", ...(step.as !== undefined && { as: step.as }), changed: [...FIELDS.filter((f) => after?.[f] !== undefined)], after }, top: false };
		}
		const asked = idOf(step.task, named.task)!;
		const item = WHOLE_TASK.has(step.do) ? await this.wholeOf(asked) : await this.itemOf({ id: asked });
		const id = item.id;
		const before = (await this.s.reads.taskAt(item.key))!;
		const was = await this.s.text();
		const parent = step.do === "nest" ? await this.itemOf({ id: idOf(step.under, named.under)! }) : null;
		const note = parent !== null ? await this.nest(item, parent, idOf(step.before, named.before)) : step.do === "lift" ? await this.lift(step, item) : await this.write(step, item);
		const after = await this.wired(id);
		const wrote = (await this.s.text()) !== was;
		const reparented = wrote && (step.do === "lift" || (parent !== null && !parent.allSubtasks.some((sub) => sub.id === id)));
		const changed: WireField[] = [...changedFields(before, after), ...(reparented ? (["parent"] as const) : [])];
		const moved = changed.length === 0 && wrote;
		const nested = parent !== null && wrote ? this.s.drops.nestEffects(item, parent) : undefined;
		const effects: StepEffects | undefined = id === asked ? nested : { wholeTask: item.title };
		const answer: WireStepAnswer = {
			do: step.do,
			task: after?.ref ?? before.ref,
			changed,
			...(changed.length === 0 && { note: moved ? (parent !== null ? NOTHING.reordered : NOTHING.moved) : (note ?? NOTHING.same) }),
			...(effects !== undefined && { effects }),
			before,
			after,
			...(parent !== null && { parent: await this.wired(parent.id) }),
		};
		return { answer, top: this.s.drops.topLevel(item) };
	}

	/** A new task where the step says, as the quick entry writes it there: its id. */
	private async add(step: WriteStep, under: string | undefined): Promise<string> {
		const text = this.typed(step.text);
		if (step.note !== undefined) this.plain(step.note, "description");
		const labels = (step.label ?? []).map((name) => this.labelName(name));
		const projects: string[] = [];
		for (const name of step.project ?? []) projects.push((await this.project(name)).name);
		let place: NewTaskPlace;
		if (step.under !== undefined) place = { kind: "subtask", parent: (await this.itemOf({ id: under! })).key, before: null };
		else if (step.time !== undefined) {
			if (step.section !== undefined) throw new AgentError("badArgument", "--time takes no --section: the timeline has none");
			const to = step.to === undefined ? null : await this.placeNamed(step.to);
			if (to !== null && to.kind !== "day") throw new AgentError("badArgument", "--time goes with a day: --to today, tomorrow, a date or +N");
			place = { kind: "slot", slot: slotOf(step.time, to?.date ?? this.s.days.today(), this.s.days.boundary()) };
		} else place = await this.newPlace(step.to ?? "inbox", step.section);
		const created = await this.s.tasks.createWithId(text, place, null, labels, projects.length > 0 ? projects : undefined, null, step.note ?? null);
		if (created === null) throw new AgentError("blank", "the text is blank: nothing to write");
		return created.id;
	}

	/** The one core write a step means; a note when it wrote nothing on purpose. */
	private async write(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		const t = this.s.tasks;
		const key = item.key;
		switch (step.do) {
			case "rename":
				await t.rename(key, this.typed(step.text));
				return undefined;
			case "first-step":
				if (!item.can.firstStep) throw notAllowed("firstStep");
				await t.firstStep(key, this.typed(step.text));
				return undefined;
			case "subtasks": {
				const texts = step.texts ?? (step.text === undefined ? [] : [step.text]);
				if (texts.every((text) => t.isBlank(text))) throw new AgentError("blank", "every text is blank: nothing to write");
				for (const text of texts) this.plain(text, "title");
				await t.addSubtasks(key, texts);
				return undefined;
			}
			case "fold":
				if (!item.can.fold) throw notAllowed("fold");
				await t.setCollapsed(key, true);
				return undefined;
			case "unfold":
				await t.setCollapsed(key, false);
				return undefined;
			case "move":
				return this.move(step, item);
			case "time":
				return this.time(step, item);
			case "undate":
				if (!item.can.removeDue) throw notAllowed("removeDue");
				await t.removeDue([key]);
				return undefined;
			case "status": {
				const status = STATUS[step.status ?? ""];
				if (status === undefined) throw new AgentError("badArgument", "status takes open, in-progress, done or wont-do");
				await t.setStatus(key, status);
				return undefined;
			}
			case "section":
				return this.section(step, item);
			case "label": {
				const name = this.labelName(step.name ?? step.text ?? "");
				const has = item.labels.some((label) => label.name === name);
				if (has !== (step.off ?? false)) return has ? "the label is on already" : "the label is off already";
				await t.toggleLabel([key], name);
				return undefined;
			}
			case "assign":
				return this.assign(step, item);
			case "repeat":
				return this.repeat(step, item);
			case "decide-later":
				return this.decideLater(step, item);
			case "describe":
				await this.describe(key, { kind: "own", markdown: this.plain(step.markdown ?? step.text ?? "", "description") });
				return undefined;
			case "note":
				if (!item.can.annotate) throw notAllowed("annotate");
				await this.describe(key, { kind: "point", text: this.typed(step.text, "description") });
				return undefined;
			case "context":
				if (!item.can.annotate) throw notAllowed("annotate");
				await this.describe(key, { kind: "context", text: this.typed(step.text, "description") });
				return undefined;
			case "trace":
				if (!item.can.annotate) throw notAllowed("annotate");
				await this.describe(key, { kind: "trace", ...(step.dialog !== undefined && { dialog: step.dialog }), ...(step.result !== undefined && { result: step.result }), ...(step.stopped !== undefined && { stopped: step.stopped }) });
				return undefined;
			default:
				throw new AgentError("badArgument", `${step.do} is no write`);
		}
	}

	/**
	 * The task, with its subtasks and description, a step of `parent`, right before its step `before` or last: the screen's
	 * drag into a card, the very check (`TaskService.takes`) and the very write (`drop` at a `nest` place). The core takes the
	 * task's own projects off (a step's projects are its task's) and opens a folded parent so the step is seen; a pack that
	 * wants it folded folds it after (`fold`). A step put among its own parent's steps is a reorder.
	 */
	private async nest(item: TaskItem, parent: TaskItem, beforeId: string | undefined): Promise<string | undefined> {
		const refusal = this.s.drops.nestRefusal(item, parent);
		if (refusal !== null) throw notAllowed(REFUSED[refusal]);
		const from = originOf(item);
		if (from === null) throw notAllowed("closed");
		let before: TaskItem | null = null;
		if (beforeId !== undefined) {
			before = parent.allSubtasks.find((sub) => sub.id === beforeId) ?? null;
			if (before === null) throw new AgentError("badArgument", "before names a step right under the parent: one of its subtasks (task <parent's ref> lists them)");
		}
		if (before?.id === item.id) return "the step is there already";
		const to: DropTo = { kind: "nest", parent: parent.key, before: before?.key ?? null };
		if (!(await this.s.tasks.takes([from], to))) throw notAllowed("nestTakes");
		await this.s.tasks.drop([{ key: item.key, from }], to, this.s.days.today());
		return undefined;
	}

	/**
	 * A step taken out of its task into a list or a day, at the end of its part without a section (`ScreenView.titleDrops`,
	 * the drop on a column's title) or of a section: the screen's drag of a step out of a card, its check and its write. It
	 * keeps its subtasks and description, and takes its task's projects on its own line.
	 */
	private async lift(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		const refusal = this.s.drops.liftRefusal(item);
		if (refusal !== null) throw notAllowed(REFUSED[refusal]);
		const from = originOf(item);
		if (from === null) throw notAllowed("closed");
		const place = await this.placeNamed(step.to ?? "");
		const today = this.s.days.today();
		let to: DropTo;
		let day = today;
		if (place.kind === "list") {
			const list = place.list as Exclude<GroupedList, "now">;
			to = step.section === undefined ? (await this.s.tasks.screen(today)).titleDrops[COLUMN[list]] : { kind: "group", list, date: null, group: await this.sectionIn(list, step.section), before: null };
		} else {
			day = place.date;
			const column = this.s.tasks.dayColumn(place.date);
			to = step.section === undefined ? (await this.s.tasks.screen(place.date)).titleDrops.day : { kind: "group", list: column.list, date: column.date, group: await this.sectionIn(column.list, step.section), before: null };
		}
		if (!(await this.s.tasks.takes([from], to))) throw notAllowed("liftTakes");
		await this.s.tasks.drop([{ key: item.key, from }], to, day);
		return undefined;
	}

	private describe(key: TaskKey, edit: DescriptionEdit): Promise<void> {
		return this.s.tasks.editDescription(key, edit);
	}

	/** A list (Pick a date's list tiles) or a day (Today, Tomorrow, Pick a date); with a section, into that section's end. */
	private async move(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		if (!item.can.move) throw notAllowed("move");
		if (step.to === undefined) throw new AgentError("badArgument", "move takes a place: inbox, backlog, soon, soon-far, soon-near or a day");
		const place = await this.placeNamed(step.to);
		const key = item.key;
		if (place.kind === "list") {
			if (!item.can.toList) throw notAllowed("toList");
			if (step.section !== undefined) await this.s.tasks.moveToGroup(key, place.list, await this.sectionIn(place.list, step.section), null);
			else await this.s.tasks.sendTo([key], LIST_PLACEMENT[place.list]);
			return undefined;
		}
		if (step.section !== undefined) {
			const list = this.s.tasks.dayColumn(place.date).list;
			await this.s.tasks.moveToGroup(key, list, await this.sectionIn(list, step.section), null, place.date);
		} else await this.s.tasks.postponeAll([key], place.date);
		return undefined;
	}

	/** On the timeline (the task's own day, else today; `day` names another), or off it with its date kept. */
	private async time(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		const time = (step.time ?? step.text ?? "").trim();
		if (time === "none") {
			await this.s.tasks.clearSlot(item.key);
			return undefined;
		}
		const refusal = this.s.drops.timeRefusal(item);
		if (refusal !== null) throw notAllowed(REFUSED[refusal]);
		const today = this.s.days.today();
		const own = item.day !== null && this.s.days.side(item.day) !== "past" ? item.day : today;
		await this.s.tasks.setSlot(item.key, slotOf(time, step.day === undefined ? own : this.dayNamed(step.day), this.s.days.boundary()));
		return undefined;
	}

	/** Into a section of its own list, or out of every section (`none`); a name the list lacks only with `new`. */
	private async section(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		if (!item.can.move) throw notAllowed("move");
		const list = item.list as GroupedList;
		const name = (step.name ?? step.text ?? "").trim();
		if (name === "") throw new AgentError("blank", "section takes a name, or none");
		const group = name.toLowerCase() === "none" ? null : step.new ? ((await this.sectionNamed(list, name)).found ?? name) : await this.sectionIn(list, name);
		await this.s.tasks.toSection([item.key], group);
		return undefined;
	}

	/** A project added or taken off as the Project page does; `none` takes every one off; `new` makes it first. */
	private async assign(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		if (!item.can.setProject) throw notAllowed("setProject");
		const name = (step.name ?? step.text ?? "").trim();
		if (name === "") throw new AgentError("blank", "assign takes a project's name, or none");
		if (name.toLowerCase() === "none") {
			if (item.projects.length === 0) return "the task has no project already";
			await this.s.tasks.setProject([item.key], null);
			return undefined;
		}
		if (step.new) {
			if (step.off) throw new AgentError("badArgument", "--new takes no --off");
			const made = await this.s.tasks.newProject(name, [item.key]);
			if (made === null) throw notAllowed("folder");
			return undefined;
		}
		const project = await this.project(name);
		const has = item.projects.some((p) => p.name === project.name);
		if (has !== (step.off ?? false)) return has ? "the task has the project already" : "the task has not the project";
		await this.s.tasks.toggleProject([item.key], project.name);
		return undefined;
	}

	/**
	 * The task menu's Repeat page: the rule set or replaced, or taken off (`none`, null), by the very write the page makes
	 * (`setRepeat`, the rule without its anchor, which the core sets at the task's day); its rule again writes nothing, as
	 * the page writes nothing then. A closed task repeats no more.
	 */
	private async repeat(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		const words = step.rule === null ? "none" : (step.rule ?? "").trim();
		const rule = words.toLowerCase() === "none" ? null : this.s.repeatNamed(words, item.whole.repeatDay);
		if (rule === null && words.toLowerCase() !== "none") throw new AgentError("badArgument", `not a repeat: ${JSON.stringify(words)}; ${REPEAT_FORMS}`);
		if (!item.whole.repeatable) throw notAllowed("repeat");
		if (sameRule(rule, item.whole.repeat)) return rule === null ? "the task has no repeat already" : "the task repeats so already";
		await this.s.tasks.setRepeat(item.key, rule);
		return undefined;
	}

	/** The task menu's Decide later: put off to a day, or by the core's own next interval (no day). */
	private async decideLater(step: WriteStep, item: TaskItem): Promise<string | undefined> {
		const date = step.to === undefined ? null : this.dayNamed(step.to);
		if (date !== null && this.s.days.side(date) === "today") throw new AgentError("badArgument", "a task is put off to tomorrow or a later day");
		if (!item.can.decideLater) throw notAllowed("decideLater");
		await this.s.tasks.decideLater([item.key], date);
		return undefined;
	}

	/** A place a task is put in: a list (`soon` while Soon is split is its near part) or a day not past. */
	private async placeNamed(text: string): Promise<{ readonly kind: "list"; readonly list: GroupedList } | { readonly kind: "day"; readonly date: LocalDate }> {
		const word = text.trim().toLowerCase();
		const funnel = this.s.tasks.funnel();
		const lists: Readonly<Record<string, GroupedList>> = { inbox: "inbox", backlog: "backlog", soon: funnel.split ? "soonNear" : "soon", ...(funnel.split && { "soon-far": "soonFar", "soon-near": "soonNear" }) };
		if (lists[word] !== undefined) return { kind: "list", list: lists[word] };
		if (funnel.split) for (const part of ["soonFar", "soonNear"] as const) if (funnel.names[part].trim().toLowerCase() === word) return { kind: "list", list: part };
		if (!funnel.split && (word === "soon-far" || word === "soon-near")) throw new AgentError("badArgument", "Soon is not split: say soon");
		return { kind: "day", date: this.dayNamed(text) };
	}

	/** Where `add` puts a task: the end of a section of a list, or of a day's list (today's is Now). */
	private async newPlace(to: string, section: string | undefined): Promise<NewTaskPlace> {
		const place = await this.placeNamed(to);
		if (place.kind === "list") return { kind: "list", list: place.list, group: section === undefined ? null : await this.sectionIn(place.list, section), before: null };
		const list = this.s.tasks.dayColumn(place.date).list;
		return { kind: "day", date: place.date, group: section === undefined ? null : await this.sectionIn(list, section), before: null };
	}

	/** A section of the list by its name, any case: `unknownSection` with the list's names. */
	private async sectionIn(list: GroupedList, name: string): Promise<string> {
		const { found, names } = await this.sectionNamed(list, name);
		if (found === undefined) throw new AgentError("unknownSection", `no section ${JSON.stringify(name)} in that list`, names);
		return found;
	}

	/**
	 * The one lookup of a section by name for every command (`--section`, `section`, `section --new`): the list's sections
	 * as the core reads them (`listSections`), the name matched ignoring case and the spaces around it; `--new` makes a
	 * section only when none matches, so a case never makes a second one.
	 */
	private async sectionNamed(list: GroupedList, name: string): Promise<{ readonly found?: string; readonly names: readonly string[] }> {
		const names = ((await this.s.tasks.listSections())[list] ?? []).flatMap((section) => (section.name === null ? [] : [section.name]));
		const found = names.find((section) => section.trim().toLowerCase() === name.trim().toLowerCase());
		return { ...(found !== undefined && { found }), names };
	}

	/** A label's name as the settings have it, by its name or its title, any case: `unknownLabel` with the labels' titles. */
	private labelName(text: string): string {
		const word = text.trim().toLowerCase();
		const levels = this.s.tasks.labelLevels();
		const found = levels.find((level) => level.name.toLowerCase() === word || labelTitle(level.name).toLowerCase() === word);
		if (found === undefined) throw new AgentError("unknownLabel", `no label ${JSON.stringify(text)}`, levels.map((level) => labelTitle(level.name)));
		return found.name;
	}

	/** A project of the tree by its name as every project call matches it: `unknownProject` with the closest names, a folder `notAllowed`. */
	private async project(name: string): Promise<ProjectRef> {
		const match = await this.s.tasks.projectNodeNamed(name);
		const project = match.node === null ? undefined : this.s.tasks.projects().find((p) => projectNodeOf(p.name) === match.node);
		if (project === undefined) throw new AgentError("unknownProject", `no project named ${JSON.stringify(name)}`, match.candidates);
		if (project.folder) throw notAllowed("folder");
		return project;
	}

	private dayNamed(text: string): LocalDate {
		const date = this.s.days.dayNamed(text.trim());
		if (date === null) throw new AgentError("badArgument", `not a place or a day: ${JSON.stringify(text)}; give inbox, backlog, soon, today, tomorrow, YYYY-MM-DD or +N`);
		if (this.s.days.side(date) === "past") throw new AgentError("badArgument", `${date} is past: a task is put on today or a later day`);
		return date;
	}

	/** A text as typed: `blank` for nothing, `badArgument` for structure in it (`plain`). */
	private typed(text: string | undefined, as: TypedAs = "title"): string {
		if (text === undefined || this.s.tasks.isBlank(text)) throw new AgentError("blank", "the text is blank: nothing to write");
		return this.plain(text, as);
	}

	/** Typed text never becomes structure (Decision 32): a text that would make a field, or a description with a checkbox line, is refused, naming what to use. */
	private plain(text: string, as: TypedAs): string {
		const structure = this.s.typedStructure(text, as);
		if (structure !== null) throw new AgentError("badArgument", `the text would write a ${structure} into the file: ${USE_INSTEAD[structure]}`);
		return text;
	}

	/** The task with this id for this run, closed ones and subtasks too. */
	private async itemOf(named: Named): Promise<TaskItem> {
		const item = await this.byId(named.id);
		if (item === null) throw gone();
		return item;
	}

	/** The whole task the one with this id belongs to: itself, or the top task it is a step of. */
	private async wholeOf(id: string): Promise<TaskItem> {
		const whole = (await this.wholeTasks()).find((task) => within([task], id) !== null);
		if (whole === undefined) throw gone();
		return whole;
	}

	private async byId(id: string): Promise<TaskItem | null> {
		return within(await this.wholeTasks(), id);
	}

	private async wholeTasks(): Promise<readonly TaskItem[]> {
		return [...(await this.s.tasks.openTasks()).map((t) => t.item), ...(await this.s.tasks.doneView())];
	}

	/** The task as `task <ref>` answers it now; null when it is gone. */
	private async wired(id: string): Promise<WireTask | null> {
		const item = await this.byId(id);
		return item === null ? null : this.s.reads.taskAt(item.key);
	}

	/** The pack's undo step as the journal keeps it: the last step done, its ids taken off (they live one run). */
	private packStep(): readonly JournalHunk[] {
		const done = this.s.undoState().done;
		return (done[done.length - 1] ?? []).map(({ removedIds: _removed, addedIds: _added, ...hunk }) => hunk);
	}

	/** `p<YYYYMMDD>-<HHMMSS>-<4 hex>` from the clock's second and the step's hash; a suffix when the journal has it already. */
	private packId(step: readonly JournalHunk[], journal: Journal | null): string {
		const at = this.s.clock.now();
		const base = `p${at.getFullYear()}${pad2(at.getMonth() + 1)}${pad2(at.getDate())}-${pad2(at.getHours())}${pad2(at.getMinutes())}${pad2(at.getSeconds())}-${textHash(JSON.stringify(step)).slice(0, 4)}`;
		const taken = new Set((journal?.packs ?? []).map((p) => p.id));
		let id = base;
		for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
		return id;
	}

	private moment(): string {
		const at = this.s.clock.now();
		return `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}T${pad2(at.getHours())}:${pad2(at.getMinutes())}:${pad2(at.getSeconds())}`;
	}
}

const LIST_PLACEMENT: Readonly<Record<GroupedList, Placement>> = { inbox: { kind: "inbox" }, backlog: { kind: "backlog" }, soon: { kind: "soon" }, soonFar: { kind: "soonFar" }, soonNear: { kind: "soonNear" }, now: { kind: "now" } };

const pad2 = (n: number) => String(n).padStart(2, "0");

/** The metadata when it differs from what was stored (none stored counts as different: the first command creates the file); else null. */
function changedMeta(stored: MetaFile | null, next: MetaFile): MetaFile | null {
	return stored !== null && JSON.stringify(stored) === JSON.stringify(next) ? null : next;
}

/** A top-level task a `nest` made a step, its title owned by it alone among the open tasks just before: its entry is kept. */
function nestedTitle(answer: WireStepAnswer, open: readonly string[], titleKey: (title: string) => string): string[] {
	if (answer.do !== "nest" || answer.before === undefined || answer.after === null || answer.changed.length === 0) return [];
	const title = answer.before.title;
	return open.filter((t) => titleKey(t) === titleKey(title)).length === 1 ? [title] : [];
}

/** The task with this id among these and their subtasks at every depth. */
function within(items: readonly TaskItem[], id: string): TaskItem | null {
	for (const item of items) {
		const found = item.id === id ? item : within(item.allSubtasks, id);
		if (found) return found;
	}
	return null;
}

function gone(): AgentError {
	return new AgentError("staleTask", "the task is gone: read again");
}

function notAllowed(why: keyof typeof NOT_ALLOWED): AgentError {
	return new AgentError("notAllowed", NOT_ALLOWED[why]);
}

function placeOf(step: WriteStep, index: number): PackPlace {
	return { ...(step.item !== undefined && { item: step.item }), step: index };
}

/** A failure of a step, said with where in the pack it is; the core's own failures in the program's codes. */
function placed(e: unknown, step: WriteStep, index: number): AgentError {
	const where = placeOf(step, index);
	if (e instanceof AgentError) return e.place ? e : new AgentError(e.code, e.message, e.candidates, where, e.detail);
	const code = (e as { code?: unknown }).code;
	const message = e instanceof Error ? e.message : String(e);
	if (code === "staleTask") return new AgentError("staleTask", "the task changed since the read: read again", undefined, where);
	if (code === "tasksFileMissing") return new AgentError("tasksFileMissing", message, undefined, where);
	return new AgentError("failed", message, undefined, where);
}

/** A slot that ends as its day does ends this many minutes after the day's start. */
const DAY_MINUTES = 24 * 60;

/**
 * `HH:MM` or `HH:MM-HH:MM` of a day as the timeline has it: a time before the day's start is that day's night, on the next
 * date (00:30 of the 18th is written on the 19th), and a slot may pass midnight, never the day's end.
 */
function slotOf(text: string, day: LocalDate, boundary: DayBoundary): ReturnType<DayBoundary["slotAt"]> {
	const m = /^(\d{1,2}):(\d{2})(?:-(\d{1,2}):(\d{2}))?$/.exec(text.trim());
	const offset = (h: string, mm: string) => (Number(h) < 24 && Number(mm) < 60 ? boundary.offsetOfHour(Number(h)) + Number(mm) : Number.NaN);
	const start = m ? offset(m[1], m[2]) : Number.NaN;
	const until = m?.[3] === undefined ? null : offset(m[3], m[4]);
	const end = until === 0 ? DAY_MINUTES : until;
	if (Number.isNaN(start) || (end !== null && !(end > start))) throw new AgentError("badArgument", `not a time: ${JSON.stringify(text)}; give HH:MM or HH:MM-HH:MM, the end after the start`);
	return boundary.slotAt(day, start, end);
}

/** The wire without its refs and hashes, which say nothing of what changed. */
function plain(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(plain);
	if (value === null || typeof value !== "object") return value;
	return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "ref" && key !== "descHash").map(([key, v]) => [key, plain(v)]));
}

function changedFields(before: WireTask, after: WireTask | null): WireField[] {
	if (after === null) return ["status"];
	return FIELDS.filter((field) => JSON.stringify(plain(before[field])) !== JSON.stringify(plain(after[field])));
}

/** A top-level title the step changed: its metadata's entry goes with it. */
function movedTitle(answer: WireStepAnswer): TitleMove[] {
	const { before, after } = answer;
	if (!before || !after || before.place === undefined || before.title === after.title) return [];
	return [{ from: before.title, to: after.title }];
}

function journalStep(answer: WireStepAnswer): JournalStep {
	const title = answer.after?.title ?? answer.before?.title ?? "";
	const was = movedTitle(answer)[0]?.from;
	return { do: answer.do, title, ...(was !== undefined && { was }), changed: answer.changed };
}

/** The steps' answers by item, in the order the items first come. */
function itemsOf(answers: readonly { readonly step: WriteStep; readonly answer: WireStepAnswer }[]): WireItemAnswer[] {
	const items: { item?: number; steps: WireStepAnswer[] }[] = [];
	for (const { step, answer } of answers) {
		const found = items.find((i) => i.item === step.item);
		if (found) found.steps.push(answer);
		else items.push({ ...(step.item !== undefined && { item: step.item }), steps: [answer] });
	}
	return items;
}
