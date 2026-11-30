---
name: task-conflicts
description: Resolves the conflict copies Obsidian Sync leaves beside Max's tasks file («TODOs Tasks (Conflicted copy iphone  202611301401).md»), with the read-only program obsidian-task-calendar's `conflicts` command. Use when Max says «разбери конфликты», «конфликты в задачах», «conflicted copy», or asks what the conflict copies are. Applies the obvious changes itself, asks Max about the rest one task at a time, and moves resolved copies to Obsidian's trash.
---

# Conflict copies of the tasks file

When the tasks file changed both on a device and on Obsidian Sync's server, Sync keeps the device's whole file beside it as
`<tasks file> (Conflicted copy <device> <YYYYMMDDHHmm>).md`. The copy is usually hours old: the phone had not synced
and wrote its old state. The program finds the version of the file the copy started from (its base, in the vault's
git history) and gives only the copy's own changes, sorted for you.

The program is the one of the skill `obsidian-task-calendar`, beside this folder. Run it from the vault's root:

```bash
node .claude/skills/obsidian-task-calendar/obsidian-task-calendar.mjs conflicts
```

## The answer

`tasksFile` is the tasks file's path from the vault's root; the copies lie in its folder. `copies`, oldest first, each:

- `file`, `device` (`iphone`, `work's macbook`), `at` (from the copy's name).
- `base`: the time of the version the copy started from; `null` when the vault has no history before the copy.
- `stale: true`: the copy changed nothing since its base.
- `apply`: the copy's changes to tasks the tasks file left alone since the base. Yours to make.
- `ask`: the copy's changes to tasks the tasks file changed too, and otherwise; or, with `base: null`, every difference
  from the tasks file. Max decides.

A change: `title`; `change`, one kind or a list of them: `added`, `removed`, `done`, `reopened`, `moved` (another
place or day), `edited` (title, labels, priority, repeat, project), `subtasks` (subtasks or description); `base`,
`copy`, `now` (the tasks file now): the task as `task <ref>` answers it, or `null` where it is not; `lines`: the task's
lines in the copy, its subtasks and description included, when the copy has it. Only `now` has a `ref`.

## How to resolve

1. Run `conflicts`. No copies: tell Max there are none and stop.
2. Every copy with `stale: true`: move it to Obsidian's trash (`.trash/` at the vault's root, keep its name; never
   delete it). No question.
3. `apply`: make each change in the tasks file by the recipes of `docs/plugin/agents.md` («Как править»), using
   `now`'s `ref` and `task <ref>`'s `stored` to find the task's line:
   - `done`: `[ ]` to `[x]` (`wontDo`: `[-]`); `reopened`: back to `[ ]`.
   - `moved`: the date, time or place `copy` has, by the recipe for that move.
   - `added`: put `lines` as they are where `copy`'s `place` says, by the recipe for a new task there.
   - `removed`: take the task's line and everything under it out of the file.
   - `edited`, `subtasks`: replace the task's lines with `lines`.
4. `ask`: ask Max about **one task at a time**, in Russian, in the screen's words. Say what each side did, then offer
   numbered choices, for example:
   > Задача «Позвонить бабушке». На iPhone: сделана. На маке: перенесена на 1 декабря. Что оставить?
   > 1. Как на iPhone
   > 2. Как на маке
   > 3. Свой ответ

   Name the device by `device` («на iPhone», «на рабочем маке»), the places and days as the `obsidian-task-calendar`
   skill says («на четверг», «во входящих», «сделана»). Never show file lines, emoji, file sections or JSON fields. With
   `base: null`, say that it is unknown which side changed it. Make what Max chose; «как на маке» changes nothing.
5. Before each write, run `conflicts` again: the file may have changed meanwhile (Max works on it). Work from the fresh
   answer. A change you made drops out of it; a question Max answered «как на маке» stays in it: don't ask it again.
6. When nothing is left of a copy (`apply` and `ask` both done, or both empty): move it to the trash.
7. At the end, tell Max briefly what was applied by itself, what he decided, and how many copies went to the trash.

Never move to the trash a copy with an open question. Never change the tasks file for a `stale` copy. Never edit a
copy.
