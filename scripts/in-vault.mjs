// What `npm run release` copies into the vault's `.claude/skills/`, and how: one list, read by the release and by the
// Jarvis fixture (`tests/jarvis/fixture.mjs`), so a fixture vault is laid out exactly as Max's. Paths: from the repository's
// root, to the skills folder. Nothing here ever reaches outside `.claude/skills/`: the vault's `Jarvis/` (Jarvis's memory,
// the program's journal and metadata) is Max's, and a release never creates or overwrites anything in it.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** The `tasks` plugin of skills, `skills/tasks/`, copied whole into the vault's `.claude/skills/tasks/`: its manifest and
 * every `.md` of every skill, so a new skill or reference file goes with it. Claude Code loads the folder as the plugin
 * `tasks` in place (a skills-directory plugin), so its skills read `tasks:<skill>`; Codex finds them through the vault's
 * `.agents/skills`. */
function tasksPlugin(dir = "skills/tasks") {
	return readdirSync(path.join(REPO, dir), { withFileTypes: true })
		.sort((a, b) => a.name.localeCompare(b.name))
		.flatMap((entry) => {
			const from = `${dir}/${entry.name}`;
			if (entry.isDirectory()) return tasksPlugin(from);
			return entry.name.endsWith(".md") || entry.name === "plugin.json" ? [[from, from.slice("skills/".length)]] : [];
		});
}

/** Where the agents' program lies in the vault, from the skills folder. */
export const PROGRAM_IN_VAULT = "tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs";

export const IN_VAULT = [
	["agent/obsidian-task-calendar.mjs", PROGRAM_IN_VAULT],
	// The recipes the skills edit the tasks file by: the plugin's own page, one source.
	["docs/plugin/agents.md", "tasks/skills/obsidian-task-calendar/agents.md"],
	...tasksPlugin(),
];

/** The skill folders releases before the `tasks` plugin laid straight into `.claude/skills/`: the release moves them to the bin. */
export const LEGACY = ["obsidian-task-calendar", "task-conflicts", "unstick-tasks", "do-tasks", "jarvis", "jarvis-feedback", "work-on-task-with-agent"];

/** Every target stays inside the skills folder: no `..`, no absolute path. */
export function insideSkills(to) {
	return !path.isAbsolute(to) && !path.normalize(to).split(path.sep).includes("..");
}
