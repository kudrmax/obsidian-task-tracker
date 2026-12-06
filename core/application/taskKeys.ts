import { foldedText } from "../domain/search";
import type { TaskEntry } from "../domain/TaskDocument";
import type { TaskKey } from "./contracts";

/** The key of a task as read: its place and line, and its id, which names it after writes moved its place. */
export function keyOf(entry: TaskEntry): TaskKey {
	return { section: entry.section, index: entry.index, path: entry.path, raw: entry.raw, id: entry.id };
}

/** The same place in the file: section, index and path. Two reads of one place match even when its line changed. */
export function samePlace(a: TaskKey, b: TaskKey): boolean {
	return a.section === b.section && a.index === b.index && a.path.length === b.path.length && a.path.every((i, k) => b.path[k] === i);
}

/** The same line as read, wherever it stands. */
export function sameLine(a: TaskKey, b: TaskKey): boolean {
	return a.raw === b.raw;
}

/** A string that names the task as read: equal for equal keys, raw line included. */
export function keyId(key: TaskKey): string {
	return `${key.section}:${key.index}:${key.path.join(".")}:${key.raw}`;
}

/** `a` sits under `b`, at any depth. */
export function isUnder(a: TaskKey, b: TaskKey): boolean {
	return a.section === b.section && a.index === b.index && b.path.length < a.path.length && b.path.every((i, k) => a.path[k] === i);
}

/**
 * A title as an agent's memory compares it (`TaskItem.title`, links as their words): whitespace runs one space, trimmed,
 * case and accents aside («ё» is «е»). Two titles of one key are the same task to it.
 */
export function titleKey(title: string): string {
	return foldedText(title.replace(/\s+/g, " ").trim());
}
