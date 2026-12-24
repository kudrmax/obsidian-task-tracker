import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeVault, run } from "./vault";

/**
 * The agents' skills against the program they call: every command and option a skill names is one `help` lists for that
 * command, and every pack it shows is one the program takes. Jarvis's own texts are checked closer in `tests/jarvis`.
 */

const SKILLS = "skills/tasks/skills";
const FILES = readdirSync(SKILLS).flatMap((skill) => readdirSync(join(SKILLS, skill)).filter((file) => file.endsWith(".md")).map((file) => join(SKILLS, skill, file)));
/** The shell's own commands the skills name. */
const SHELL = ["open", "trash"];
/** What a skill quotes in backticks, and the lines of its code blocks. */
const quoted = (text: string): string[] => [...text.replace(/```[^]*?```/g, "").matchAll(/`([^`]+)`/g)].map(([, code]) => code);

/** Each command's own words in `help` (`fold <ref> / unfold <ref>` gives both), with the options its line names. */
async function commands(): Promise<ReadonlyMap<string, string>> {
	const { answer } = await run(makeVault(), ["help"]);
	const all = new Map<string, string>();
	for (const { command } of answer.commands as { command: string }[]) {
		for (const form of command.split(" / ")) {
			const name = /^[a-z][a-z-]*/.exec(form)?.[0];
			if (name) all.set(name, `${all.get(name) ?? ""} ${command}`);
		}
	}
	return all;
}

describe("the skills name the program as it is", () => {
	it("every command with an argument, and every option beside it", async () => {
		const known = await commands();
		const { answer } = await run(makeVault(), ["help"]);
		const shared = (answer.options as { option: string }[]).map(({ option }) => /^--[a-z-]+/.exec(option)![0]);
		const wrong: string[] = [];
		for (const file of FILES) {
			for (const code of quoted(readFileSync(file, "utf8"))) {
				const call = /^(?:node \$P )?([a-z][a-z-]*)(?= (?:<|--|"))/.exec(code);
				if (!call || SHELL.includes(call[1])) continue;
				const own = known.get(call[1]);
				if (own === undefined) wrong.push(`${file}: no command in \`${code}\``);
				else for (const [option] of code.matchAll(/(?<![\w-])--[a-z][a-z-]*/g)) if (!own.includes(option) && !shared.includes(option)) wrong.push(`${file}: no ${option} in \`${code}\``);
			}
		}
		expect(wrong).toEqual([]);
	});

	it("every pack given whole on a command line runs", async () => {
		const packs = FILES.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/echo '(\{"steps":[^']+)' \| node \S+ apply -/g)].map(([, pack]) => pack));
		expect(packs.length).toBeGreaterThan(0);
		for (const pack of packs) expect((await run(makeVault(), ["apply", "-", "--dry-run"], undefined, { stdin: pack })).code).toBe(0);
	});

	it("none keeps a trash folder in the vault", () => {
		for (const file of FILES) expect(readFileSync(file, "utf8")).not.toContain(".trash");
	});
});
