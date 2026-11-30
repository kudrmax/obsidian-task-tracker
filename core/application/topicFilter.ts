import { flatten, type TaskDocument, type TaskEntry } from "../domain/TaskDocument";
import type { ProjectsNodeId, ProjectsScreenState, TopicFilterState, TopicTask } from "./contracts";

/** A topic's context starts so: `topic:<run>|<node>`, no project node does (`project:…`, `all`, `none`, `done`). */
const TOPIC_PREFIX = "topic:";
const NODE_AFTER = "|";

/** The main screen's filter while a topic is on: the topic's context over the node chosen (null: none). */
export function topicNode(topic: TopicFilterState, node: ProjectsNodeId | null): ProjectsNodeId {
	return `${TOPIC_PREFIX}${topic.run}${NODE_AFTER}${node ?? "all"}`;
}

export function isTopicNode(filter: ProjectsNodeId | null | undefined): boolean {
	return typeof filter === "string" && filter.startsWith(TOPIC_PREFIX);
}

/** The node of the tree a filter stands for: a topic's context the node under it, any other as it is. */
export function baseNode(filter: ProjectsNodeId): ProjectsNodeId {
	if (!isTopicNode(filter)) return filter;
	const at = filter.indexOf(NODE_AFTER);
	return at < 0 ? "all" : filter.slice(at + 1);
}

/** The tasks a filter narrows to by topic: the device's topic under a topic's context; null (no narrowing) otherwise. */
export function topicFound(filter: ProjectsNodeId | null | undefined, state: ProjectsScreenState): ReadonlySet<string> | null {
	if (!isTopicNode(filter) || !state.topic) return null;
	return new Set(state.topic.found.map((task) => task.id));
}

/** A task at the top of its tree shows under a topic when it or any task under it, at any depth, was found. */
export function topicShows(found: ReadonlySet<string>): (entry: TaskEntry) => boolean {
	return (entry) => flatten([entry]).some((each) => found.has(each.id));
}

/** The topic on, with the tasks of `doc` that `ids` names; none of them (or a blank text): off. */
export function topicStarted(state: ProjectsScreenState, text: string, ids: readonly string[], doc: TaskDocument): ProjectsScreenState {
	const found = tasksOf(doc, ids);
	const words = text.trim();
	if (found.length === 0 || words === "") return topicCleared(state);
	return { ...state, topic: { text: words, run: (state.topic?.run ?? 0) + 1, found } };
}

export function topicCleared(state: ProjectsScreenState): ProjectsScreenState {
	if (state.topic === undefined) return state;
	const { topic: _gone, ...rest } = state;
	return rest;
}

/** The tasks a write of this service made (`after` has, `before` hasn't) join the topic; the lines of its tasks follow `after`. */
export function topicFollowed(state: ProjectsScreenState, before: TaskDocument, after: TaskDocument): ProjectsScreenState {
	if (!state.topic) return state;
	const old = new Set(flatten(before.allTasks()).map((entry) => entry.id));
	const made = flatten(after.allTasks()).filter((entry) => !old.has(entry.id));
	const known = new Set(state.topic.found.map((task) => task.id));
	const joined = [...state.topic.found, ...made.filter((entry) => !known.has(entry.id)).map(taskOf)];
	return withFound(state, linesIn(joined, after));
}

/** The topic's tasks' lines as `doc` has them: a task it lacks keeps its last line (an undo may bring it back). */
export function topicLines(state: ProjectsScreenState, doc: TaskDocument): ProjectsScreenState {
	return state.topic ? withFound(state, linesIn(state.topic.found, doc)) : state;
}

/**
 * The topic a service made anew reads from the device: its tasks found again by their lines (every task on such a line),
 * the ones no line names dropped; none left: off.
 */
export function topicRestored(state: ProjectsScreenState, doc: TaskDocument): ProjectsScreenState {
	if (!state.topic) return state;
	const lines = new Set(state.topic.found.map((task) => task.line));
	const found = flatten(doc.allTasks()).filter((entry) => lines.has(lineOf(entry))).map(taskOf);
	if (found.length === 0) return topicCleared(state);
	return withFound(state, found);
}

function withFound(state: ProjectsScreenState, found: readonly TopicTask[]): ProjectsScreenState {
	const topic = state.topic!;
	const same = found.length === topic.found.length && found.every((task, i) => task.id === topic.found[i].id && task.line === topic.found[i].line);
	return same ? state : { ...state, topic: { ...topic, found } };
}

function linesIn(found: readonly TopicTask[], doc: TaskDocument): readonly TopicTask[] {
	const all = new Map(flatten(doc.allTasks()).map((entry) => [entry.id, entry]));
	return found.map((task) => {
		const entry = all.get(task.id);
		return entry ? taskOf(entry) : task;
	});
}

function tasksOf(doc: TaskDocument, ids: readonly string[]): readonly TopicTask[] {
	const wanted = new Set(ids);
	return flatten(doc.allTasks()).filter((entry) => wanted.has(entry.id)).map(taskOf);
}

function taskOf(entry: TaskEntry): TopicTask {
	return { id: entry.id, line: lineOf(entry) };
}

function lineOf(entry: TaskEntry): string {
	return entry.raw.trim();
}
