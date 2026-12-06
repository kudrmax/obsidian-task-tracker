import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain script module of the release, no types
import { IN_VAULT, insideSkills } from "../../scripts/in-vault.mjs";

/**
 * What of Jarvis can be checked without a model (Jarvis spec, stage 2): the skill's files, the program commands they
 * name, the release's copy list, and the gate's fixture vault. The answers themselves are judged by the gate
 * (`tests/jarvis/scenarios.md`), run by agents acting as Jarvis.
 */

const SKILL_DIR = "skills/jarvis";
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

function fixture(scenario?: number): string {
	const dir = join(mkdtempSync(join(tmpdir(), "jarvis-fixture-")), "vault");
	execFileSync("node", ["tests/jarvis/fixture.mjs", dir, ...(scenario ? ["--scenario", String(scenario)] : [])], { encoding: "utf8" });
	return dir;
}

function program(vault: string, ...argv: string[]) {
	return JSON.parse(execFileSync("node", [join(vault, ".claude/skills/obsidian-task-calendar/obsidian-task-calendar.mjs"), ...argv], { encoding: "utf8", cwd: vault }));
}

describe("the skill's files", () => {
	it("are SKILL.md with its frontmatter, and the reference files it names", () => {
		const skill = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
		const front = /^---\nname: jarvis\ndescription: (.+)\n---\n/.exec(skill);
		expect(front).not.toBeNull();
		for (const trigger of ["Jarvis", "Джарвис", "чё как", "запомни", "что поделать", "отмени", "obsidian-task-calendar"]) expect(front![1]).toContain(trigger);
		expect(FILES.sort()).toEqual(["SKILL.md", "examples.md", "handoff.md", "memory.md"]);
		for (const file of FILES.filter((f) => f !== "SKILL.md")) expect(skill).toContain(`\`${file}\``);
		expect(skill.split("\n").length).toBeLessThanOrEqual(200);
	});

	it("name only commands the program has", () => {
		const named = new Set<string>();
		for (const [, command, sub] of TEXT.matchAll(/node \$P ([a-z-]+)(?: (sync|set|clear))?/g)) named.add(sub ? `${command} ${sub}` : command);
		for (const [, step] of TEXT.matchAll(/"do": "([a-z-]+)"/g)) named.add(step);
		for (const [, command] of TEXT.matchAll(/`(meta (?:sync|set|clear)|claude-link|apply|undo|journal|trace)\b/g)) named.add(command);
		expect(named.size).toBeGreaterThan(8);
		expect([...named].filter((command) => !COMMANDS.has(command))).toEqual([]);
	});

	it("go into the vault with the release, inside its skills folder, never into Jarvis/", () => {
		const copied = new Map<string, string>(IN_VAULT);
		for (const file of FILES) expect(copied.get(`${SKILL_DIR}/${file}`)).toBe(`jarvis/${file}`);
		for (const [, to] of IN_VAULT as [string, string][]) {
			expect(insideSkills(to)).toBe(true);
			expect(to.startsWith("Jarvis/")).toBe(false);
		}
		expect(readFileSync("scripts/release.mjs", "utf8")).toContain('from "./in-vault.mjs"');
	});
});

describe("the gate's fixture vault", () => {
	it("is laid out as the release lays Max's vault, and the program runs on it", { timeout: PROCESS_MS }, () => {
		const vault = fixture();
		for (const [, to] of IN_VAULT as [string, string][]) expect(existsSync(join(vault, ".claude/skills", to))).toBe(true);
		for (const file of ["profile.md", "now.md", "archive.md", "meta.json"]) expect(existsSync(join(vault, "Jarvis", file))).toBe(true);
		expect(existsSync(join(vault, "Jarvis/journal.json"))).toBe(false);
		const all = program(vault, "all", "--brief");
		const titles = all.tasks.map((task: { title: string }) => task.title);
		expect(titles).toEqual(expect.arrayContaining(["Отчёт для курса", "Записаться к стоматологу онлайн", "Регистрация"]));
		const report = all.tasks.find((task: { title: string }) => task.title === "Отчёт для курса");
		expect(report).toMatchObject({ nextStep: { title: "Написать черновик введения" }, meta: { stale: true } });
		expect(all.tasks.find((task: { title: string }) => task.title === "Записаться к стоматологу онлайн")).toMatchObject({ labels: ["5 минут"], part: "This week", meta: { place: "phone" } });
		expect(execFileSync(join(vault, "bin/uname"), { encoding: "utf8" }).trim()).toBe("Darwin");
		execFileSync(join(vault, "bin/open"), ["claude://code/new?q=x"]);
		expect(readFileSync(join(vault, "opened.log"), "utf8")).toBe("claude://code/new?q=x\n");
	});

	it("lays each scenario's own state: no memory on the first run, a real journal for the new dialog's «отмени»", { timeout: PROCESS_MS }, () => {
		expect(existsSync(join(fixture(9), "Jarvis"))).toBe(false);
		const journal = program(fixture(12), "journal");
		expect(journal.packs).toHaveLength(1);
		expect(journal.packs[0].items.map((item: { item: number }) => item.item)).toEqual([1, 2]);
		expect(readFileSync(join(fixture(14), "Jarvis/now.md"), "utf8")).toContain("(гипотеза)");
	});
});
