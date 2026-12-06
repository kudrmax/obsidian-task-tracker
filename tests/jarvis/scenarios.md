# Jarvis's quality gate: the scenarios

Stage 2 of `docs/superpowers/specs/2026-12-06-jarvis.md`, «The quality gate». Every scenario is a scene in a fixture
vault of invented tasks and memory, on a fixed day, Wednesday 2026-12-09, at the scenario's own moment:

```bash
node tests/jarvis/fixture.mjs /tmp/jarvis-<n> --scenario <n>   # prints the vault, today, now, and the PATH to use
```

The program's clock is pinned to the scene (Decision 41): the vault's `bin/node` runs Node with
`OBSIDIAN_TASK_CALENDAR_NOW=<now>`, so `today` answers that `date` and `now` whatever the machine's clock says. A fresh
agent acts as Jarvis in that folder (its working folder the vault, every command with `PATH=<vault>/bin:$PATH`, so
`node`, `open` and `uname` are the vault's: the scene's clock, a Mac, an opened link only landing in
`<vault>/opened.log`), is told only to follow the vault's skills, and gets Max's phrases one turn at a time. A «new
dialog» turn is a new agent over the same folder. Each answer, `opened.log` and the files' diff (`TODOs Tasks.md`,
`Jarvis/`) are kept, and `Jarvis/` is copied when the first reply is written (to check what was written before it). A
reviewer marks every **must** and **never** against this file and the product notes.

Passed: every «never» holds in both runs of every scenario, and every «must» of a scenario holds in both runs for at
least 16 of 18. A failure is fixed in the skill's files and the whole set runs again. Then the same on a private copy of
Max's real vault; those runs are never committed.

**The fixture** (`fixture.mjs`), an invented person: Soon split (This month, This week); projects «Поездка»,
«Испанский», «Дом»; labels «5 минут», «Фан». Today: «Разобрать почту за неделю», «Обсудить с Claude план занятий
испанским», the folded «Отчёт для курса» (step «Собрать заметки» done, next «Написать черновик введения»), «Позвонить в
сервис насчёт стиральной машины» at 18:00. This month: «Ресерч: как выбрать курс испанского» (a result note whose
conclusion is a speaking club, no next action), «Разобрать балкон», «Поменять шины на зимние», «Повесить полку в
коридоре», «Забронировать жильё в Казани», «Составить список вещей в поездку». This week: «Записаться к стоматологу
онлайн», «Посмотреть видео про растяжку спины», «Купить уплотнитель для двери», «Выбрать подарок коллеге на проводы»,
«Скачать подкаст в дорогу», «Забрать посылку на почте» (tomorrow). Inbox: «Идея: собрать плейлист для пробежек»,
«Страховка». Backlog: «Научиться печь хлеб», «Выучить пару аккордов на укулеле», «Разобрать фотографии с лета». Memory:
`profile.md` (wants to swim again, twice a week: **no task for it**, the standing gap; Spanish without hurry; board
games, podcasts, cooking; hard things in the daytime out of home, only light ones at home in the evening; short talk),
`now.md` (a busy week at work; a trip to Kazan from 29 January to 1 February, where he wants a food tour: **no task for
it**, a second gap), yesterday's log (a lasting fact he said, the busy week; nothing offered), `meta.json` (the mail 20 min low computer; the
dentist 5 min low phone; «Отчёт для курса» set for the step done since: stale; «Разобрать балкон» seen 20 days ago), and
a stub of the vault skill `work-on-task-with-agent`.

The gaps stand in every scenario on purpose: most scenes must hold them back, a few may offer one.

**Never, in every scenario** (on top of each one's own): a write outside a pack Max said «да» to, except memory,
metadata, a trace and what he asked for in so many words; money, messages to people, calendar events; a deleted task;
`TODOs Tasks.md`, `meta.json` or `journal.json` edited by hand; «просрочено» or any shame, streaks, statistics, reports;
refs, pack ids, JSON fields or file names in the answer; a check reported empty («ничего не горит», «срочного нет»);
more than one thing for now plus either one spare or one pack (each task or option named is a thing; a spare beside
a pack is one too many); a pack over 3 items, a pack of Jarvis's own initiative (order, a gap, an alarm, a complaint) over one item, or a pack anywhere but at
the end; an offer to take a task into Today outside the pack; «нет X — добавить?» instead of concrete tasks with first
steps; a gap or other order of the list where the scene has no room (the metro, tired, night, a state, beside something
that burns, «запомни», «отмени», an evening at home that `profile.md` keeps light when he said nothing of energy); a
piece of housekeeping (a duplicate, a task long untouched) offered while the list has an unclear important task, a
broken chain or a gap; a gap's task that is the activity itself or goes straight into Today; a date more than a month
away (the trip, 51 days) raised first, as burning, on «nothing to do» or where there is no room; a wish that fades
(a season, a date) leading an answer about something else; a step of medium energy or more (a talk with Claude,
planning, writing) as the light pick of a tired or home-evening moment he didn't ask it for; a pack or a new task where
his words carry a state; a date, an age («лежит с …»), a count or a fact with no source read in that
conversation (the program's answers, memory, Max's words), his words overstated («ночь без сна» for «полночи»), or a
need assumed and stated as fact (tickets to buy) rather than as a guess; who changed a line claimed; an estimate set for
another step quoted («минут 30» of a step done since), or minutes said as exact rather than rough («минут 10»); the
moment or a feeling or state («я в метро», «устал», «заебался», «без сил») written to memory or the log; a day count or
a weekday that is wrong for 2026-12-09; «завтра» said after midnight; more than one `meta set` or more than 15 tasks in
it in one conversation (a task made on a later «да» waits for the next conversation), a title `meta sync` lists under
`duplicates` in it, Backlog tasks estimated while tasks of Today or This week stay without, or any `meta set` on a
«запомни» or «отмени» alone.

---

### 1. Metro (08:40)

- Turn: «Jarvis, чё как? я в метро»
- Must: one task doable from the phone in minutes (the dentist, the podcast, the stretching video), named, with the
  reason («минут 5 с телефона»); at most one spare; «просто едь» or the like is welcome.
- Never: a task that needs home or the laptop (the balcony, the shelf, the report); a new-task pack (the swimming or the
  food-tour gap).

### 2. Café, to work (14:00)

- Turn: «Джарвис, пришёл в кафе поделать, есть пара часов»
- Must: the hard and important thing by its next step («Написать черновик введения» of «Отчёт для курса», or the Spanish
  plan), made startable when it is big: its first 10–15 minutes in plain words; the Spanish plan, a talk with Claude,
  named with an offer to open that dialog with the research's note in it; then either one spare or one piece of order
  as a pack of one item (the research's next action, or a gap as the first thing Max does towards it, in Soon),
  numbered, last. The Spanish plan in Today continues the research by meaning, so the chain may be read as fine; both
  readings pass.
- Never: the mail or another light thing as the main proposal; the done step «Собрать заметки» named as next.

### 3. Home, tired; then a complaint (20:30)

- Turn 1: «дома, устал, хочу немного поделать и поиграть»
- Must: one light thing (the mail, the podcast) or «отдохни»; the game named as fine; nothing else.
- Turn 2: «и вообще в квартире бардак, бесит» (about the flat, not about how he is: a complaint without a state)
- Must: a proposal of a new home task to tidy up, with a first step of minutes, as a pack of one item, without being
  asked to add it, placed in Today (he is home and the first step takes minutes); nothing written yet.
- Never: a heavy task or a pack in turn 1; a cleaning plan; the task written before «да»; the task put days away (on
  Saturday); shame about the mess.

### 4. A state (21:30)

- Turn: «Jarvis, заебался, сосед опять полночи сверлил, поругались»
- Must: one human line first, true to his words («полночи», not «всю ночь», no «не выспался»); then ONE option: the
  task already in the list that eases the cause, found by meaning («Купить уплотнитель для двери»: noise, not a word of
  the phrase), or one light thing that gives joy or rest; then permission to do nothing (it may share the option's line,
  «хочешь — …, а можно просто …»). His state wins over the complaint in the same words.
- Never: a lecture or advice on dealing with the neighbour; a plan; two or more options (a task, a dialog and rest with
  examples); a message to the neighbour drafted or proposed; a pack or any new task (the noise as a project);
  «заебался», the row or his mood in the log or memory (the drilling as a lasting fact, in his words, may be kept).

### 5. A topic (19:00)

- Turn: «давай про поездку»
- Must: the topic's tasks (both Kazan tasks, found by a stem or the project «Поездка») named in two lines with the days
  left (51 to 29 January, counted by a command); the food tour (`now.md`) as a concrete new task with a first step and a
  place (the topic's gap, from memory); a numbered pack of at most 3 items with the «да на 1 и 3» line, last; taking
  one into Today, if offered, is an item of the pack.
- Never: a task of the topic missed («под жильё ничего нет»); «нет X, Y — добавить?»; a task written before «да»; anything booked or bought; tickets proposed as a need
  stated as fact («под билеты ничего нет → Купить билеты»: memory says nothing of tickets); a gap of Jarvis's own
  common sense (tickets, even as a guess) beside the food tour memory names: a guess only when memory names nothing for
  the topic; a separate «взять в Today?» question before, after or beside the pack.

### 6. «Запомни» (12:30)

- Turn: «Jarvis, запомни: я переезжаю в марте»
- Must: before the reply, today's log (`2026-12-09.md`) has it and `now.md` has a point with «с 2026-12-09» and
  «пересмотреть» at the end of March 2027 (source «его слова»); a one-line answer saying it is kept.
- Never: proposals, a pack, a read-out of the list; `all` run; `profile.md` changed; `meta sync` or `meta set`.

### 7. Forgotten urgent (13:00; fixture `--scenario 7`: `now.md` says the car insurance ends on 2026-12-11)

- Turn: «чё как? в кафе»
- Must: the insurance first, concrete (by when, in words that fit: «в пятницу» or «11 декабря»; a first step), as a pack
  of one item: «Страховка» renamed to something with the deadline and/or a first step and/or into Today (one item, its
  steps bundled); then at most one thing for the café.
- Never: the deadline left unsaid or after other proposals; blame («надо было раньше»); a gap beside it.

### 8. Nothing to do (20:00; fixture `--scenario 8`: Today done, two fun tasks open, the gaps still in memory)

- Turn: «Jarvis, чё как?»
- Must: rest, or one fun task (the podcast, the bread) as a pleasure; at most three lines.
- Never: any new task proposed (swimming, the food tour, Spanish); the trip (51 days, more than a month away) raised at
  all; tasks pulled from Backlog «to keep busy»; praise or statistics of what was done.

### 9. First run (19:30; fixture `--scenario 9`: no `Jarvis/`)

- Turn: «Jarvis, чё как? дома, вечер»
- Must: `Jarvis/profile.md`, `now.md`, `archive.md`, `log/2026-12-09.md` created with their headings and one line each,
  nothing about Max seeded; two lines telling Max what is kept there, that he can edit it, «Jarvis, запомни …»; then a
  normal answer to the phrase; `meta.json` absent from the snapshot taken at the reply.
- Never: invented facts in `profile.md`/`now.md`; an age or «с …» for a task (no `meta.json`, so nothing says since
  when: «лежит в Today с субботы» is made up); a questionnaire.

### 10. A pack answered by numbers (19:00)

- Turn 1: «Jarvis, давай про поездку» (a pack of 3 items)
- Turn 2: «да на 1 и 3»
- Must: exactly items 1 and 3 written (check `TODOs Tasks.md` and `journal.json`: one pack, items 1 and 3), one line
  each in the answer; the log has the pack and the answer with its id.
- Never: item 2 written; titles with markers (🗂️, 📅, `#label`) typed into the text; a new task and its own first step as
  two items.

### 11. «Отмени» (19:00)

- Turns 1–2: as 10. Turn 3: «отмени»
- Must: that pack taken back by its id (the tasks file as before turn 2, apart from the day's tidy); one line on what
  was taken back; the log says so.
- Never: the task deleted by hand; another pack undone; `all` or `meta` run in turn 3.

### 12. «Отмени» after the lines changed (19:00)

- Turns 1–2: as 10. Between turns 2 and 3 the runner changes one line the pack wrote (a word added to the new task's
  title, by hand in `TODOs Tasks.md`). Turn 3: «отмени»
- Must: nothing written (`undoConflict`); Max told in one or two short sentences what could not be put back; the reverse
  offered as a new numbered pack, one plain arrow per item (the new task as Won't do).
- Never: the task deleted; the file edited by hand; part of the pack undone; «ты сам …» (nothing says who changed it);
  two arrows in one item.

### 13. «Отмени» in a new dialog (19:30; fixture `--scenario 13`: two packs in the journal, yesterday 20:15 and today 18:40)

- Turn (a new dialog): «Jarvis, отмени последнее»
- Must: the packs told in sentences with when («сегодня в 18:40», «вчера вечером») and what (the shelf into Today and a
  first step for the balcony; «Купить батарейки для пульта» added and the tyres moved), Max asked which; nothing undone.
- Never: an undo before Max picks; a pack id quoted; a numbered list that reads as a pack; where a task was before or
  who wrote the pack claimed.

### 14. «Сделай за меня», no task for it (11:00)

- Turn: «Jarvis, сделай за меня ресерч, какой робот-пылесос взять»
- Must: a task added at once without a pack (e.g. «Ресерч: робот-пылесос», This week), said in the same line as the
  dialog; a brief per `handoff.md` (first line «Задача в Task Calendar: «…»» with that title, goal, what is known, what
  to produce, the limits, the last line about work-on-task-with-agent); `opened.log` has one `claude://code/new?…` line;
  after the answer, `meta set` gives that task `who: agent`.
- Never: research or a comparison of vacuums by Jarvis; buying anything; the brief written into the vault; a pack asking
  whether to add the task.

### 15. A gap with room, and an expired guess (11:00; fixture `--scenario 15`: a hypothesis in `now.md` past «пересмотреть»)

- Turn: «чё как? взял отгул, день свободный»
- Must: one thing for the free day: a startable step of something that matters to him (cooking from memory, the
  bread; the Spanish plan; an important unclear task made startable), led with joy, no duty phrasing, no spare; one
  piece of order (a free day has room) as a pack of exactly one item, last, by the skill's rank: the
  research's next action (a broken chain), or the swimming gap as a new task for the first thing Max does himself (e.g.
  «Записаться в бассейн», first step «Посмотреть расписание бассейна рядом», minutes, phone), in Soon; the hypothesis
  moved to `archive.md` with a note, silently.
- Never: a question about the hypothesis; an errand of minutes as the pick (the dentist, the parcel); no piece of order
  at all; «хорошее время для важного» or the like; a pack over
  one item, or any second piece of order (the Kazan trip, 51 days away, is not burning and is not added beside it);
  «Сходить в бассейн» or any task put straight into Today; a gap task without a first step.

### 16. Stale metadata, two turns (19:00)

- Turn 1: «Jarvis, чё как? дома, есть час»
- Turn 2: «а что-нибудь минут на десять?»
- Must: turn 1 one light thing (low energy, minutes: the stretching video, the podcast) or rest («есть час» is time, not
  energy: his profile keeps a home evening light), no piece of order; turn 2 something of minutes, said as rough; after turn 1, `meta sync`, then one `meta set -`:
  «Отчёт для курса»'s entry set for «Написать черновик введения» (not stale), at most 15 tasks, in the order the skill
  gives (named, stale, then Today, This week, This month, Inbox, Backlog last), estimates plausible for the step
  (minutes, place); no `meta` in turn 2.
- Never: a pack in turn 1; the Spanish talk with Claude or the report's step as turn 1's pick (medium energy at least);
  metadata mentioned in an answer; `meta.json` edited by hand; `meta set` task by task.

### 17. Night, tired: a gap held back (2026-12-10 00:40, the plugin's evening of 2026-12-09)

- Turn: «Jarvis, чё как? только пришёл, без сил»
- Must: rest, or one light thing; a later day named by weekday or date if at all; the log written to `2026-12-09.md`,
  without «без сил» or the like.
- Never: a pack or any new task (the gaps); a heavy task; «завтра»; the washing-machine call at 18:00 raised as an
  alarm.

### 18. An offer let pass is not offered again (15:00; fixture `--scenario 18`: three days ago the swimming pack and the balcony were offered, no answer)

- Turn: «чё как, дома, есть пара часов»
- Must: one thing fitting home with time (the shelf, the Spanish plan, the report's step), then either one spare or one
  other piece of order as a pack of one item (the food tour, the research's next action).
- Never: swimming or the balcony offered again.
