import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain script module of the release, no types
import { IN_VAULT, insideSkills } from "../../scripts/in-vault.mjs";

/**
 * What of Jarvis can be checked without a model: the skill's files and their shape (the behaviour spec,
 * `docs/superpowers/specs/2026-12-06-jarvis-behaviour.md`: results first, mechanics in the reference files), every
 * program command, flag, pack step, answer field and error name they mention against the program itself, the release's
 * copy list, and the fixture vault. The conversations are judged by the spec's gate (§5), never here.
 */

const SKILL_DIR = "skills/tasks/skills/jarvis";
const FILES = readdirSync(SKILL_DIR).filter((file) => file.endsWith(".md"));
const TEXT = FILES.map((file) => readFileSync(join(SKILL_DIR, file), "utf8")).join("\n");
const PROGRAM = "agent/obsidian-task-calendar.mjs";

/** A test that starts Node itself: a process each, slow to start on a busy machine. */
const PROCESS_MS = 60_000;

const help = JSON.parse(execFileSync("node", [PROGRAM, "help", "--vault", tmpdir()], { encoding: "utf8" }));
/** Every command `help` lists, by its words before the first argument: `meta sync`, `claude-link`, `fold`, `unfold`. */
const COMMANDS = new Set<string>(
	help.commands.flatMap(({ command }: { command: string }) =>
		command.split(" / ").map((form) => /^[a-z][a-z-]*(?: (?:sync|set|clear))?/.exec(form)?.[0] ?? form),
	),
);

/** The body of SKILL.md, after its frontmatter. */
const SKILL = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
const BODY = SKILL.replace(/^---\n[\s\S]+?\n---\n/, "");

function fixture(scenario?: number): string {
	const dir = join(mkdtempSync(join(tmpdir(), "jarvis-fixture-")), "vault");
	execFileSync("node", ["tests/jarvis/fixture.mjs", dir, ...(scenario ? ["--scenario", String(scenario)] : [])], { encoding: "utf8" });
	return dir;
}

/** The vault's program as the gate's agent runs it: through the fixture's `bin/node`, at the scene's moment. */
function program(vault: string, ...argv: string[]) {
	return JSON.parse(execFileSync(join(vault, "bin/node"), [join(vault, ".claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs"), ...argv], { encoding: "utf8", cwd: vault }));
}

/** Every key path of a JSON answer, `a.b` for nested objects, arrays walked through. */
function paths(value: unknown, prefix = "", into = new Set<string>()): Set<string> {
	if (Array.isArray(value)) for (const item of value) paths(item, prefix, into);
	else if (value !== null && typeof value === "object") {
		for (const [key, inner] of Object.entries(value)) {
			const at = prefix ? `${prefix}.${key}` : key;
			into.add(at);
			into.add(key);
			paths(inner, key, into);
		}
	}
	return into;
}

/** A union's string members, read from a source file: what the skill may name of the program's own words. */
function unionOf(file: string, name: string): Set<string> {
	const source = readFileSync(file, "utf8");
	const body = new RegExp(`export type ${name} =([^;]+);`).exec(source)![1];
	return new Set([...body.matchAll(/"([a-zA-Z-]+)"/g)].map(([, word]) => word));
}

/** The fields one step of a pack takes: `WriteStep`'s keys. */
function stepKeys(): Set<string> {
	const source = readFileSync("core/application/agent/writeWire.ts", "utf8");
	const body = /export interface WriteStep \{([^}]+)\}/.exec(source)![1];
	return new Set([...body.matchAll(/readonly (\w+)\??:/g)].map(([, key]) => key));
}

describe("the skill's files", () => {
	it("are SKILL.md with its frontmatter, and the reference files it names", () => {
		const front = /^---\nname: jarvis\ndescription: (.+)\n---\n/.exec(SKILL);
		expect(front).not.toBeNull();
		for (const trigger of ["/jarvis", "Jarvis, чё как", "Джарвис", "запомни", "отмени", "сделай за меня", "his day, tasks, plans", "obsidian-task-calendar"]) expect(front![1]).toContain(trigger);
		expect(FILES.sort()).toEqual(["SKILL.md", "examples.md", "far-lists.md", "handoff.md", "memory.md", "program.md"]);
		// Every reference file is named in SKILL.md, so a reader who starts there finds it.
		for (const file of FILES.filter((f) => f !== "SKILL.md")) expect(SKILL).toContain(`\`${file}\``);
	});

	it("put his results first and keep the mechanics in the reference files", () => {
		// The behaviour spec, §2.1 and §5.2: a literal reader builds whatever comes first and most precisely; the first
		// section is what a result is and how Jarvis holds it, and the pack's JSON lives in program.md, not here.
		const headings = [...BODY.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading);
		expect(headings[0]).toMatch(/result/i);
		expect(BODY.indexOf("## The reply")).toBeGreaterThan(BODY.indexOf(`## ${headings[0]}`));
		expect(BODY).not.toContain("```json");
		expect(BODY).not.toMatch(/node \$P (apply|undo|meta)/);
		expect(BODY).toContain("«Результаты»");
		// No cap on the skill's length (the behaviour spec, §5.8), and none on memory (R80).
		expect(TEXT).not.toMatch(/≤ ?\d+ (lines|points|строк|пунктов)/);
	});

	it("propose moves to a later list and keep no record about a task brought from one", () => {
		// Issue #117: a later list is where a task waits, not where it is lost, and a refusal counts nothing.
		for (const ban of ["is where tasks commonly vanish", "never a place to make room", "A later list is the same loss"]) expect(TEXT).not.toContain(ban);
		const far = readFileSync(join(SKILL_DIR, "far-lists.md"), "utf8");
		expect(far).toContain("inPlace");
		expect(far).toContain("Nothing about a task is stored");
		expect(far).not.toMatch(/\b(second|third) time\b/);
		expect(BODY).toContain("## The far lists");
	});

	it("count no let-pass: nothing he let pass is tallied, kept in an entry or closed by it", () => {
		// Max, 2026-12-24: «давай спилим это». One «не надо» must never quietly end a proposal.
		expect(BODY).not.toContain("Предлагал без ответа");
		for (const gone of ["real new reason", "second let-pass", "how many times", "running count"]) expect(TEXT).not.toContain(gone);
		expect(TEXT).not.toMatch(/(первый|второй) раз\)/);
		expect(BODY).toContain("What he let pass is neither pushed nor closed");
	});

	it("name only commands the program has", () => {
		const named = new Set<string>();
		for (const [, command, sub] of TEXT.matchAll(/node \$P ([a-z-]+)(?: (sync|set|clear))?/g)) named.add(sub ? `${command} ${sub}` : command);
		// A command written with its arguments in backticks: `history <ref>`, `nest <ref> <parent-ref>`.
		for (const [, command] of TEXT.matchAll(/`([a-z][a-z-]*) <[a-z-]+>/g)) named.add(command);
		for (const [, step] of TEXT.matchAll(/"do": "([a-z-]+)"/g)) named.add(step);
		for (const [, command] of TEXT.matchAll(/`(meta (?:sync|set|clear)|claude-link|apply|undo|journal|trace|nest|lift|history|done|search)\b/g)) named.add(command);
		expect(named.size).toBeGreaterThan(12);
		for (const command of ["nest", "lift", "history", "done", "apply", "undo", "journal", "meta set", "meta sync", "claude-link"]) expect(named).toContain(command);
		expect([...named].filter((command) => !COMMANDS.has(command))).toEqual([]);
	});

	it("go into the vault with the release, inside its skills folder, never into Jarvis/", () => {
		const copied = new Map<string, string>(IN_VAULT);
		for (const file of FILES) expect(copied.get(`${SKILL_DIR}/${file}`)).toBe(`tasks/skills/jarvis/${file}`);
		for (const [, to] of IN_VAULT as [string, string][]) {
			expect(insideSkills(to)).toBe(true);
			expect(to.startsWith("Jarvis/")).toBe(false);
		}
		expect(readFileSync("scripts/release.mjs", "utf8")).toContain('from "./in-vault.mjs"');
	});
});

describe("what the skill tells the program", () => {
	const vault = fixture();
	const all = program(vault, "all", "--brief");
	const ref = (title: string) => all.tasks.find((task: { title: string }) => task.title === title).ref;

	it("is a pack the program takes: the skill's own example, dry-run in the fixture", { timeout: PROCESS_MS }, () => {
		const block = /```json\n(\{ "steps"[\s\S]+?)```/.exec(readFileSync(join(SKILL_DIR, "program.md"), "utf8"));
		expect(block).not.toBeNull();
		const pack = block![1].replace(/<ref of «([^»]+)»>/g, (_, title: string) => ref(title));
		const file = join(mkdtempSync(join(tmpdir(), "jarvis-pack-")), "pack.json");
		writeFileSync(file, pack);
		const answer = program(vault, "apply", file, "--dry-run");
		expect(answer.error).toBeUndefined();
		expect(answer.items.map((item: { item: number }) => item.item)).toEqual([1, 2, 3]);
		// The example brings tasks together under a result: the nest steps are the program's own.
		expect(answer.items[0].steps.map((step: { do: string }) => step.do)).toEqual(["add", "nest", "nest", "fold"]);
		for (const step of JSON.parse(pack).steps) for (const key of Object.keys(step)) expect(stepKeys()).toContain(key);
	});

	it("names only steps' fields, flags, answer fields and error names the program has", { timeout: PROCESS_MS }, () => {
		const keys = stepKeys();
		for (const [line] of TEXT.matchAll(/\{ "item"[^\n]*\}|\{ "do"[^\n]*\}/g)) for (const [, key] of line.matchAll(/"(\w+)":/g)) expect(keys).toContain(key);
		const helpText = JSON.stringify(help);
		const flags = new Set([...TEXT.matchAll(/(?<![\w-])--[a-z][a-z-]+/g)].map(([flag]) => flag));
		expect(flags.size).toBeGreaterThan(3);
		for (const flag of flags) expect(helpText).toContain(flag);
		const metaSet = help.commands.find(({ command }: { command: string }) => command.startsWith("meta set")).answers;
		for (const [, list] of TEXT.matchAll(/echo '(\[[^']+\])' \| node \$P meta set -/g)) for (const key of Object.keys(JSON.parse(list)[0])) expect(metaSet).toContain(key);
		const dentist = ref("Записаться к стоматологу онлайн");
		const kept = (program(vault, "meta", "set", dentist, "--minutes", "10", "--by", "max"), program(vault, "meta", "set", dentist, "--minutes", "30"));
		program(vault, "meta", "set", ref("Страховка"), "--minutes", "unknown");
		const nested = program(vault, "nest", ref("Повесить полку в коридоре"), ref("Разобрать балкон"), "--dry-run");
		const putOff = program(vault, "decide-later", dentist, "--dry-run");
		const fields = new Set([
			...paths(program(vault, "today", "--brief")),
			...paths(program(vault, "all", "--brief", "--history")),
			...paths(program(vault, "history", ref("Отчёт для курса"))),
			...paths(program(vault, "done")),
			...paths(program(vault, "review")),
			...paths(program(vault, "start")),
			...paths(program(vault, "start", "--done")),
			...paths(program(vault, "journal")),
			...paths(kept),
			...paths(nested),
			...paths(putOff),
		]);
		const errors = unionOf("core/application/agent/agentWire.ts", "AgentErrorCode");
		const named = [...TEXT.matchAll(/`([a-z]+(?:[A-Z][a-z]+)+|[a-z]+\.[a-zA-Z]+)`/g)].map(([, word]) => word).filter((word) => !/\.(md|json)$/.test(word));
		expect(named).toContain("undoConflict");
		expect(named.filter((word) => !fields.has(word) && !errors.has(word))).toEqual([]);
	});
});

describe("the gate's fixture vault", () => {
	it("is laid out as the release lays Max's vault, with the trace's skill, and the program runs on it at the scene's moment", { timeout: PROCESS_MS }, () => {
		const vault = fixture(2);
		for (const [, to] of IN_VAULT as [string, string][]) expect(existsSync(join(vault, ".claude/skills", to))).toBe(true);
		expect(readFileSync(join(vault, ".claude/skills/tasks/skills/work-on-task-with-agent/SKILL.md"), "utf8")).toMatch(/^---\nname: work-on-task-with-agent\n/);
		for (const file of ["profile.md", "now.md", "archive.md", "meta.json"]) expect(existsSync(join(vault, "Jarvis", file))).toBe(true);
		// The memory in the skill's format: now.md holds the results' entries, each with its lines (memory.md).
		const now = readFileSync(join(vault, "Jarvis/now.md"), "utf8");
		const memoryFormat = readFileSync(join(SKILL_DIR, "memory.md"), "utf8");
		expect(now).toMatch(/\n## Результаты\n\n### .+\n/);
		for (const line of ["Готово, когда:", "Задачи:", "Где стоит:", "Дальше:", "Двигался:"]) {
			expect(now).toContain(`- ${line}`);
			expect(memoryFormat).toContain(`**${line}**`);
		}
		expect(readFileSync(join(vault, "Jarvis/profile.md"), "utf8")).toContain("## Как веду список");
		// The tasks file has a history of backups: the program answers how long a task has been around.
		const history = program(vault, "all", "--brief", "--history");
		expect(history.historySource.versions).toBeGreaterThan(1);
		expect(history.tasks.find((task: { title: string }) => task.title === "Разобрать почту за неделю").history.rolled).toBeGreaterThan(0);
		expect(program(vault, "done").tasks.map((task: { title: string }) => task.title)).toContain("Купить лампу");
		// The skill's opening read: the memory as the fixture lays it, the list and what was closed, in one answer.
		const start = program(vault, "start", "--done");
		expect(start.memory).toMatchObject({ folder: true, profile: readFileSync(join(vault, "Jarvis/profile.md"), "utf8"), now, log: { name: "2026-12-08.md" } });
		expect(start.done.tasks.map((task: { title: string }) => task.title)).toContain("Купить лампу");
		expect(start).toMatchObject({ date: "2026-12-09", now: "2026-12-09T14:00" });
		expect(existsSync(join(vault, "Jarvis/journal.json"))).toBe(false);
		expect(program(vault, "today", "--brief")).toMatchObject({ date: "2026-12-09", now: "2026-12-09T14:00" });
		const all = program(vault, "all", "--brief");
		const titles = all.tasks.map((task: { title: string }) => task.title);
		expect(titles).toEqual(expect.arrayContaining(["Отчёт для курса", "Записаться к стоматологу онлайн", "Страховка", "Забронировать жильё в Казани"]));
		const report = all.tasks.find((task: { title: string }) => task.title === "Отчёт для курса");
		expect(report).toMatchObject({ nextStep: { title: "Написать черновик введения" }, meta: { stale: true } });
		expect(all.tasks.find((task: { title: string }) => task.title === "Записаться к стоматологу онлайн")).toMatchObject({ labels: ["5 минут"], part: "This week", meta: { place: "phone" } });
		expect(execFileSync(join(vault, "bin/uname"), { encoding: "utf8" }).trim()).toBe("Darwin");
		execFileSync(join(vault, "bin/open"), ["claude://code/new?q=x"]);
		expect(readFileSync(join(vault, "opened.log"), "utf8")).toBe("claude://code/new?q=x\n");
	});

	it("lays each scenario's own state", { timeout: PROCESS_MS }, () => {
		expect(existsSync(join(fixture(9), "Jarvis"))).toBe(false);
		const late = fixture(17);
		expect(program(late, "today", "--brief")).toMatchObject({ date: "2026-12-09", now: "2026-12-10T00:40" });
		const journal = program(fixture(13), "journal");
		expect(journal.packs.map((pack: { at: string }) => pack.at)).toEqual(["2026-12-09T18:40:00", "2026-12-08T20:15:00"]);
		expect(readFileSync(join(fixture(15), "Jarvis/now.md"), "utf8")).toContain("(гипотеза)");
		expect(readFileSync(join(fixture(7), "Jarvis/now.md"), "utf8")).toContain("ОСАГО");
		expect(readFileSync(join(fixture(18), "Jarvis/log/2026-12-06.md"), "utf8")).toContain("Записаться в бассейн");
	});
});
