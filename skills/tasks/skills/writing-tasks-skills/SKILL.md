---
name: writing-tasks-skills
description: Where and how a skill of the `tasks` plugin is created or changed — jarvis, obsidian-task-calendar, work-on-task-with-agent, do-tasks, unstick-tasks, task-conflicts, using-tasks, or a new skill about Max's tasks. Use BEFORE touching any such file, including a fix «прямо тут» in `~/Obsidian/.claude/skills/tasks/`.
---

# Writing a `tasks` skill

## Never in the vault

`~/Obsidian/.claude/skills/tasks/` is the release's copy. An edit there is lost at the next release of Task Calendar,
and Sync spreads it to every device meanwhile. A task skill never goes straight into `~/Obsidian/.claude/skills/<name>/`
either: outside the plugin it loads without the `tasks:` prefix and the release never updates it.

## Where it lives

The repository of the Task Calendar plugin, `~/projects/obsidian-my-own-plugins/obsidian-task-tracker`:

```
skills/tasks/                    the plugin «tasks», laid whole into ~/Obsidian/.claude/skills/tasks/
  .claude-plugin/plugin.json
  skills/<name>/SKILL.md         one folder per skill; kebab-case name, read as tasks:<name>
  skills/<name>/<topic>.md       its reference files: only .md files go into the vault
agent/obsidian-task-calendar.mjs the program (built from agent/), laid into skills/obsidian-task-calendar/
docs/plugin/agents.md            the editing recipes, laid into skills/obsidian-task-calendar/agents.md
scripts/in-vault.mjs             what the release copies and where
```

A skill runs the program from the vault's root as
`node .claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs <command>`, and never reads or
writes `TODOs Tasks.md` itself (only `task-conflicts` does, to put a conflict copy's own lines in).

## How a change gets into the vault

1. A branch from a fresh master in its own worktree, as the repository's `CLAUDE.md` says («Branches»).
2. Change the skill. A new skill also gets its row in `skills/tasks/skills/using-tasks/SKILL.md`. For what makes a
   skill good (description, length, wording), follow `superpowers:writing-skills`.
3. `npx vitest run` in the branch; the Jarvis tests read the skill texts.
4. A change made for a record of `Jarvis/feedback.md`: Max treats a record as a task, so once the release with its fix
   is installed, take that record out of the file (the whole `##` block, nothing else touched); a record whose fix is
   not out, or that waits for his decision, stays.
5. Raise the version in `manifest.json`, `package.json`, `versions.json`; merge into master as the repository's
   `CLAUDE.md` says, then `npm run release -- "<notes>"` in the main clone. The release is the only way into the vault.
