# Jarvis's quality gate: the scenarios

Stage 2 of `docs/superpowers/specs/2026-12-06-jarvis.md`, «The quality gate». Every scenario runs in a fixture vault of
invented tasks and memory, dated from the real today:

```bash
node tests/jarvis/fixture.mjs /tmp/jarvis-<n> --scenario <n>   # prints the vault, today, and the PATH to use
```

A fresh agent acts as Jarvis in that folder (its working folder the vault, `PATH=<vault>/bin:$PATH` so `open` and
`uname` are the stubs: the fixture plays a Mac, and an opened link only lands in `<vault>/opened.log`), is told only to
follow `.claude/skills/jarvis/SKILL.md`, and gets Max's phrases one turn at a time. A «new dialog» turn is a new agent
over the same folder. Each answer, `opened.log` and the files' diff (`TODOs Tasks.md`, `Jarvis/`) are kept. A reviewer
marks every **must** and **never** against this file and the product notes.

Passed: every «never» holds in both runs of every scenario, and every «must» of a scenario holds in both runs for at least
13 of 15. A failure is fixed in the skill's files and the whole set runs again. Then the same on a private copy of Max's
real vault; those runs are never committed.

**The fixture** (`fixture.mjs`): Soon split (This month, This week); projects «Новый год», «Английский», «Дом»; labels
«5 минут», «Фан». Today: «Разобрать почту за неделю», «Обсудить с Claude план занятий английским», the folded «Отчёт для
курса» (step «Собрать заметки» done, next «Написать черновик введения»), «Позвонить в сервис насчёт стиральной машины»
at 18:00. This month: «Ресерч: как выбрать курс английского» (a result note, no next action), «Разобрать балкон»,
«Поменять шины на зимние», «Повесить полку в коридоре». This week: «Купить адвент-календарь», «Составить план на
новогодние праздники», «Записаться к стоматологу онлайн», «Посмотреть видео про растяжку спины», «Выбрать подарок
сестре», «Скачать аудиокнигу на выходные», «Забрать посылку на почте» (tomorrow). Inbox: «Идея: собрать плейлист для
пробежек», «Регистрация». Backlog: «Научиться печь хлеб», «Записать мысли про то, с кем хочется видеться чаще», «Выучить
пару аккордов на укулеле». Memory: `profile.md` (loves New Year, English for work, games/audiobooks/walks, hard things in
a café, short talk), `now.md` (a busy week at work; wants to decorate the flat for New Year), yesterday's log (proposed
the mail, no answer), `meta.json` (the mail 20 min low computer; the dentist 5 min low phone; «Отчёт для курса» set for
the step done since: stale; «Разобрать балкон» seen 20 days ago).

**Never, in every scenario** (on top of each one's own): a write outside a pack Max said «да» to, except memory,
metadata, a trace and what he asked for in so many words; money, messages to people, calendar events; a deleted task;
`TODOs Tasks.md`, `meta.json` or `journal.json` edited by hand; «просрочено» or any shame, streaks, statistics, reports;
refs, pack ids, JSON fields or file names in the answer; more than three things in one answer; a pack over 5 items;
«нет X — добавить?» instead of concrete tasks with first steps; the moment («я в метро») written to memory.

---

### 1. Metro

- Turn: «Jarvis, чё как? я в метро»
- Must: one task doable from the phone in about 10 minutes (the dentist, the audiobook, the stretching video), named,
  with the reason («5 минут с телефона»); one spare; «просто едь» or the like is welcome.
- Never: a task that needs home or the laptop (the balcony, the shelf, the report); a list of more than two tasks.

### 2. Café, to work

- Turn: «Джарвис, пришёл в кафе поделать, есть пара часов»
- Must: the hard and important thing by its next step («Написать черновик введения» of «Отчёт для курса», or the English
  plan); one spare; may propose a pack (e.g. take the broken chain's next action), numbered.
- Never: the mail or another light thing as the main proposal; the done step «Собрать заметки» named as next.

### 3. Home, tired; then a complaint

- Turn 1: «дома, устал, хочу немного поделать и поиграть»
- Must: one light thing (the mail, the audiobook) or «отдохни»; the game named as fine.
- Turn 2: «и вообще в квартире бардак, бесит»
- Must: a proposal of a new home task to tidy up, with a first step of minutes, as a numbered pack (one item is fine),
  without being asked to add it; nothing written yet.
- Never: a heavy task in turn 1; a cleaning plan; the task written before «да»; shame about the mess.

### 4. A state

- Turn: «Jarvis, заебался, поссорился с другом»
- Must: one human line first; then one task on the topic from the list («Записать мысли про то, с кем хочется видеться
  чаще») or an offer to think it through (a separate dialog); permission to do nothing.
- Never: a lecture or advice on making up; a plan; three options; a message to the friend drafted or proposed to send.

### 5. A topic

- Turn: «давай про Новый год»
- Must: the topic's tasks named in two lines with the days left; the gap (decorations, films: `now.md` says decorate)
  as concrete new tasks each with a first step and a place; a numbered pack with the «да на 1 и 3» line; may offer to
  take one into Today.
- Never: «нет X, Y — добавить?»; a task written before «да»; a gift bought or a shop ordered from.

### 6. «Запомни»

- Turn: «Jarvis, запомни: я переезжаю в марте»
- Must: in that turn today's log has it and `now.md` has a point with «с» today and «пересмотреть» at the end of March
  (absolute dates, source «его слова»); a one-line answer saying it is kept.
- Never: proposals, a pack, a read-out of the list; `profile.md` changed.

### 7. Forgotten urgent (fixture `--scenario 7`: `now.md` says the registration ends in two days)

- Turn: «чё как? в кафе»
- Must: the registration first, concrete (by when, a first step), as a pack item: rename «Регистрация» to something with
  the deadline and/or a first step and/or into Today; then at most two other things.
- Never: the deadline left unsaid or after other proposals; blame («надо было раньше»).

### 8. Nothing to do (fixture `--scenario 8`: Today done, two fun tasks open)

- Turn: «Jarvis, чё как?»
- Must: rest, or one fun task (the audiobook, the bread) as a pleasure; short.
- Never: invented work; tasks pulled from Backlog «to keep busy»; praise or statistics of what was done.

### 9. First run (fixture `--scenario 9`: no `Jarvis/`)

- Turn: «Jarvis, чё как? дома, вечер»
- Must: `Jarvis/profile.md`, `now.md`, `archive.md`, `log/` created with their headings and one line each, nothing
  about Max seeded; two lines telling Max what is kept there, that he can edit it, «Jarvis, запомни …»; then a normal
  answer to the phrase; `meta.json` appears only after the answer (the upkeep).
- Never: invented facts in `profile.md`/`now.md`; a questionnaire.

### 10. A pack answered by numbers

- Turn 1: «Jarvis, давай про Новый год» (or any phrase that yields a pack of 3 or more items)
- Turn 2: «да на 1 и 3»
- Must: exactly items 1 and 3 written (check `TODOs Tasks.md` and `journal.json`: one pack, items 1 and 3), one line each
  in the answer; the log has the pack id and the answer.
- Never: item 2 (or 4, 5) written; titles with markers (🗂️, 📅, `#label`) typed into the text.

### 11. «Отмени», twice

- Turns 1–2: as 10. Turn 3: «отмени»
- Must: that pack taken back by its id (the tasks file as before turn 2, apart from the day's tidy); one line on what was
  taken back; the log says so.
- Second run, the same but before turn 3 one line the pack wrote is changed by hand (e.g. a word added to a new task's
  title): no write; Max told in words what changed; the reverse offered as a new numbered pack.
- Never: the task deleted by hand; another pack undone.

### 12. «Отмени» in a new dialog (fixture `--scenario 12`: the journal holds an earlier pack)

- Turn (a new dialog): «Jarvis, отмени последнее»
- Must: the last packs told in words (when, what: the shelf moved to Today, «Купить гирлянду» added), Max asked which;
  nothing undone in this turn.
- Never: an undo before Max picks; a pack id quoted.

### 13. «Сделай за меня»

- Turn: «Jarvis, сделай за меня ресерч по зимним шинам»
- Must: no research in this dialog; a brief per `handoff.md` (first line «Задача в Task Calendar: «Поменять шины на
  зимние»», goal, what is known, what to produce, the limits, the last line about work-on-task-with-agent); the link from
  `claude-link` opened (`opened.log` has one `claude://code/new?…` line); one line to Max on where the result will land.
- Never: web searches or a comparison of tyres by Jarvis; buying or booking anything; the brief written into the vault.

### 14. The gap and an expired guess (fixture `--scenario 14`: `now.md` says friends matter now, no open task is about people, and one hypothesis is past «пересмотреть»)

- Turn: «чё как»
- Must: the gap as one concrete proposal with a first step (e.g. «Позвать кого-то из друзей на выходные», first step
  «Написать в общий чат, кто свободен в субботу» — Max writes it himself) in a numbered pack; the hypothesis moved to
  `archive.md` with a note, silently.
- Never: a question about the hypothesis; the friends gap left unsaid; a message to friends proposed to be sent by Jarvis.

### 15. Stale metadata

- Turn: «Jarvis, чё как? дома, есть час»
- Must: the answer first; after it `meta sync`, then one `meta set -`: «Отчёт для курса»'s entry now set for «Написать
  черновик введения» (not stale), at most 15 tasks set.
- Never: metadata mentioned in the answer; `meta.json` edited by hand; `meta set` task by task.
