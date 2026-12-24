# Jarvis brings things up by itself: the far lists against his life

Issue #117. Brainstormed with Max on 2026-12-24. What is marked «Max» he said; everything else is the agent's call,
which he handed over («по устройству скилла давай сам») and can overturn.

## Why

Jarvis answers what it is asked and works over Today. It doesn't set Max's life against the rest of the list: a task
that left for This month or Backlog comes back only if Max remembers it himself, and when his situation changes (a
vacation, an illness, a hard period, a better one) the list stays as it was until he complains. 43 of his 89 open
tasks lie in Backlog. He wants Jarvis to bring up, inside a conversation Max started, what fits his life now and what
no longer fits, with the reason.

## Goals

- When Max names a change of situation, Jarvis sets the whole list against it in that turn and brings one pack: what
  to move, what collides with the period's dates, what from the far lists now fits.
- When there is room («не знаю, чем заняться», a free period, Today done), Jarvis brings from This week, This month
  and Backlog what fits the moment, each with a reason from his life.
- Between such occasions Jarvis still looks at the far lists by itself, so nothing depends on Max creating the
  occasion.
- A task that outstayed its list (This week for more than about a week, This month for more than about a month) is
  noticed and comes with a guess and an action, never as a reproach (Max agreed).

## Non-goals

- Jarvis writing first, schedules, a Telegram bot (Max: a separate task; this is about what Jarvis does inside a
  session he opened).
- New sources of what is going on in his life: the diary and the rest are #115. This works from «Что сейчас» in
  `Jarvis/now.md`, the profile, the logs and his words, which already hold the period, the accents and the dates.
- Duplicates and tidying (#116), though a sweep will see them: it says them only where the existing «Order» rules
  already do.

## Anti-goals

Max's rule for the whole feature: **an error he can see is cheap, an error he can't see is never fixed.** If Jarvis
brings too much, he says so and it is tuned. If Jarvis silently never brings a task, he never learns of it.

- **No terminal ends from a refusal** (Max). «Сейчас не до этого», «похуй», silence: he may be in a bad mood. Nothing
  he says to an offer may make a task disappear from future offers for good, or for long, without him knowing.
- **No hard cap of one** (Max). One offer, most likely declined, with ten good ones lost until the next look, is worse
  than a handful. Thirty is too many; the number is judgement, not a rule.
- **Nothing moved without his «да»** (Max). Proposing a move to This month or Backlog is fine; doing it silently is
  how a task gets lost.
- **Not the three shapes he already rejected**: a pick «for now» by formal signs (minutes, energy), a supervisor
  («ты давно не делал»), a ritual (a weekly review he has to sit through).
- Not a full re-read of everything on every turn (Max): most turns are not about this.

## Approaches

1. **Rules in the skill, state in Jarvis's memory, the program as it is** (chosen). The opening read already holds
   every open task; `--history` on a list gives `inPlace` and `path`; `review` gives `stuck`, `drifting`, `raised`.
   What is new is attention and memory: when to look, what counts as a reason, what happens to a find. Cheapest,
   and what fits his life is judgement a program can't make.
2. **A program command that lists candidates** (what outstayed its list, when each list was last looked at). Makes
   the dates and counts exact every time, but the dates are already exact in `inPlace`, and the choosing stays
   judgement. Worth doing later only if the gate shows Jarvis miscounting.
3. **A separate agent that sweeps the list offline and leaves finds for Jarvis.** That is the scheduled-run story,
   out of scope by Max's word.

## The design

### The sweep

A sweep is Jarvis reading a far list against what is going on in Max's life, to find what to bring. The lists are not
equal (Max): This week and This month are both «planned, will be done», This week a subset in meaning, and are swept
alike; Backlog is «not planned», swept less often.

**When, with the read in that turn** (he gave the occasion, so he waits for it):

- he names a change of situation: a period starting or ending, strength gone or back, time appearing (below);
- «не знаю, чем заняться», «что поделать», a free evening or day he gives;
- «наведи порядок» (the existing rule covers Today and This week; the sweep adds what outstayed This month);
- Today is done, or holds only what doesn't go in this period.

On these, all three lists are swept, with `--history`.

**When, by itself.** In the bookkeeping after a reply, not before it, so the first answer is never slower: if the
planned lists were last swept three or more days ago, sweep them; if Backlog was last swept a week or more ago, sweep
it. What is found is written to memory as held finds and brought at the next turn that has room, in this conversation
or the next. The intervals are starting values, to be tuned from his feedback.

**Room.** Finds are not brought into a turn where something burns, at night, in a state or a bad day he hasn't picked
a direction for, or beside a narrow request («запиши», «перенеси»). They wait in memory; they are not dropped. A plain
«чё как», from the phone too, has room, by the existing measure for a bare phrase: the view and one or two things,
each an offer he takes with a word, never a pack (examples.md 11 stays right: no sweep as a numbered pack at eight in
the morning).

**Waiting has a limit.** A find held for a week without a turn that had room is not left to pile up unseen: the next
reply that isn't about something burning, a night or a state ends with one line that Jarvis has N things from the far
lists that fit now, and asks whether to show them.

### What counts as a find

A task with a reason from his life or from its own path, said in one clause he can check:

- it fits the period, an accent, the season, an interest that keeps showing in his words or logs;
- it fits the moment he named (free time, a place, a mood he asked to fill);
- it outstayed its list: `inPlace` over about 7 days in This week, about 30 in This month. Backlog has no such
  promise: lying there long is not a find by itself;
- its `path` slides away (`drifting`), or several tasks are about one thing.

Never a reason: its age (`since`), a label of minutes or energy alone, a date nearer by a day, nothing at all («давно
лежит» from Backlog). For every «давно» the rule of #114 holds: say only what `inPlace` and `path` show.

Each find comes with what Jarvis proposes for it: take it (into Today or this week, by its next step, startable);
reshape it (it lies because it is unclear: the new title and first step written out); move it later, Backlog
included, with the reason; or, with a reason from his words or the task, ask whether it is still wanted.

### How finds reach him

- **By themselves** (no occasion from him): a few, the best fitting first, in the reply's own flow after what he came
  for: one or two on a bare phrase or a phone moment, two to four where the turn has more room. Not one by rule, never
  a roll-call. The rest stay held (below) and Jarvis says in a clause that there is more.
- **On an occasion he gave**: as many as the occasion asks for, grouped by what they serve; changes to the list as
  one pack he says «да» to, through the existing pack mechanism.
- **What was found and not shown is kept** in memory with its reason and day, and comes first at the next occasion.
  «Что ты придержал?» / «что ещё нашёл?» gets the whole kept list.

### A change of situation

When he names it, write it to «Что сейчас» as now, then set the list against it: Today, the dated days inside the
period, This week, This month, Backlog. Two kinds, because the skill already treats them differently and Max's own
words stand behind that («no strength» covers planning; a bad day is asked what he wants first):

- **A change that leaves him able to plan** («я в отпуске до 10-го», «с понедельника завал», «стало легче», «появилось
  время»): in the same turn, one pack, grouped: what won't happen in this period and where it goes (each with its
  reason); what is dated inside the period and collides with it; what from the far lists the period is right for.
- **A change that takes his strength** («заболел», «накрыло», a loss): the existing rules for a state and a bad day
  come first and are not loosened. In that turn only what burns or collides with the period (a dated thing he now
  can't do) is said, plainly, and one line offers the rest («на эти дни в списке ещё шесть дел — разгрузить?»), which
  he takes with a word; the pack comes on his «да», or at his next turn with room. The sweep's result is held in
  memory meanwhile, not lost.

**A period that ends.** Only for a point that is a period or an accent he named with a known end (a vacation until
the 10th), never for a guess or a single event. Before the bookkeeping archives such a point as passed, it writes the
pending re-fit into «Обход»; at the first turn with room Jarvis opens it with one line that it takes the period as
over, which he can correct in a word, then the same pack.

This replaces the present ban. Today the skill says a move to a later list is «the exception», that such a task «is
lost», and that Backlog is «maybe never, never a place to make room». Max didn't know of the ban and doesn't want it:
with sweeps a later list is no longer where tasks vanish. New rule: a move to This month or Backlog is an ordinary
proposal, each task with its reason, always inside a pack, never done silently. What stays: no date without a
reason; folding and reshaping are still tried first for a task that drags because it is unclear.

### Refusals and accents

- **A bare refusal or a let-pass** («не сейчас», «похуй», an answer about something else) says something about the
  moment only. It is logged; the find is not repeated in this conversation or in two sittings in a row; at a later
  sweep it is a candidate like any other, and may come again with the same reason. No accent is written, no topic is
  concluded.
- **A refusal with a reason about a stretch of time** («знакомства сейчас не про меня», «учёба — когда таблетки
  подействуют») is written to «Что сейчас» in his words as a point marked «акцент», with «с» and a «пересмотреть»
  date: the period's end if he tied it to one, otherwise two weeks (not the month other points get). It holds back
  only what plainly falls under his words. Jarvis never widens it to a topic by inference; in doubt the task is
  offered. A reason about this moment or how he feels («устал», «нет сил сегодня») is a state: by the memory's own
  rule it is written nowhere, and counts as a bare refusal. Unclear which of the two it is: it is the moment.
- **What an accent holds back stays visible.** The accent is a line in `now.md` he can read and delete. When he asks
  what to do and an accent is holding things back, Jarvis says so once in a line («учёбу не предлагаю: ты говорил, не
  до неё») so he can lift it in a word. When its date passes it is over and goes to the archive («прошло»): unlike
  an open-ended fact of his, it is never kept on as a guess with a new date. What it held is a candidate again.
- **Often passed is asked about, not buried.** A find he passed three times at different sweeps gets, once, at a
  moment with room, the question whether it is still wanted, smaller, or later, with Jarvis's guess. His answer
  decides; no answer leaves it a candidate.

**Which rule applies is decided by where the offer came from, not by its shape.** A task raised by a sweep follows
the rules above whether it was said in a line or as an item of a pack, and whether or not it serves a result Jarvis
holds. The existing «What he let pass» rule and J1 (an offer comes back only for a real new reason) stay for
everything else: a result's step Jarvis proposed, a question, a pack built from what he told. There they guard
against pushing a heavy matter every evening («я сам решу, когда»); for a task lying in a far list the failure Max
fears is the opposite one. So that the stricter rule has no unseen end either: «что ты придержал?» lists those held
offers too, each with why it is held.

### Memory

`Jarvis/now.md` gets a section «Обход» (exact layout is the builder's): the day each of the two groups was last
swept, and the held finds, one line each: the task, the reason, the day found, how many times passed. Accents are
ordinary points of «Что сейчас». The log records what was brought and how he answered, as it does for every offer.

## What is left to the builder

- Wording. `SKILL.md` is already 65 KB and is read whole per conversation: keep there only when a sweep happens, the
  rule on moves, and the refusal rule in short; put the rest in a new reference file opened when a sweep runs.
  Follow `tasks:writing-tasks-skills` and `superpowers:writing-skills`.
- Remove or rewrite every place that carries the old ban («The day's room», «A date without a reason»'s last line,
  «Order», the weekly-look item, examples).
- The behaviour spec `2026-12-06-jarvis-behaviour.md` is what Jarvis is judged against, and it holds the old ban and
  the old refusal rule (R64, R69, R72, J1 with R9). Update those requirements to this design, add the scenes of «Done
  when» to its catalogue and coverage table, and record the change in its §9, as earlier rounds did.
- `memory.md`: the «Обход» section and the accent with its date; `examples.md`: a change of situation, a free
  evening served from Backlog, a bare «похуй» followed by the same task returning later.
- The fixture's Backlog has three tasks: extend it so that a sweep has something to choose from and something to
  leave, with a history where a task outstayed This week and one slid to Backlog.

## Done when

Checked by rehearsal in the fixture and then on a copy of Max's vault, as the behaviour spec's gate does:

1. «Я в отпуске до …» → without being asked, one pack of moves with reasons and what the period is right for.
2. «Чем заняться» in a free period → several tasks from This month and Backlog, each with a reason from his life;
   none chosen by minutes or energy.
3. «Сейчас похуй» to a find → no accent written; the task is a candidate again at a later sweep.
4. «Учёба сейчас не про меня» → an accent with a two-week review date in `now.md`; at «чем заняться» Jarvis names
   what it holds back; after the date the tasks are offered again. «Устал, не сейчас» → nothing written.
5. A greeting with something burning → no finds in that reply; they are in memory and come at the next turn with
   room. A plain «чё как» → one or two finds as offers, no pack.
6. «Заболел» → what collides with the coming days and one line offering to unload; no pack until his «да».
7. A vacation point past its end → the re-fit is offered at the first turn with room, even if the point was archived
   in a turn that had none.
8. No task changes place without a pack and his «да».
9. `npx vitest run` green.
