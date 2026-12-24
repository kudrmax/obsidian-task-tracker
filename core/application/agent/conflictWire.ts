import type { TaskKey, TaskStatus } from "../contracts";
import type { WireTask } from "./agentWire";

/** A conflict copy Obsidian Sync left beside the tasks file, as its name tells: the device that wrote it and when. */
export interface ConflictCopyName {
	readonly file: string;
	readonly device: string;
	readonly at: Date;
}

/** The tasks file as it was saved once: when, and its text. */
export interface FileVersion {
	readonly at: Date;
	readonly text: string;
}

/** The files the conflicts are read from: the ones beside the tasks file, and the tasks file's saved history. */
export interface ConflictFiles {
	/** The names of the files in the tasks file's folder. */
	names(): Promise<readonly string[]>;
	/** A file of that folder by its name; null when it is gone. */
	read(name: string): Promise<string | null>;
	/** The tasks file's versions saved from `since` to `until`, oldest first; none without a history. */
	versions(since: Date, until: Date): Promise<readonly FileVersion[]>;
}

/** No conflict copies and no history: every host but the agents' program. */
export const NO_CONFLICT_FILES: ConflictFiles = { names: async () => [], read: async () => null, versions: async () => [] };

/** How far back a copy's base is looked for: the phone writes a state hours, rarely days, old. */
export const BASE_WINDOW_DAYS = 3;
/** With no version in that window (a gap in the backups, an old copy), the base is looked for this far back (#125). */
export const BASE_FAR_DAYS = 30;

/** What a copy changed in a task: one kind or several. */
export type ConflictChangeKind = "added" | "removed" | "done" | "reopened" | "moved" | "edited" | "subtasks";

/** A task as one side has it: where the reading of that side's text has it, its title and status. */
export interface ConflictSide {
	readonly key: TaskKey;
	/** Its line in that side's text as stored, from 0; null for a task only today's reading made. */
	readonly line: number | null;
	readonly title: string;
	readonly status: TaskStatus;
}

/**
 * A task a copy changed. `apply`: the tasks file left the task as the base had it, so the copy's change goes in; `ask`:
 * the tasks file changed it too, otherwise, or there is no base to tell whose change it is.
 */
export interface ConflictChange {
	readonly verdict: "apply" | "ask";
	readonly kinds: readonly ConflictChangeKind[];
	readonly base: ConflictSide | null;
	readonly copy: ConflictSide | null;
	readonly now: ConflictSide | null;
	/** The task's lines in the copy, its subtasks and description with it; null when the copy has no such task. */
	readonly lines: readonly string[] | null;
}

/** The rules of comparing a conflict copy with the tasks file, over the tasks file's own reading. */
export interface ConflictRules {
	/** The copy a file of the tasks file's folder is, by its name; null for any other file. */
	copyNamed(file: string, tasksFile: string): ConflictCopyName | null;
	/** How many tasks differ between two texts: on one side only, or on both but not alike. */
	apart(a: string, b: string): number;
	/** The version the copy started from: the one with the fewest tasks apart from it, the latest of those; null for none. */
	baseOf(copy: string, versions: readonly FileVersion[]): FileVersion | null;
	/** The copy's own changes, each task once; without a base, every difference from the tasks file, all to ask. */
	changes(base: string | null, copy: string, now: string): readonly ConflictChange[];
	/**
	 * When the tasks file came to have the task of a change these rules gave as it has it now: `changedAt`, the first
	 * saved version of the last run of versions with the task as now, null when no saved version has it so yet;
	 * `before`, the version right before that run, the base at the earliest. The file's change was made between the two.
	 */
	fileChange(change: ConflictChange, base: FileVersion, later: readonly FileVersion[]): FileChange;
}

export interface FileChange {
	readonly before: Date;
	readonly changedAt: Date | null;
}

/** A task a copy changed, in the program's words: each side as `task` answers it, null where the task is not. */
export interface WireConflictChange {
	readonly title: string;
	readonly change: ConflictChangeKind | readonly ConflictChangeKind[];
	readonly base: WireTask | null;
	readonly copy: WireTask | null;
	readonly now: WireTask | null;
	readonly lines?: readonly string[];
	/** An ask with a base: when the tasks file's side of the task, as it is now, was first saved; null when only the file has it yet. */
	readonly nowChangedAt?: string | null;
}

/** One conflict copy: its file, device and time, the base it started from, and its changes. */
export interface WireConflictCopy {
	readonly file: string;
	readonly device: string;
	readonly at: string;
	readonly base: string | null;
	readonly stale: boolean;
	readonly apply: readonly WireConflictChange[];
	readonly ask: readonly WireConflictChange[];
}

export interface WireConflicts {
	/** The tasks file, from the vault's root: the copies lie in its folder. */
	readonly tasksFile: string;
	readonly copies: readonly WireConflictCopy[];
}
