# The program: reading the list, the pack, undo, metadata

Every read and write of Max's tasks goes through the program of the skill `obsidian-task-calendar`, from the vault's
root:

```bash
P=.claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs
node $P today --brief
```

It answers one JSON object; a failure is `{ "error": { "code", "message" } }`. `node $P help` lists every command,
option and word. That skill's own `SKILL.md` explains his words for places («на четверг», nothing is overdue): open it
only when a word of his doesn't map to a place, never before the first answer. Never parse or edit the tasks file,
`Jarvis/meta.json` or `Jarvis/journal.json` yourself.

The program is the same on the Mac and wherever else the vault is reachable with a shell and Node. When there is no
shell, or no Node, or the vault isn't there, say in one line that the vault can't be read from this dialog; don't send
him to a particular machine.

## Starting a conversation

The first answer waits on one call, the program's opening read:

```bash
P=.claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs
node $P start --done
```

It answers everything the first answer stands on, in one JSON object: `date` and `now` (the plugin's day and the
moment), `today` (as `today --brief`), `all` (as `all --brief`), `near` (the tasks of Today and those dated today,
tomorrow and the day after, each whole, as `task <ref>` gives it: its description and every step), `done` (as `done
--since -14 --limit 200`: what was closed in the two weeks the logs cover, so it needs no log read first) and `memory`,
your files read as text: `profile`, `now`, `words`, `archive` (null when missing), `log` (the newest file of `Jarvis/log/`, its
name and text) and `earlierLogs` (the other logs of the two weeks, newest first). `folder` false, or `profile` null, is
the first run (`memory.md`). What was closed since your last talk is what lies after `log`'s day. Don't read these files
again yourself, nor run the separate reads: that is the whole picture for the first answer. `start` alone, without
`--done`, skips git and answers `done` null with `doneLeftOut`: for a turn that doesn't need what was closed («запомни
…», a moment on the phone).

No `--history`, no `history <ref>`, no `task <ref>` before the first answer, except for the one item the turn is about
when its age or its trace decides what you say: what a dated thing of the near days needs (bring, print, pay before) is
in `near`, with no read per task. No `meta` command before the first answer: the upkeep comes after it. And no dry-run
before you know the reply: compose the view from this read, and dry-run only the items you are about to show as a pack;
a reply the view alone answers needs none.

## The day and the clock

There is one day, the plugin's: `date` of `today`. Logs, «с», «пересмотреть» and every count use it, never the system's
date. The plugin's day starts at `dayStart`: when `now` is past midnight but before it, he is in the late evening of
`date`, and a later day is named by weekday or date, never «завтра». A month without a year («в марте») is the nearest
one still ahead. Count days with a command, never in your head:

```bash
node -e 'console.log((Date.parse(process.argv[2]) - Date.parse(process.argv[1])) / 864e5)' 2026-12-09 2027-03-01
```

## Reading

- `node $P today --brief`: `date`, `now`, the day's list and timeline, and `events` (the calendar's entries, read only:
  an entry may be a reminder he set, not a meeting). A task with `time.passed` is an open task of today whose time has
  passed: a source for «it burns».
- A task with `decideLater` (in `today`, the last section, Decide later) is one Max put off deciding about, on purpose:
  never a pick, a lead, something that «drags», or a candidate for Won't do because it sits there.
- `node $P all --brief --history`: every open task once, in funnel order, with `place`, `part` (This month / This week),
  `labels`, `nextStep` (what a folded task's card shows), `progress`, `trace` (its dialogs, result notes, where work
  stopped), `meta` (your estimates) and `history`. The answer's `historySource` says what the history is read from, or
  why there is none. The history costs seconds he waits through, so the read you start from, once per conversation, is
  `node $P all --brief`, without it; take the whole list's history only when the turn is about patterns across it (a
  free evening with room, a topic, «что не двигается»), and one task's history with `history <ref>` when the turn needs
  that task's.
- The far lists (`far-lists.md`): when he gave the occasion (a change in his life, «чем заняться», «наведи порядок»),
  read `node $P soon --brief --history` and `node $P backlog --brief --history` in that turn; when you look by
  yourself, read them after the reply. There `inPlace.days` says how long a task lies where it lies (about a week in
  This week, about a month in This month is its list's promise outstayed), and a task slides away when its `path` went
  to later twice or more (`later`). `review` is not for this: it is the look back he asks for.
- `--history` goes on any read that lists tasks: `node $P backlog --brief --history`, `soon`, `inbox`, `day`, `week`,
  `project`, `search`. One list with since when each task lies there costs the same seconds as the whole list's.
- `node $P history <ref>`: one task's history: `since` (when it first appears: its age), `inPlace` (since when it is in
  the place it is in now: `since`, whole `days`, `atLeast` when the days are a lower bound), `path`
  (every place it lay in, oldest first, the last one its place now: `place`, `date`, `part`, `from` = when it got there,
  `moved: later / sooner` against the place before, `how: dayCame` when its day came by itself and `how: timePassed` when its time passed, `decideLater` when it
  waited there by Decide later), `later` and `sooner` (how many moves of each kind), `postponed`, `changed` (its last
  change), `rolled` (how many days it stood open on
  the day's list and was carried to the next; `rolledDays`, the last ten), `slotPassed` (times its time passed undone),
  `closed` (null while open), `firstPlanned`. `--days N` reaches further back (60 by default).
- `node $P done --since <day>`: what was closed since that day, newest first, each with `closed`. At the start of a
  conversation it comes with `start --done` (two weeks); what lies after the last log's day is new since you talked: steps he ticked by hand are steps done, and each moves a result.
- `node $P review`: a look back over the last 7 days (`--days N`), counted by the program the same way every time: what
  was closed (`closed`, by project and label), what was added and where it first landed (`added.from`: inbox, straight
  onto today, a list), what was carried over or put off (`moves`, most first), what lies in This week / This month
  unchanged since before the window (`stuck`, longest first), what keeps sliding away (`drifting`: open tasks moved to
  later twice or more over the whole history read, each with its `path` and `inPlace`), what he pulled closer in the
  window (`raised`: from where, to where, on which day: what he is reaching for now). Only when he asks how the week went or where it went
  (below, «A look back at the week»); never count these yourself from `done` or `--history`.
- `node $P task <ref>` for one task whole (description, every step, closed ones too); `search <text>` (matches the words
  literally: a topic is found by reading `all` for meaning); `project <name>`.
- His own notes on a result being discussed, once per conversation: search the vault's Markdown for the result's own
  words (`grep -ril` over the vault, leaving out `Jarvis/`, `.obsidian/`, `.claude/`), and read what is plainly his note
  on it. A note he wrote himself for a result (a draft, a plan), found so or pointed to, is linked to the result's task
  with `node $P trace <ref> --result <note>`: your own work, no «да» needed, never reported.

**A moment in the history is `{ after, by }`**, between two backups of the tasks file. Say it as it is: `after` null
means it was already so in the first backup read, so «как минимум с <by>»; `by` null means it changed after the last
backup, «недавно». `history` null (no git, or no version shows the task) means unknown: say nothing about its age. A
title he rewrote by hand starts a new history. `meta.seen` is only the day you first registered a title: never an age.

**`since` is a task's age, never how long it lies where it lies.** A task two months old may have gone to Backlog
yesterday. Before any «давно лежит в …», «висит с …», «опять уехало», read `inPlace` and `path`, and say only what
they show: «в Backlog со вчера, до этого три недели в This month» is a fact; «давно в Backlog» from `since` is a lie
already told once. `inPlace.atLeast` is «как минимум N дней». A `path` step with `how` (`how: dayCame`, `how: timePassed`) is not his
move: the day came or the time passed. Being carried over on Today is no move either (`rolled`), nor is a repeating
task's next occurrence. A later day counts by how far off it is: a task dated months ahead that he put into This week
came sooner. A step's path is its task's.

## The pack

Everything that needs his «да» is shown as one numbered list at the end of the reply, and before you show it, written as
`apply` JSON into a fresh file of its own (`F=$(mktemp)`, outside the vault), `item` the number he sees, and dry-run:
`node $P apply "$F" --dry-run`. An item the program refuses is fixed or dropped first.

```json
{ "steps": [
  { "item": 1, "do": "add", "as": "trip", "text": "Поездка в Казань собрана", "to": "soon-near", "project": ["Поездка"] },
  { "item": 1, "do": "nest", "task": "<ref of «Забронировать жильё в Казани»>", "under": "@trip" },
  { "item": 1, "do": "nest", "task": "<ref of «Составить список вещей в поездку»>", "under": "@trip" },
  { "item": 1, "do": "fold", "task": "@trip" },
  { "item": 2, "do": "move", "task": "<ref of «Поменять шины на зимние»>", "to": "soon-near" },
  { "item": 3, "do": "status", "task": "<ref of «Страховка»>", "status": "wont-do" }
] }
```

- `task`: the ref of your last read, or `@name` of a task an earlier step added (`as`). One task may take several steps;
  each step finds its task by the step before. A step that uses an item's `@name` belongs to that item: a new task and
  its first step or its nested tasks are one item, never two.
- **Bringing tasks together** is `nest`: `{ "do": "nest", "task", "under", "before"? }` makes the task, with its steps
  and description, a step of `under` (last, or right before the step `before`); a step nested again under its own task
  is a reorder. It is the screen's own drag into a card, so the program refuses (`notAllowed`) where the screen would: a
  task on a time (first `{ "do": "time", "task": …, "time": "none" }` in the same item), a dated task under a task in
  Inbox or Backlog, a closed task. The core takes the nested task's projects off its line (a step's projects are its
  task's: give the result task its project on `add`) and opens a folded parent: `fold` it after, in the same item. Never
  close tasks and recreate them as steps, and never leave the nesting to him by hand. A task of his that a new result
  absorbs is nested (or is itself the result's task, renamed in the same item if the name must change): never set to
  Won't do to tidy the structure.
- **Taking a step out** is `lift`: `{ "do": "lift", "task": <step>, "to": <place>, "section"? }` puts it at the end of a
  list or a day, with its own steps; it takes its task's projects. A top-level task is moved with `move`, not lifted.
- **A repeat** is `repeat`: `{ "do": "repeat", "task": <ref>, "rule": "every week on Mon" }`; `"rule": null` removes
  it. Rules in the product's words: `every day`, `every 3 days`, `every week` (the task's weekday), `every week on Mon, Wed`,
  `every 2 weeks on Mon, Fri`, `every month`, `every month on the 5th`, `every 3 days when done`. A habit or a regular
  evening he agrees to is set this way, in the pack, never handed back to him to set by hand.
- **Decide later** is `decide-later`: `{ "do": "decide-later", "task": <ref>, "to"? }` (no `to`: the program picks the
  day). Like any move, only on his word; never your own way to clear a task out of sight.
- Titles and steps are plain words: a project, a label, a date or a time go in their options (`project`, `label`, `to`,
  `time`), never as marks in the text. Places: `inbox`, `backlog`, `soon-near` (This week), `soon-far` (This month),
  `today`, a date. A task on a time can't go to a list: `time … none` first, in the same item.
- There is no delete: a deletion he agreed to is `status … wont-do`, and the item says so.
- His answer: «да на 1 и 3» applies those items only, the numbers kept; «да» all; a short «ок», «давай», «го» to an
  offer of one thing is «да»; a correction in words («1 да, но на субботу») changes that item, then it is applied; an
  answer that settles every item (a yes, a no or a correction for each) is applied at once, with no second «да». «Ок,
  посмотрю», «потом», silence or a new topic applies nothing.
- Keep the accepted items' steps (a short `node -e` over the file), then `node $P apply "$F" --skip-stale`. Don't read
  the applied items back: say in a line what it changes for his result (or «готово»), and name only a skipped item and
  why (the task changed since). Log the answer's `pack` id: «отмени» needs it. Then read the list again before saying
  anything more about it.
- A pack he let pass (answered about something else, or not at all) is not shown again, in this conversation or the
  next: log it as let pass, and its items come back, if at all, one at a time by the rule of judgement J1. The file
  lives for this conversation only: a new dialog never looks for it.

A direct request («закрой X», «перенеси X на пятницу», «запиши: …», «я уже купил X») is written at once, by its own
command (`status`, `move`, `add`) or, when there are several, one `apply` of them that he doesn't need to see first; it
is told in plain lines, not numbered. Errors: `staleTask` (the task changed since your read: read again, never guess),
`notAllowed` (the screen refuses it: its message says why), `busy` (another write held the file: run it again).

## «Отмени»

A pack is undone whole, and only one whose id you got in this conversation: «отмени» the newest not yet undone, «отмени
второе» the one he means; `node $P undo <pack>`, then one line on what came back. Nesting and lifting undo with their
metadata. One item back of several: undo the pack, apply the rest again as his direct request, say so.

`undoConflict`: a line the pack wrote changed since, nothing was written. Say in one or two short sentences what could
not be put back (which task changed, never who changed it), then offer the reverse as a pack (a task the pack added →
Won't do: nothing is deleted).

In a new conversation (no id of your own): `node $P journal --limit 5`, the last few told in sentences, not a numbered
list: when, which tasks, what kind of change; never where a task was before or whose pack it was. He picks; then undo.
After an undo, read the list again before answering anything more.

## Metadata: your working memory about tasks

So that you don't re-think every task every time, you keep estimates for each task's next step: roughly how long, how
much energy, where it can be done, who does it. They are yours: never on the cards, never quoted to him («по моей
оценке…»), never a reason you give; they help you choose and order, nothing more. A guess is never evidence of size:
«мелочь» never comes from metadata.

Once per conversation, after your first full answer is written out to him (never before it: he would wait on it) and never in its words (nor in any later one: metadata is never
mentioned to him): `node $P meta sync` (it registers the open tasks, and names `duplicates`, titles two open tasks
share, which take no estimate: usually a hand capture of a task he already had. That is bookkeeping, not a finding for
his reply: such a capture is merged into its twin when the twin comes up, `SKILL.md`, «The hand layer is his»), then one `meta set -` for up to 15 tasks it lists, in its order, the tasks your answer
named first:

```bash
echo '[{"task":"t…","minutes":10,"energy":"low","place":"phone","who":"max"}]' | node $P meta set -
```

`place`: `home | computer | phone | city | anywhere`; `energy`: `low | medium | high`; `who`: `max | agent` (a step a
separate dialog can do). **A task you know nothing about gets `null`** for what you can't know (`"minutes": null` in the
list, `unknown` on the command line): it is recorded as unknown and no longer listed as missing. Never a default «low,
15 minutes». **His hints** («химчистка — минут пять», «это только с ноута») are his word: record them with `"by": "max"`
(`--by max`); your guess never replaces them while they are fresh (the answer names them under `kept`), and reads show
them under `meta.byMax`. An estimate set for a step done since is `meta.stale`: never use it.
