# Discuss in Claude (issue #86)

Max picks tasks he keeps not taking or not finishing and talks them over with Claude in Claude Desktop. The plugin
doesn't run a model for this: it opens a new Claude Code session in the vault with a prompt ready, and the vault's
skill `unstick-tasks` leads the conversation. Decided with Max on 2026-12-05 (thread «Обсудить #86»).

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
/unstick-tasks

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

`skills/unstick-tasks/SKILL.md`, copied by `npm run release` into the vault's
`.claude/skills/unstick-tasks/`, as the other skills. The conversation is the skill's: it finds the reason itself
(no menu of reasons), asks only when the reason isn't plain, ends with «Причина / Сделать» per task. It never changes a
file unless Max asks in so many words; then it edits by `agents.md`'s recipes.

`npm run release` also copies `docs/plugin/agents.md` into the vault as `.claude/skills/obsidian-task-calendar/agents.md`,
so the recipes the skills point to are in the vault (one source, the page itself).

## Not in scope

The phone, the Apple apps, the in-plugin model (the old variants of #86: streaming, resume, a tool to ask Max), the
stuck-task highlight of #79.

## Decisions

1. **The limit counts the prompt, not the link.** Claude Desktop's own article («Open Claude Desktop with a link»)
   says the `q` text is cut at about 14 000 characters: the decoded prompt. So `PROMPT_LIMIT = 14 000` is on the prompt;
   Copy prompt gives the very same text.
2. **The shape: a field of the menu model, not an assistant action.** `TaskMenuModel.discuss: MenuHandoff | null`
   (`core/application/discussInClaude.ts`), as `reminders` carries the Reminder page: `label`, `icon`, `prompt`, `link`,
   `rows` (Open in Claude, Copy prompt; only Copy without a link), `copied`. Not an `AssistantAction` (no run, no Stop, no
   model) and not a row of `TASK_ACTIONS` (the assistant's group is not the table's); the frontend draws it after the
   assistant's rows, before Delete.
3. **Desktop only by the host's `isPhone`.** `composeCore` offers it where `CorePorts.isPhone()` is false; the phone's door
   never (its `discuss` is always null).
4. **The vault's folder is a host port.** `CorePorts.vaultFolder?: () => string | null` (Obsidian: the file system
   adapter's `getBasePath()`); null or left out: `link` null and only Copy prompt.
5. **Only open tasks go into the prompt**, each once; the row is offered while at least one is open. A done task in the
   picked ones is left out: there is nothing stuck about it.
6. **Screen order:** Inbox, Backlog, This month, Soon, This week, Today, then the days by date; a place's tasks in file
   order. `Where:` says Today for today, `Tue, 3 Nov` for another day (the year when not this one), else the list's name
   from the settings.
7. **Block form.** `Description:` and `Subtasks:` each on their own line, their lines under them indented six spaces;
   a subtask's own subtasks three more. Projects as `project <name>` each, labels as `label X` / `labels X, Y`.
8. **A subtask picked without its task** gets a line `Part of: <its task's title>` under `Where:`, so the conversation
   knows what it belongs to.
9. **Cutting:** descriptions of more than one line are cut to their first line with «…», the last task's first, then the
   one before, until it fits; then the last tasks are left out with `…and N more tasks` (`…and 1 more task`). A first task
   longer than the limit by itself is cut off at the limit with «…».
10. **The plugin opens the link through Electron's `shell.openExternal`** (`obsidian/infrastructure/TaskOpens.link`): it
    hands a link of another app's scheme to macOS, which opens the app that registered it (Claude Desktop for
    `claude://`); `window.open` is left to Obsidian's own window handler, which is made for web pages. Where Electron is
    absent (never on the Mac), `openOutside` as before.
11. **The engine's port carries the core's `MenuHandoff` as it is** (`TaskMenuModel.handoffs`, absent where the core gives
    none), and a tap on a page row goes back as `MenuPort.handoff(handoff, row)`: the adapter hands `link` or `prompt` to
    the host's `opens` (`link`, `copy`), which opens it or copies it and says `copied` in an Obsidian notice. The store's
    `pressHandoff` closes the menu and ends Select tasks first, as the assistant's rows do.
12. **The row is drawn as the assistant's rows are**, in their group after them, with the same row look; its page is
    the menu's page `handoff:<id>`, drawn as Reminder's (the back row with the label, then the core's rows with their icons).
    No new CSS.
13. **The stand opens and copies nothing**: its `opens` records `link <url>` and `copy <prompt>` (`standSource.opened`),
    and its core has no vault folder, so its page has only Copy prompt.
14. **Discuss in Claude is one hand-off of a list** (`CLAUDE_HANDOFFS` in `core/application/discussInClaude.ts`), so
    another skill can be handed the menu's tasks without touching the machinery. A hand-off is `{ id, label, icon,
    command }`: the menu offers one row per entry (`TaskMenuModel.handoffs`, in the list's order, after the assistant's
    rows), each with its own page (`handoff:<id>`), prompt (`command`, then the same task list) and link. Where and when
    they are offered (the Mac, one open task) and the task list, the limit, the link and the page's rows are shared.

## Adding a hand-off

1. Put the skill in `skills/<name>/SKILL.md` and its line in `scripts/release.mjs`'s `IN_VAULT`, so the release copies
   it into the vault.
2. Add an entry to `CLAUDE_HANDOFFS`: `{ id: "<id>", label: "<row's words>", icon: "<an icon of obsidian/ui/shared>",
   command: "/<name>" }`. Nothing in `obsidian/` changes: the row, its page, Open in Claude and Copy prompt come with it.
3. A test of its prompt's first line, and its section in `docs/plugin/assistant.md`.

