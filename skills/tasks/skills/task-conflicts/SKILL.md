---
name: task-conflicts
description: Resolves the conflict copies Obsidian Sync leaves beside Max's tasks file («TODOs Tasks (Conflicted copy iphone  202611301401).md»), with the read-only program obsidian-task-calendar's `conflicts` command. Use when Max says «разбери конфликты», «конфликты в задачах», «conflicted copy», or asks what the conflict copies are. Applies the obvious changes itself, asks Max about the rest in one numbered table, and moves resolved copies to the macOS Trash.
---

# Conflict copies of the tasks file

When the tasks file changed both on a device and on Obsidian Sync's server, Sync keeps the device's whole file beside it as
`<tasks file> (Conflicted copy <device> <YYYYMMDDHHmm>).md`. The copy is usually hours old: the phone had not synced
and wrote its old state. The program finds the version of the file the copy started from (its base, in the vault's
git history) and gives only the copy's own changes, sorted for you.

The program is the one of the skill `obsidian-task-calendar`, beside this folder. Run it from the vault's root:

```bash
node .claude/skills/tasks/skills/obsidian-task-calendar/obsidian-task-calendar.mjs conflicts
```

## The answer

`tasksFile` is the tasks file's path from the vault's root; the copies lie in its folder. `copies`, oldest first, each:

- `file`, `device` (`iphone`, `work's macbook`), `at` (from the copy's name).
- `base`: the time of the version the copy started from; `null` when the vault has no history before the copy.
- `stale: true`: the copy changed nothing since its base.
- `apply`: the copy's changes to tasks the tasks file left alone since the base. Yours to make.
- `ask`: the copy's changes to tasks the tasks file changed too, and otherwise, at about the same time; or, with
  `base: null`, every difference from the tasks file. Max decides. A change the tasks file made later than the copy is
  never here: the later decision wins, and the copy's change is left out. `nowChangedAt`: when the tasks file's side
  was first saved (`null`: only the file has it yet).

A change: `title`; `change`, one kind or a list of them: `added`, `removed`, `done`, `reopened`, `moved` (another
place or day), `edited` (title, labels, repeat, project), `subtasks` (subtasks or description); `base`,
`copy`, `now` (the tasks file now): the task as `task <ref>` answers it, or `null` where it is not; `lines`: the task's
lines in the copy, its subtasks and description included, when the copy has it. Only `now` has a `ref`. `base` and
`copy` are read at their own time (the base's, the copy's `at`): their `date` and `time` are the day and time the task
had then («13 ноября в 18:00»), not today.

## How to resolve

1. Run `conflicts`. No copies: tell Max there are none and stop.
2. Every copy with `stale: true`: to the macOS Trash (`trash "<file>"`), no question. Never `rm`, never a trash folder in
   the vault. Where there is no `trash` command (not a Mac), leave the copy where it is and tell Max at the end.
3. `apply`: make each change. What the program can write, it writes, by `now`'s `ref`:
   - `done`: `status <ref> done` (`copy` has `wontDo`: `wont-do`); `reopened`: `status <ref> open`.
   - `moved`: the place, day or time `copy` has: `move <ref> <place>` (`--section` when `copy` has one), `time <ref> <time>
     --day <day>`, `time <ref> none`, `undate <ref>`. A day already past is today, without its time.

   The rest puts the copy's own lines into the file as they are, which the program can't: only for these edit the tasks
   file by hand, by `agents.md` («Правка руками») in the skill `obsidian-task-calendar`'s folder, finding the line by
   `task <ref>`'s `stored`:
   - `added`: put `lines` where `copy`'s `place` says, by the recipe for a new task there.
   - `removed`: take the task's line and everything under it out of the file.
   - `edited`, `subtasks`: replace the task's lines with `lines`.
4. `ask`: ask Max **all the questions at once, in one table**, in Russian, so he answers by numbers in one line
   («1а 2а 3б»). Rules:
   - **One row = one task.** Never merge tasks into one row, even when they look alike: each may get its own answer.
     Several copies changing the same task are one row with more options.
   - **Options are concrete values, never sides.** Not «как на iPhone / как на маке»: Max uses both and does not know
     which device did what. Give what the task will be: the day and time («1 декабря, без времени», «сегодня в 18:00»),
     done or open, repeating or not, the subtasks by name, the description, kept or removed.
   - **Option а is always the tasks file as it is now** (`now`), so «а» everywhere means «ничего не менять». Then the
     copy's version (`copy`), and one more column for each further copy of the same task.
   - **Each row says when the copy's edit was made**, in the task's cell, by the copy's `at`: «Позвонить бабушке (правка
     от 13 ноября)». Several copies in one row: the date in each of their cells instead.
   - **Days and times are the real ones** the task had: «13 ноября в 18:00», never «сегодня» for a day that has passed.
   - Only what differs between the options goes into the cells; no explanations, no file lines, emoji, file sections,
     JSON fields or device names.
   - One short line before the table: how to answer. Nothing after it.

   For example:

   > Ответь строкой вида «1а 2б». Вариант **а** — оставить как сейчас.
   >
   > | № | Задача | а | б | в |
   > |---|---|---|---|---|
   > | 1 | Позвонить бабушке (правка от 13 ноября) | 1 декабря, без времени | 13 ноября в 18:00 | — |
   > | 2 | Выключить свет | сделана, больше не повторяется | правка от 17 ноября: каждый день, с 17 ноября в 00:40 | правка от 18 ноября: каждый день, с 18 ноября в 23:15 |

   Make what Max chose; «а» changes nothing.
5. Before each write, run `conflicts` again: the file may have changed meanwhile (Max works on it). Work from the fresh
   answer. A change you made drops out of it; a question Max answered «а» stays in it: don't ask it again.
6. When nothing is left of a copy (`apply` and `ask` both done, or both empty): move it to the macOS Trash (as in 2).
7. At the end, tell Max briefly what was applied by itself, what he decided, and how many copies went to the trash.

Never move to the trash a copy with an open question. Never change the tasks file for a `stale` copy. Never edit a
copy.
