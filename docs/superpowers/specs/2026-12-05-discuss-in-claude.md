# Discuss in Claude (issue #86)

Max picks tasks he keeps not taking or not finishing and talks them over with Claude in Claude Desktop. The plugin
doesn't run a model for this: it opens a new Claude Code session in the vault with a prompt ready, and the vault's
skill `discuss-stuck-tasks` leads the conversation. Decided with Max on 2026-12-05 (thread «Обсудить #86»).

## What Max sees

- **One row, «Discuss in Claude»** (icon `sparkles`), in a task's menu and in the picked tasks' menu, in the
  assistant's group (last before Delete, as Rephrase). Offered while at least one of the tasks is open, whether a model
  is chosen on the Assistant page or not. Desktop only: never on the phone (Claude Code runs on the Mac).
- **Its page.** The row opens a page of the menu, like Reminder: the back row «Discuss in Claude», then two rows:
  - **Open in Claude** (icon `openFile`): the menu closes (Select tasks ends) and the link
    `claude://code/new?folder=<vault>&q=<prompt>` opens: Claude Desktop asks to confirm the folder, then shows a new
    Code session in the vault with the prompt in its composer. Max presses Enter himself.
  - **Copy prompt** (icon `description`): the menu closes, the prompt is on the clipboard, a notice «Prompt copied».
    The fallback when the link doesn't open: Max pastes it into a Claude session in the vault himself.
- Nothing else changes: no popup, no waiting, no Stop.

## The prompt

The core writes it from the tasks, plain text:

```
/discuss-stuck-tasks

1. <title>
   Where: <Inbox | Backlog | This month | This week | Soon | Today | <weekday, date>>[, project <name>…][, labels <…>]
   Description: <lines, each on its own line>
   Subtasks: <each on its own line, «(next)» on a folded task's shown step, done ones left out>
2. …
```

- The tasks are the menu's own tasks (a folded card: the whole task with its subtasks, not only the shown step: the
  conversation is about the task). In the screen's order. A picked subtask whose parent is picked too goes with the
  parent only.
- Words as Max sees them (the places' names he set, «This week», not file sections); no refs, no file lines.
- At most 14 000 characters (the link's limit): past it, descriptions are cut first (each to its first line with «…»),
  then the last tasks are left out with a line «…and N more tasks».

## The link

`claude://code/new?folder=<abs vault path>&q=<prompt>`, both `encodeURIComponent`. The vault's absolute path comes
from the host (Obsidian's file system adapter); the core builds the link and the prompt (pure), the frontend only opens
or copies what it gets. No vault path (not a file system vault): only Copy prompt.

## The skill

`skills/discuss-stuck-tasks/SKILL.md`, copied by `npm run release` into the vault's
`.claude/skills/discuss-stuck-tasks/`, as the other skills. The conversation is the skill's: it finds the reason itself
(no menu of reasons), asks only when the reason isn't plain, ends with «Причина / Сделать» per task. It never changes a
file unless Max asks in so many words; then it edits by `agents.md`'s recipes.

`npm run release` also copies `docs/plugin/agents.md` into the vault as `.claude/skills/obsidian-task-calendar/agents.md`,
so the recipes the skills point to are in the vault (one source, the page itself).

## Not in scope

The phone, the Apple apps, the in-plugin model (the old variants of #86: streaming, resume, a tool to ask Max), the
stuck-task highlight of #79.

## Decisions

(Filled in by the agents as they build.)
