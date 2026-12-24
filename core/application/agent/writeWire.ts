import type { TaskItem, UndoState } from "../contracts";
import type { WireTask } from "./agentWire";

/** The write commands of the program, each a step of a pack. */
export type WriteCommand = "add" | "rename" | "first-step" | "subtasks" | "fold" | "unfold" | "move" | "time" | "undate" | "status" | "section" | "label" | "assign" | "describe" | "note" | "context" | "trace" | "nest" | "lift" | "repeat" | "decide-later";

/** A status as a write names it. */
export type WriteStatus = "open" | "in-progress" | "done" | "wont-do";

/**
 * One step of a pack: a write command's name and its arguments by its options' names (Jarvis spec, «Packs»). `task`: the
 * ref of the task it writes, or `@name` of a task an earlier `add` made (`as`). `item`: the number of Max's proposal it
 * belongs to.
 */
export interface WriteStep {
	readonly do: WriteCommand;
	readonly task?: string;
	readonly item?: number;
	readonly as?: string;
	readonly text?: string;
	readonly texts?: readonly string[];
	/** The place of `add`, `move`, `lift`; the day of `decide-later` (none: the core picks it). */
	readonly to?: string;
	readonly section?: string;
	readonly under?: string;
	readonly time?: string;
	readonly day?: string;
	readonly project?: readonly string[];
	readonly label?: readonly string[];
	readonly note?: string;
	readonly status?: string;
	readonly name?: string;
	readonly off?: boolean;
	readonly new?: boolean;
	readonly markdown?: string;
	readonly desc?: string;
	readonly dialog?: string;
	readonly result?: string;
	readonly stopped?: string;
	/** `nest`: the step of `under` the task goes right before, by its ref or `@name` (none: last). */
	readonly before?: string;
	/** `repeat`: the rule in the product's words (`every 2 weeks on Mon, Fri`); null or `none` takes the repeat off. */
	readonly rule?: string | null;
}

/** How a pack is run: `skipStale` leaves out an item whose task changed since the read; `dryRun` writes nothing. */
export interface PackRun {
	readonly skipStale?: boolean;
	readonly dryRun?: boolean;
}

/** The wire fields a step's `changed` names. */
export type WireField = "title" | "status" | "place" | "date" | "due" | "time" | "section" | "part" | "labels" | "projects" | "repeat" | "decideLater" | "description" | "subtasks" | "collapsed" | "nextStep" | "parent";

/**
 * What a step's write did that its own words do not say. `nest`: `NestEffects`. `repeat` and `decide-later` named a step:
 * `wholeTask`, the title of the task it belongs to, which is the one written and answered (`task`, `before`, `after`).
 */
export interface StepEffects extends NestEffects {
	readonly wholeTask?: string;
}

/** One step as written: the task before and after (`after` with its fresh ref; none before an `add`), and what changed (`parent`: `nest` or `lift` put it under another task or took it out of its own). */
export interface WireStepAnswer {
	readonly do: WriteCommand;
	readonly task: string;
	readonly as?: string;
	readonly changed: readonly WireField[];
	readonly note?: string;
	readonly before?: WireTask;
	readonly after: WireTask | null;
	/** `nest`: the parent as it stands after the step, its subtasks with the task among them. */
	readonly parent?: WireTask | null;
	/** What the core did besides, or to which task: see `StepEffects`. */
	readonly effects?: StepEffects;
}

export interface WireItemAnswer {
	readonly item?: number;
	readonly steps: readonly WireStepAnswer[];
}

export interface WireSkipped {
	readonly item: number;
	readonly error?: { readonly code: string; readonly message: string };
	/** Left out because it names a task an item left out (that item's number) would have made. */
	readonly after?: number;
}

/** What a write answers: the pack's id (none for a dry run or a pack that changed nothing), each item's steps, the items left out. */
export interface WirePackAnswer {
	readonly pack?: string;
	readonly dryRun: boolean;
	readonly tidied?: true;
	readonly items: readonly WireItemAnswer[];
	readonly skipped?: readonly WireSkipped[];
}

/** One changed block of the pack's undo step, as the journal keeps it: text only, no ids. */
export type JournalHunk = UndoState["done"][number][number];

/** A step as the journal sums it up: the task's title after it, its top-level title before when that changed. */
export interface JournalStep {
	readonly do: WriteCommand;
	readonly title: string;
	readonly was?: string;
	readonly changed: readonly WireField[];
}

export interface JournalPack {
	readonly id: string;
	readonly at: string;
	readonly items: readonly { readonly item?: number; readonly steps: readonly JournalStep[] }[];
	readonly step: readonly JournalHunk[];
	readonly undone?: string;
}

/** `Jarvis/journal.json`: the program's last packs, newest last. */
export interface Journal {
	readonly version: 1;
	readonly packs: readonly JournalPack[];
}

/** What `undo` answers. */
export interface WireUndoAnswer {
	readonly undone: string;
	readonly at: string;
	readonly dryRun: boolean;
	readonly items: JournalPack["items"];
	readonly tidied?: true;
}

/** What `journal` answers: the last packs, newest first. */
export interface WireJournal {
	readonly packs: readonly { readonly id: string; readonly at: string; readonly items: JournalPack["items"]; readonly undone?: string }[];
}

/** A top-level title the program changed: the metadata's entry goes with it. */
export interface TitleMove {
	readonly from: string;
	readonly to: string;
}

/** A write run's outcome for the host: the answer, the journal to save (null: unchanged), the titles moved. */
export interface WriteOutcome<A> {
	readonly answer: A;
	readonly journal: Journal | null;
	readonly moves: readonly TitleMove[];
	/** Top-level titles a `nest` made steps: their metadata's entries are kept while the step is open (`AgentMeta.nested`). */
	readonly nested?: readonly string[];
}

/** What a `nest` did besides putting the task under its parent. */
export interface NestEffects {
	readonly projectsRemoved?: readonly string[];
	readonly parentUnfolded?: true;
	/** A step repeats only with its whole task: the nested task's own repeat is gone. */
	readonly repeatRemoved?: true;
}

/** Why the program does not drag a task where it is asked to: into itself, a closed one, one on a time, a task that is no step. */
export type DropRefusal = "inside" | "closed" | "timed" | "notStep";

/** The application's answers on a drag the program makes (`agentDrops.ts`): the program compares no task field itself. */
export interface AgentDropRules {
	/** Why `item` may not go under `parent`, before the screen's `takes` is asked; null: ask it. */
	nestRefusal(item: TaskItem, parent: TaskItem): DropRefusal | null;
	/** Why `item` may not be lifted out of its task; null: ask `takes`. */
	liftRefusal(item: TaskItem): DropRefusal | null;
	/** Why the task goes on no time: a closed step stays under its task (#205). */
	timeRefusal(item: TaskItem): DropRefusal | null;
	/** A task, not a step: its title may own metadata. */
	topLevel(item: TaskItem): boolean;
	/** The open steps' titles under these tasks, at every depth. */
	openStepTitles(tasks: readonly TaskItem[]): string[];
	/** What the core's nest does besides, for the answer: `item`'s own projects, `parent` folded; none when neither. */
	nestEffects(item: TaskItem, parent: TaskItem): NestEffects | undefined;
}
