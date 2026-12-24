# A task's path: since when it is where it is, and where it lay before

Issue #114. Max was asleep: the brainstorm was walked through without him, every call below is the agent's.

## Why

Jarvis has to notice a task's path («This week, then This month, then Backlog») and bring up what fits the moment
(#117), keep the list in order (#116), from what it knows of Max's life (#115). The program gave only a task's age
(`history.since`), its carried days and its close. An agent took the age for the time in Backlog and told Max
something false. What the program doesn't give, an agent guesses; what it gives and nobody needs costs nothing. So
this adds more than the issue lists.

## Goals

- For every task: since when it is in the place Max sees it in, in whole days too, named so that it can't be read as
  its age.
- Its path: every place it lay in, oldest first, with when it got there, whether Max moved it or its day came, and
  whether the move was to later or to sooner.
- The same in every list read, so one read of Backlog or This month answers «что давно лежит» for the whole list.
- `review`: the tasks sliding away (two or more moves to later), and the tasks Max pulled closer in the window.

Non-goals: Jarvis's behaviour over these facts (#117), its memory of the situation (#115), duplicates and tidying
(#116). No new file, no new stored field: the path is read from the vault's backups, as the rest of the history.

Anti-goal: a number an agent can say as a fact when it is a lower bound. Every moment keeps `{ after, by }`, every
count of days over a first backup says `atLeast`.

## Approaches

1. **Read the path from the saved versions, in the pass that already pairs the tasks** (chosen). The place of a
   task in each version is `placeOfTask`, the screen's own rule, so the path's last place is the task's `place`.
   Nothing new is stored; it reaches as far back as the backups (60 days by default, `--days` up to 400).
2. A log of moves the plugin writes as they happen. Exact to the minute and unbounded, but it starts empty today,
   misses every edit by hand, by Sync or by an agent's old program, and adds a file that Sync can conflict on.
3. Move marks on the task's line. Spoils the file Max reads and edits by hand.

## What the program answers

`history` of a task (`history <ref>`, `--history`) gains:

- `inPlace`: `{ since: { after, by }, days, atLeast? }` — its present place. `since.after` null: already there in
  the first backup read, so `days` is a lower bound and `atLeast` is true.
- `path`: the places, oldest first, the last one the present: `{ place, date?, part?, decideLater?, from, how?,
  moved? }`. `place`, `date`, `part` are the task's own fields' words (`soon` with `part` «This week»). `from` is
  when it got there. `how: "dayCame"`: its day came, nobody moved it. `moved: "later" | "sooner"` against the place
  before; none for Inbox, Done, Decide later and a day that came. At most the last 12, `pathMore` counts the rest.
- `later`, `sooner`: how many of each move in the history read.
- `postponed`, `postponedDays`: as `rolled`, for the days it was put off.
- `changed`: its last change of status, place, day, title or steps.

Farther means: today, This week, This month or unsplit Soon, Backlog; a later day counts by how far off it is (nearer
than a week is sooner than This week, nearer than a month sooner than This month). Being carried over on Today is no
move: the place stays Today (`rolled` counts those days).

`--history` works on every read that lists tasks: `today`, `day`, `week`, `soon`, `inbox`, `backlog`, `all`,
`project`, `search`, `task`.

`review` gains, both from the whole history read (60 days or the window, whichever is longer) for `drifting` and
from the window for `raised`:

- `drifting`: open tasks moved to later twice or more: `later`, `lists` (how many of those were to a farther list),
  the place now and since when, the path.
- `raised`: tasks moved to sooner in the window: from where, to where, on which day.

## Decisions

1. A subtask's path is its task's: it has no place of its own.
2. Decide later is a place of its own in the path (`decideLater: true`), and no move to later: Max put the decision
   off on purpose.
3. Soon against one of its parts is the same place (the Split Soon setting, not a move), as `changed` already holds.
4. A title rewritten by hand while the task moved starts a new path: the limit the history already has.
5. A repeating task's day moving on is its next occurrence: no place of its own in the path, no move, no
   postponement (the review's `postponed` too).
6. Plain Soon turning into one of its parts (Split Soon switched on) names the same stay by its part and keeps its
   start; a move between the parts after that is a move.
7. A day that came is known exactly: `from` is that day whole and `inPlace.days` counts from it, whatever the backups.
   A time that passed with the due day ahead (`how: timePassed`) is no move either.
8. `inPlace.atLeast` also when the two backups bounding the move are more than a day apart (the backups stopped).
9. The day of a moment is the plugin's (before the day's start it is the day before), in `review` too.
10. A version is read as saved, so a place is taken as its day's tidy would show it: a task dated in Inbox or Backlog
    on its day, a past day on the version's day.
11. `since` stays as it was (compatible), and the program's help, the skill and the docs say in words that it is the
   task's age.
