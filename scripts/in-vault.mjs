// What `npm run release` copies into the vault's `.claude/skills/`, and how: one list, read by the release and by the
// Jarvis fixture (`tests/jarvis/fixture.mjs`), so a fixture vault is laid out exactly as Max's. Paths: from the repository's
// root, to the skills folder. Nothing here ever reaches outside `.claude/skills/`: the vault's `Jarvis/` (Jarvis's memory,
// the program's journal and metadata) is Max's, and a release never creates or overwrites anything in it.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** A skill folder copied whole: every `.md` in it, so a new reference file of the skill goes with it. */
function skillFolder(name) {
	return readdirSync(path.join(REPO, "skills", name))
		.filter((file) => file.endsWith(".md"))
		.sort()
		.map((file) => [`skills/${name}/${file}`, `${name}/${file}`]);
}

export const IN_VAULT = [
	["agent/obsidian-task-calendar.mjs", "obsidian-task-calendar/obsidian-task-calendar.mjs"],
	["skills/obsidian-task-calendar/SKILL.md", "obsidian-task-calendar/SKILL.md"],
	["skills/task-conflicts/SKILL.md", "task-conflicts/SKILL.md"],
	["skills/unstick-tasks/SKILL.md", "unstick-tasks/SKILL.md"],
	// The recipes the skills edit the tasks file by: the plugin's own page, one source.
	["docs/plugin/agents.md", "obsidian-task-calendar/agents.md"],
	// Max's personal assistant over his list and his life's context: the skill and its reference files.
	...skillFolder("jarvis"),
	// «/error»: Max's remarks on an agent's work, written down with their context for whoever improves the skills.
	["skills/error/SKILL.md", "error/SKILL.md"],
];

/** Every target stays inside the skills folder: no `..`, no absolute path. */
export function insideSkills(to) {
	return !path.isAbsolute(to) && !path.normalize(to).split(path.sep).includes("..");
}
