import type { TaskEntry } from "./TaskDocument";

const INDENT_RE = /^[ \t]*/;

/** A new description starts as one empty point; the point alone is no description. */
export const DESCRIPTION_TEMPLATE = "- ";

function indentOf(line: string): string {
	return INDENT_RE.exec(line)![0];
}

/** A task's own nested lines without a checkbox, raw, in file order: the lines of its subtasks, theirs included, are left out. */
export function descriptionLines(entry: TaskEntry): readonly string[] {
	const lines: string[] = [];
	const children = entry.task.children;
	let next = 0;
	for (let i = 0; i < children.length; i++) {
		const sub = entry.subtasks[next];
		if (sub && children[i] === sub.raw) {
			i += sub.task.children.length;
			next++;
		} else lines.push(children[i]);
	}
	return lines;
}

/** The indent the description's first level has in the file; null without a description. */
export function descriptionIndent(entry: TaskEntry): string | null {
	const lines = descriptionLines(entry);
	if (lines.length === 0) return null;
	return lines.map(indentOf).reduce((a, b) => (b.length < a.length ? b : a));
}

/** The description as Markdown: its lines with the indent of its first level taken off; null without one. */
export function descriptionMarkdown(entry: TaskEntry): string | null {
	const indent = descriptionIndent(entry);
	if (indent === null) return null;
	return descriptionLines(entry)
		.map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()))
		.join("\n");
}

/** The lines Markdown makes in a task: blank ones would end the task in the file, so they go; a lone empty point makes none. */
export function markdownLines(markdown: string): readonly string[] {
	if (markdown.trim() === DESCRIPTION_TEMPLATE.trim()) return [];
	return markdown.split(/\r?\n/).filter((line) => line.trim() !== "");
}

/** What starts a description line Max adds as context about the task, for any agent that reads the file. */
export const CONTEXT_PREFIX = "Контекст: ";

/** The context line for `text`: a top-level point, the text trimmed, its line breaks and runs of whitespace one space; null for a blank text. */
export function contextLine(text: string): string | null {
	const joined = text.trim().replace(/\s+/g, " ");
	return joined === "" ? null : `- ${CONTEXT_PREFIX}${joined}`;
}

/** The description Markdown with the context line for `text` after its last line (the whole description when there is none); null for a blank text. */
export function withContext(markdown: string | null, text: string): string | null {
	const line = contextLine(text);
	if (line === null) return null;
	return markdown === null ? line : `${markdown}\n${line}`;
}

/** An edit of a description by kind: Max's own lines replaced, a point added, a context line, or the work trace. */
export type DescriptionEdit =
	| { readonly kind: "own"; readonly markdown: string }
	| { readonly kind: "point"; readonly text: string }
	| { readonly kind: "context"; readonly text: string }
	| { readonly kind: "trace"; readonly dialog?: string; readonly result?: string; readonly stopped?: string };

/** The work trace of `work-on-task-with-agent`, in its order: the dialogs, the results, where the work stopped. */
const TRACE_ITEMS = ["dialogs", "results", "stopped"] as const;
type TraceItem = (typeof TRACE_ITEMS)[number];
type BlockKind = TraceItem | "context" | "own";

const DIALOGS_LINE = "- Диалоги:";
const RESULTS_LINE = "- Результаты:";
const STOPPED_PREFIX = "- Остановился:";
const SUB_INDENT = "\t";

/** A first-level line with the lines nested under it; a deeper line with no line above it is a block of its own. */
interface Block {
	readonly lines: readonly string[];
	readonly kind: BlockKind;
}

function kindOf(head: string): BlockKind {
	if (head.trimEnd() === DIALOGS_LINE) return "dialogs";
	if (head.trimEnd() === RESULTS_LINE) return "results";
	if (head.startsWith(STOPPED_PREFIX)) return "stopped";
	if (head.startsWith(`- ${CONTEXT_PREFIX}`)) return "context";
	return "own";
}

function blocksOf(markdown: string | null): Block[] {
	const blocks: { lines: string[]; kind: BlockKind }[] = [];
	for (const line of markdown === null ? [] : markdown.split(/\r?\n/)) {
		if (line.trim() === "") continue;
		const top = indentOf(line) === "";
		if (!top && blocks.length > 0) blocks[blocks.length - 1].lines.push(line);
		else blocks.push({ lines: [line], kind: top ? kindOf(line) : "own" });
	}
	return blocks;
}

function joined(blocks: readonly Block[]): string | null {
	const lines = blocks.flatMap((block) => block.lines);
	return lines.length === 0 ? null : lines.join("\n");
}

/** One line of text: trimmed, its line breaks and runs of whitespace one space. */
function oneLine(text: string): string {
	return text.trim().replace(/\s+/g, " ");
}

/**
 * The description after `edit`, as blocks: a block whose line is `- Диалоги:`, `- Результаты:` or `- Остановился: …` is
 * the trace's, `- Контекст: …` a context block, every other block Max's own. An edit changes only blocks of its kind, every
 * other block staying line for line, in order. `own`: the new lines take the first own block's place (the start when
 * none), the other own blocks go. `point`: `- <text>` after the last own block. `context`: the context line last.
 * `trace`: a link under Диалоги, a note under Результаты (wrapped in `[[ ]]`), never twice; Остановился replaced in
 * place; a new item before the trace's items that follow it in order, else after the trace's last block, else before the
 * first context block, else last. Null for no description; the markdown itself when nothing changes.
 */
export function editedDescription(markdown: string | null, edit: DescriptionEdit): string | null {
	const blocks = blocksOf(markdown);
	const same = () => markdown;
	switch (edit.kind) {
		case "own": {
			const own = blocksOf(markdownLines(edit.markdown).join("\n")).map((b) => ({ ...b, kind: "own" as const }));
			const first = blocks.findIndex((b) => b.kind === "own");
			const others = blocks.filter((b) => b.kind !== "own");
			const at = first < 0 ? 0 : blocks.slice(0, first).filter((b) => b.kind !== "own").length;
			return changed(markdown, joined([...others.slice(0, at), ...own, ...others.slice(at)]));
		}
		case "point": {
			const point = pointLines(edit.text);
			if (point.length === 0) return same();
			const last = blocks.map((b) => b.kind).lastIndexOf("own");
			const at = last < 0 ? 0 : last + 1;
			return joined([...blocks.slice(0, at), { lines: point, kind: "own" }, ...blocks.slice(at)]);
		}
		case "context": {
			const line = contextLine(edit.text);
			return line === null ? same() : joined([...blocks, { lines: [line], kind: "context" }]);
		}
		case "trace": {
			let next = blocks;
			if (edit.dialog !== undefined && oneLine(edit.dialog) !== "") next = withTraceLine(next, "dialogs", oneLine(edit.dialog));
			if (edit.result !== undefined && oneLine(edit.result) !== "") next = withTraceLine(next, "results", wrapped(oneLine(edit.result)));
			if (edit.stopped !== undefined && oneLine(edit.stopped) !== "") next = withStopped(next, oneLine(edit.stopped));
			return changed(markdown, joined(next));
		}
	}
}

/** A text as one point: its first line the point's own, the lines after it (a block of code, a list) inside it as typed, blank ones left out. */
function pointLines(text: string): readonly string[] {
	const [first, ...rest] = text.trim().split(/\r?\n/).filter((line) => line.trim() !== "");
	return first === undefined ? [] : [`- ${oneLine(first)}`, ...rest.map((line) => `  ${line.trimEnd()}`)];
}

/** The markdown as it was when the edit left every line as it stood. */
function changed(markdown: string | null, edited: string | null): string | null {
	return joined(blocksOf(markdown)) === edited ? markdown : edited;
}

function wrapped(note: string): string {
	return /^\[\[.*\]\]$/.test(note) ? note : `[[${note}]]`;
}

/** `blocks` with `- <value>` under the trace's `item`, made where it belongs when missing; a value already there is kept once. */
function withTraceLine(blocks: readonly Block[], item: "dialogs" | "results", value: string): Block[] {
	const line = `${SUB_INDENT}- ${value}`;
	const at = blocks.findIndex((b) => b.kind === item);
	if (at >= 0) {
		const block = blocks[at];
		if (block.lines.slice(1).some((l) => l.trim() === `- ${value}`)) return [...blocks];
		return [...blocks.slice(0, at), { ...block, lines: [...block.lines, line] }, ...blocks.slice(at + 1)];
	}
	return withTraceBlock(blocks, { kind: item, lines: [item === "dialogs" ? DIALOGS_LINE : RESULTS_LINE, line] });
}

function withStopped(blocks: readonly Block[], text: string): Block[] {
	const block: Block = { kind: "stopped", lines: [`${STOPPED_PREFIX} ${text}`] };
	const at = blocks.findIndex((b) => b.kind === "stopped");
	if (at >= 0) return [...blocks.slice(0, at), block, ...blocks.slice(at + 1)];
	return withTraceBlock(blocks, block);
}

/** A new trace item: before the first of the trace's items after it in order, else after the trace's last block, else before the first context block, else last. */
function withTraceBlock(blocks: readonly Block[], block: Block): Block[] {
	const later = TRACE_ITEMS.slice(TRACE_ITEMS.indexOf(block.kind as TraceItem) + 1);
	const before = blocks.findIndex((b) => (later as readonly BlockKind[]).includes(b.kind));
	const lastTrace = blocks.map((b) => (TRACE_ITEMS as readonly BlockKind[]).includes(b.kind)).lastIndexOf(true);
	const context = blocks.findIndex((b) => b.kind === "context");
	const at = before >= 0 ? before : lastTrace >= 0 ? lastTrace + 1 : context >= 0 ? context : blocks.length;
	return [...blocks.slice(0, at), block, ...blocks.slice(at)];
}

/** What the work trace of a description holds: any dialog, how many results, where the work stopped. */
export interface DescriptionTrace {
	readonly dialogs?: true;
	readonly results?: number;
	readonly stopped?: string;
}

/** The trace's summary as `editedDescription` reads the blocks; null for a description without a trace. */
export function descriptionTrace(markdown: string | null): DescriptionTrace | null {
	const blocks = blocksOf(markdown);
	const dialogs = blocks.filter((b) => b.kind === "dialogs").some((b) => b.lines.length > 1);
	const results = blocks.filter((b) => b.kind === "results").reduce((n, b) => n + b.lines.length - 1, 0);
	const stopped = blocks.find((b) => b.kind === "stopped")?.lines[0].slice(STOPPED_PREFIX.length).trim();
	if (!blocks.some((b) => (TRACE_ITEMS as readonly BlockKind[]).includes(b.kind))) return null;
	return { ...(dialogs && { dialogs: true as const }), ...(results > 0 && { results }), ...(stopped !== undefined && stopped !== "" && { stopped }) };
}
