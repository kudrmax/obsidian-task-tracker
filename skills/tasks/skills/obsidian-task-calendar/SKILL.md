---
name: obsidian-task-calendar
description: Reads and changes Max's tasks in his Obsidian plugin Task Calendar, in the plugin's own product words, with the program next to this file (JSON answers; writes go through the plugin's own core, with undo). Use for ANY question about Max's tasks or change to them, plans, days, week, Inbox, Soon, Backlog, projects or what he is doing — «проанализируй мой день», «что у меня сегодня / завтра / на следующей неделе», «разбери бэклог по проекту X», «что в инбоксе», «какие задачи в процессе», «что повторяется», «найди задачу про …», «добавь задачу», «перенеси на пятницу», «отмени». Never parse or edit `TODOs Tasks.md` yourself, and don't use the Obsidian CLI for tasks.
---

# Max's tasks: `obsidian-task-calendar.mjs`

A program over the plugin's own core, kept here in the vault's `.claude/skills/tasks/skills/obsidian-task-calendar/`: the same
lists, days and places Max sees on his screen, and the same writes the plugin's menus make. It finds the vault it sits
in by itself; reads never change a file. The plugin's release puts the current version here; never edit or copy it.

Run it with Node from the vault's root folder; it prints one JSON object (`--pretty` for indented):

```bash
node .claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs today
```

From another folder, give the program's full path. Start with `help` once if unsure: it lists the commands, the words,
Max's labels.

## Commands

| Request | Command |
|---|---|
| the opening read of a Jarvis conversation | `start` (`near`: Today's list and the open tasks of today, tomorrow and the day after, each whole as `task <ref>` gives it, description and steps included, so no `task` call is needed before the first reply; `--done`: with what was closed in two weeks; reads git) |
| «мой день», «что сегодня» | `today` |
| a day | `day tomorrow` (or `YYYY-MM-DD`, `+3`, `-1`) |
| «эта / следующая неделя» | `week this` / `week next`; `week <date> --days N` |
| Soon, Inbox, Backlog | `soon` / `inbox` / `backlog` |
| everything open, to filter yourself | `all` |
| projects | `projects` |
| a project | `project <name>` (`--no-subprojects`, `--done` for its history) |
| search | `search <text>` |
| one task whole | `task <ref>` (`--history`: its history too) |
| how old a task is, since when it lies where it lies, where it lay before, how often it was carried over, when it was closed | `history <ref>` (`--days N`); `--history` on any read that lists tasks (`backlog --brief --history`: the whole Backlog with since when each task is there) |
| what was done, and when | `done` (`--since <day>`, `--limit N`) |
| how the week went: closed, added, carried over, stuck, sliding away (`drifting`), pulled closer (`raised`) | `review` (`--days N`, 7 by default) |
| Sync's conflict copies of the tasks file | `conflicts`: see the skill `task-conflicts` |

`--brief` on the list commands, `project` and `search` drops descriptions and subtasks (`nextStep`, `progress`, `trace`,
`meta` stay): read everything brief, then `task <ref>` for depth.

`--project <name>` (or `--no-project`) filters `today`, `day`, `week`, `soon`, `inbox`, `backlog`, `all` exactly like
choosing the project in the plugin's panel. An unknown name answers `unknownProject` with `candidates`: ask Max or take
the obvious one.

## Speak Max's words

Every task has `place`: where Max sees it, never where the file stores it.

- `inbox` — Inbox: not decided when. `backlog` — someday.
- `soon` — the Soon column: not today, no date. Max may split Soon in two columns: then `soon` answers `parts` instead of
  `sections` (This month, then This week, by the names Max gave them), and every task lying in Soon has `part`, a dated
  one too. This week is the nearer one. Name the part as Max does («в This week»), never `soonNear`.
- `today` — today's list or timeline.
- `day` + `date` — a later day. Max sees it **only in that day's column, never in Soon**. Say «на четверг», «на 21
  ноября», never «в Soon», even though the file keeps it under `## Soon`.
- `done` — Done.

- A date is the day Max plans to do it, not a deadline. Nothing is ever overdue: undone tasks move to today by
  themselves. Don't say «просрочено».
- The day starts at `dayStart` (usually 05:00): at 2 a.m. «today» is still yesterday's date. `time.startsAt` is the
  real moment of a slot.
- A day is `list` + `timeline` (tasks on a time); no task is in both. `events` are meetings, read only. A task due one
  day and on another day's timeline shows on both days.
- A past day shows no tasks (`past: true`), whatever was done on it: don't conclude Max did nothing. What he closed, and
  on which day, is `done --since <day>`.
- `calendars.alert` not `none`: some calendar is old or broken; an empty day then means «unknown», not «free».
- A folded task (`collapsed`) shows Max only `nextStep` on its card; its `subtasks` are the whole plan, the step marked
  `next: true`. Name it to him by that step, the parent's title after it or not at all: the parent's title alone is a
  card he doesn't see.
- «С какого числа», «давно лежит», «сколько дней»: only from `history` read in this conversation, `inPlace` for the
  place it lies in now (below). Without that read, say no date and no age: a task's `date`, `history.since` (its age),
  `meta.seen`, a note's date or what an earlier talk said is not when it got there.
- Max often dictates, and the recogniser garbles endings and words («заводил задачу» for «заводи задачу»): read odd
  grammar as a mishearing, act on the evident meaning, and ask in one line when two readings would write different
  things. Never drop a request because it came out looking like a statement.
- Do what he asked and nothing beside it: «разбей на шаги» adds steps and moves nothing.
- `status`: `open`, `inProgress` (a dot on the card), `done`, `wontDo`.
- A description line starting «Контекст:» is what Max himself wrote about the task: trust it over a guess from the title.
- Order inside a list is Max's own; don't re-sort and don't present a sort as his.
- Never quote `ref`s, file sections or JSON field names to Max.

## Changing the tasks

**Write only by the program, never edit the tasks file.** Each write command is the plugin's own call: the line lands
where and how the plugin would put it. `help` has every option.

| Request | Command |
|---|---|
| add a task | `add <text>` (Inbox's end); `--to backlog / soon / today / tomorrow / YYYY-MM-DD / +3`, `--section`, `--project`, `--label`, `--note`, `--time 18:00-19:00`, `--under <ref>` for a subtask |
| subtasks, a first step | `subtasks <ref> <text> <text>…`; `first-step <ref> <text>` (folds the task to it) |
| fold / unfold | `fold <ref>` / `unfold <ref>` |
| put a task under another as its step, reorder steps | `nest <ref> <parent-ref>` (`--before <step-ref>`); a timed task: `time <ref> none` first |
| take a step out of its task | `lift <step-ref> <place>` (`--section`) |
| rename | `rename <ref> <text>` (give `text` when the task has one: it keeps the links) |
| move | `move <ref> inbox / backlog / soon / <day>` (`--section`); a task on a time goes to a list only after `time <ref> none` |
| a time, no date | `time <ref> 09:30-10:30` (`--day`), `time <ref> none`; `undate <ref>` |
| status | `status <ref> open / in-progress / done / wont-do` (a folded task's step: its `nextStep.ref`) |
| repeat | `repeat <ref> <rule>` / `repeat <ref> none`; rule: `every day`, `every 3 days`, `every week` (the task's weekday), `every week on Mon, Wed`, `every 2 weeks on Mon, Fri`, `every month` (the task's day), `every month on the 5th`, `every 2 months on the 5th`, `every 3 days when done`; pack: `{ "do": "repeat", "task": "t…", "rule": "every week on Mon" }`, `"rule": null` takes it off |
| put off to decide later («отложи решение», «Decide later») | `decide-later <ref>` (the core picks the day: about 3 days away, then 7, then 14), `decide-later <ref> <day>` (tomorrow or later); pack: `{ "do": "decide-later", "task": "t…" }`, `"to": "2027-01-03"` for a day |
| section, label, project | `section <ref> <name>`, `label <ref> <name> [--off]`, `assign <ref> <project> [--off / --new]` |
| description | `note <ref> <text>`, `context <ref> <text>`, `describe <ref> <markdown> --desc <descHash>`, `trace <ref> --dialog / --result / --stopped` |
| several at once | `apply <file>` or `apply -` (JSON `{ "steps": [ { "item", "do", "task", … } ] }` on stdin; `as`/`@name` for a task a step adds) |
| take a write back | `undo <pack>`; `journal` lists the program's recent writes |
| what Jarvis knows of tasks | `meta sync`, `meta set <ref> --minutes 20 --energy low --place home --who max`, `meta clear <ref>`; `unknown` for any field Jarvis can't know; `--by max` for Max's own hint, which a guess never overwrites |

- Texts are only text: a title, a step or a subtask holding a field's mark (the project mark, a `#label/…` tag, the
  date, time, repeat, fold or decide-later mark) or starting with a checkbox is refused (`badArgument`, naming the option: `--project`,
  `--label`, `--to`, `--time`, `repeat`, `fold`, `status`); a description (`--note`, `describe`, `note`, `context`) takes no
  checkbox line: make steps by `subtasks`. Links, wikilinks, URLs and ordinary #tags are fine.
- Read first, then write with the refs of that read. `staleTask` means the task changed since: read again, never guess.
- `--dry-run` on any write answers the same and writes nothing: run a pack Max hasn't seen this way first.
- `describe` and `trace --stopped` replace text: pass `--desc` with the `descHash` of your last read.
- A write answers `changed`, `before`, `after` per task: tell Max from that, in one line, what changed (`parent` in
  `changed`: the task went under another one, or came out of it).
- A pack is written whole or not at all; an error names its `item` and `step`. `--skip-stale` skips the items whose task
  changed and writes the rest.
- Every write answers `pack`. «Отмени» → `undo` with the pack id this conversation was given; someone else's only after
  Max picked it from `journal`. A pack undoes while its lines and their neighbours are unchanged since, so packs that
  touched adjacent lines (two adds in a row at one list's end) undo newest first. `undoConflict`: those lines changed
  since, nothing was written; offer the reverse change.
- Writes of the program run one at a time per vault: `busy` means another run held it too long; nothing was written,
  run it again. `broken` in an answer names a program file that isn't valid JSON: a real write sets it aside.
- `nest` and `lift` are the screen's own drag into and out of a card: refused (`notAllowed`) where the screen refuses.
  Nesting takes the task's projects off (a step's projects are its task's) and opens a folded parent: `fold` after it.
- History is read from the vault's git (its hourly backups), never guessed: a moment is `{ after, by }` between two
  backups, except a close: a closed task's line keeps its day (`closedOn`), and `closed` is then that day whole; `after: null` means «at least since `by`»; no git means `history: null` (unknown). `meta.seen` is not an age.
- **`history.since` is the task's age, never how long it has been in its place.** «Давно ли это в Backlog» is
  `history.inPlace` (`since`, whole `days`; `atLeast: true`: the days are a lower bound, so say «как минимум»). «Откуда пришло» is `history.path`: every place it lay in, oldest first, the last one its place now, each
  with `from` (when it got there), `moved: later / sooner` against the place before, `how: dayCame` when its day came
  and `how: timePassed` when its time passed: nobody moved it then. Farther is: today, This week, This month, Backlog; a
  later day counts by how far off it is (nearer than a week is sooner than This week). Being carried over on Today is no
  move (`rolled` counts those days), nor is a repeating task's next occurrence. A step's path is its task's. `later` and `sooner` count the moves. A task old by `since` may have reached
  Backlog yesterday: read `inPlace` before saying «лежит давно».
- Nothing is ever deleted: there is no delete command; «не буду» is `status … wont-do`.
- Never quote refs, pack ids, hashes or JSON field names to Max.
- `repeat` is the task menu's Repeat page: the core anchors the rule at the task's day and dates an undated task to its
  first day; only a whole task repeats: named by a step, the task it belongs to is written and answered
  (`effects.wholeTask`); a closed task doesn't repeat (`notAllowed`); other words are `badArgument` listing the forms.
- `decideLater` on a task: Max put the decision about it off. It waits for its `date` and stands there in the day's last
  section, `Decide later` (`decideLater: true`); moving it, or giving it a time or a section, ends that. `decide-later`
  takes the whole task, a step's too; a repeating or closed one is refused. The day the core picks has chance in it: tell
  Max the `date` of the real write, never of a dry run.
- What the program can't do (a reminder, deleting a task, renaming or moving a section, the projects' tree) is
  in `agents.md` next to this file, «Правка руками». A new section it can: `section <ref> <name> --new`.
