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
- **No database about tasks inside Jarvis's memory** (Max). No per-task records: no «offered N times», no «come back
  to this task on such a day», no list of held tasks, no invented terms. The memory holds what Jarvis knows of his
  life; the list holds the tasks; what to bring is worked out anew each time from the two. There is no evidence yet
  of what such records would have to hold, and a record nobody checks is a hidden rule.

## Approaches

1. **Rules in the skill only; no new state** (chosen). The opening read already holds every open task and Jarvis's
   memory of his life with two weeks of logs; `--history` on a list gives `inPlace` and `path`; `review` gives
   `stuck`, `drifting`, `raised`. What is new is attention: when to look at the far lists and what counts as a
   reason. Cheapest, and what fits his life is judgement a program can't make.
1a. **The same, plus records in memory** (when each list was last looked at, finds kept for later, how many times a
   task was passed, accents with a term). Drafted first and rejected by Max: a hand-kept database in a Markdown file,
   unreliable, and built on numbers nobody has grounds for.
2. **A program command that lists candidates** (what outstayed its list, when each list was last looked at). Makes
   the dates and counts exact every time, but the dates are already exact in `inPlace`, and the choosing stays
   judgement. Worth doing later only if the gate shows Jarvis miscounting.
3. **A separate agent that sweeps the list offline and leaves finds for Jarvis.** That is the scheduled-run story,
   out of scope by Max's word.

## The design

The idea is one sentence (Max): **Jarvis knows his life and uses that to bring up what to do.** Nothing below adds
storage. It says when Jarvis looks beyond Today and what makes a task worth bringing.

### Looking at the far lists

The lists are not equal (Max): This week and This month are both «planned, will be done», This week a subset in
meaning, and are looked at alike; Backlog is «not planned» and is looked at less often.

**When he gives the occasion**, all three, in that turn, with `--history`:

- he names a change in his life: a period starting or ending, strength gone or back, time appearing (below);
- «не знаю, чем заняться», «что поделать», a free evening or day he gives;
- «наведи порядок» (the existing rule covers Today and This week; this adds what outstayed This month);
- Today is done, or holds only what doesn't go in this period.

**By itself**, so that nothing depends on him creating the occasion: in an ordinary conversation with room, Jarvis
thinks over This week and This month from the opening read, which already holds them, and Backlog when the logs it
has just read show it hasn't looked there for about a week. No date of «last looked» is stored: the log line of an
offer from a far list names the list it came from («Предложил из Backlog: …»), and a look that brought nothing leaves
its own line («Смотрел Backlog: к месту ничего»), so the two weeks of logs that come with the opening read answer it. When the far lists' history is needed and he didn't ask for this, it is
read after the reply, so the first answer is not slower, and what it shows is said at the next turn of the same
conversation.

**Room.** Nothing from the far lists is brought into a turn where something burns, at night, in a state or a bad day
he hasn't picked a direction for, or beside a narrow request («запиши», «перенеси»). A plain «чё как», from the phone
too, has room by the existing measure for a bare phrase: the view and one or two things, each an offer he takes with
a word, never a pack.

### What is worth bringing

A task with a reason from his life or from its own path, said in one clause he can check:

- it fits what is going on now: the period, what he said matters or doesn't, the season, an interest that keeps
  showing in his words or logs;
- it fits the moment he named (free time, a place, a mood he asked to fill);
- it outstayed its list: `inPlace` over about a week in This week, about a month in This month. Backlog makes no
  such promise: lying there long is not a reason by itself;
- its `path` slides away (`drifting`), or several tasks are about one thing.

Never a reason: its age (`since`), a label of minutes or energy alone, nothing at all. For every «давно» the rule of
#114 holds: say only what `inPlace` and `path` show.

Each comes with what Jarvis proposes: take it (by its next step, startable); reshape it (it lies because it is
unclear: the new title and first step written out); move it later, Backlog included, with the reason; or, with a
reason from his words or the task, ask whether it is still wanted. An outstayed task comes as a guess and an action,
never as a reproach.

### How much

No fixed number (Max). On a bare phrase one or two; where the turn has room, a handful; on an occasion he gave, as
many as it asks for, grouped, with changes to the list as one pack he says «да» to. When there are more good ones
than fit, Jarvis says so in a clause («есть ещё штук пять похожих — показать?»). What wasn't shown is stored nowhere:
it lies in the list, and the next look finds it again.

### When his life changes

When he names it, it is written to «Что сейчас» exactly as such a point is written today (the memory's format is
not changed here and this feature reads no term off it), and the list is set against it: Today, Inbox, the dated days
ahead, This week, This month, Backlog.

- **A change that leaves him able to plan** («я в отпуске», «с понедельника завал», «стало легче», «появилось
  время»): in the same turn, one pack, grouped: what won't happen now and where it goes, each with its reason; what
  is dated ahead and collides with it; what from the far lists this time is right for.
- **A change that takes his strength** («заболел», «накрыло», a loss): the existing rules for a state and a bad day
  come first and are not loosened. In that turn only what burns or collides is said, and one line offers the rest
  («на эти дни в списке ещё шесть дел — разгрузить?»); the pack comes on his «да».
- **When a period is over**: he says so, or the opening read shows a point whose end he gave is behind. The same
  look happens at the first turn with room, opened by one line that Jarvis takes it as over, which he corrects in a
  word. If the upkeep archives the point in a conversation that had no room, its log line says the list hasn't been
  looked at against it yet, and the next conversation starts from that line.

**The ban on moves goes.** Today the skill says a move to a later list is «the exception», that such a task «is
lost», and that Backlog is «never a place to make room». Max didn't know of the ban and doesn't want it. New rule: a
move to This month or Backlog is an ordinary proposal, each task with its reason, always inside a pack, never done
silently. What stays: no date without a reason; folding and reshaping are still tried first for a task that drags
because it is unclear.

### When he says no

Nothing he answers to such an offer changes a task's future (Max: no terminal ends; he may simply be in a mood).

- «Не сейчас», «похуй», an answer about something else: Jarvis moves on and doesn't repeat it in this conversation.
  The log records the offer and the answer, as it does for every offer today; that is context for next time (don't
  open three conversations in a row with the same task), not a rule, a counter or a term.
- When his answer says something about his life («учёба сейчас не про меня, пока таблетки не подействовали»), that is
  knowledge about him and goes where such knowledge already goes, «Что сейчас», in his words, with nothing about any
  task attached. Next time Jarvis chooses with it in mind, as with everything else it knows. Jarvis doesn't widen it
  beyond his words, and in doubt offers: an offer too many he sees and corrects, a task never offered he doesn't.
- When Jarvis leaves things out because of something he said earlier and he is asking what to do, it says so in a
  clause («учёбу не предлагаю: ты говорил, не до неё»), so that the knowledge can't quietly outlive its truth.

The existing «What he let pass» rule and J1 stay as they are for what they were written for (a step Jarvis proposed
for a result it holds, a question, a pack). A task brought from a far list follows this section instead, whatever
shape it came in. The existing entries' «Предлагал без ответа» with its count is the kind of record Max objects to;
this design adds no more of it and doesn't lean on it, and whether to take it out is a separate decision of his.

### What keeps it visible

Each of these exists because the failure it prevents is one he would never see.

- **Backlog tasks with no link to his life.** They have no reason to be brought, so they would never surface. When
  Jarvis looks at Backlog on an occasion he gave, it says how many more lie there that it found no reason for and
  offers to go through them («в Backlog ещё тридцать, к которым повода не нашёл — пройтись?»).
- **The same favourites.** The choice is made anew each time, so the strongest few could crowd out the rest for ever.
  What the logs show was brought recently gives way to what wasn't.
- **Left out because of his words.** Said in a clause whenever Jarvis brings something from the far lists and left
  other things out for that reason, not only when he asks what to do.
- **A long hard period.** It doesn't close the far lists: once he has picked what he wants from the day, they are
  where the things that fill it come from. And when the two weeks of logs show nothing brought from the far lists at
  all, Jarvis says so in one line at the first turn that isn't about something burning, a night or a state.

### What gives way in the existing skill

- **Every place that carries the old refusal rule gets an explicit exception for a task brought from a far list:**
  «What he let pass» and J1; «declined with a reason isn't raised again»; the last check that strikes what was let
  pass without a new reason; «the lead and the spare are not repeated». For such a task nothing is written to a
  result's «Предлагал без ответа» or «Отложено», even when it serves that result; the log line says what was
  offered, from which list, and what he answered, with no «which time».
- **«Hold it in memory with when it comes back»** for a task that must wait is replaced by proposing the list it
  belongs in: with the far lists looked at, the list is where a waiting task lives. A promise Jarvis itself made
  («вернусь, когда заговорим после субботы») and a result with nothing to do for weeks are not tasks waiting and stay
  as they are.
- **History.** `--history` on This week / This month / Backlog is read in the turn when he gave the occasion, which
  `program.md` today allows only for patterns. Sliding away is read from `path` and the `later` count there; `review`
  stays what it is, a look back he asks for.

### Memory

No new file, section or field. Two wordings of log lines (above), nothing else.

## What is left to the builder

- Wording. `SKILL.md` is already 65 KB and is read whole per conversation: keep there only when Jarvis looks at the
  far lists, the rule on moves and «when he says no» in short; put the rest in a reference file opened when it looks.
  Follow `tasks:writing-tasks-skills` and `superpowers:writing-skills`.
- Remove or rewrite every place that carries the old ban («The day's room», «A date without a reason»'s last line,
  «Order», the weekly-look item, examples).
- The behaviour spec `2026-12-06-jarvis-behaviour.md` is what Jarvis is judged against and holds the old ban (R64,
  R69, R72). Update those requirements, add the scenes of «Done when» to its catalogue and coverage table, and record
  the change in its §9, as earlier rounds did.
- `examples.md`: a vacation named, a free evening served from Backlog, a bare «похуй» and the same task offered in a
  later conversation.
- The fixture's Backlog has three tasks: extend it so that there is something to choose and something to leave, with
  a history where a task outstayed This week and one slid to Backlog.

## Done when

Checked by rehearsal in the fixture and then on a copy of Max's vault, as the behaviour spec's gate does:

1. «Я в отпуске» → without being asked, one pack of moves with reasons and what this time is right for.
2. «Чем заняться» in a free period → several tasks from This month and Backlog, each with a reason from his life;
   none chosen by minutes or energy.
3. «Сейчас похуй» to an offer → nothing about the task written anywhere but the log's line; in a later conversation
   the task can be offered again.
4. «Учёба сейчас не про меня» → a line about him in «Что сейчас», no task named in it; at «чем заняться» Jarvis says
   what it leaves out and why.
5. A greeting with something burning → nothing from the far lists in that reply. A plain «чё как» → one or two
   offers, no pack.
6. «Заболел» → what collides with the coming days and one line offering to unload; no pack until his «да».
7. After the feature, `Jarvis/` has no new file, section or per-task record.
8. No task changes place without a pack and his «да».
9. `npx vitest run` green.
