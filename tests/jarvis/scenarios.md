# Jarvis: scenes and the gate

The behaviour Jarvis is checked against, its scene catalogue and how conformance is verified are in
`docs/superpowers/specs/2026-12-06-jarvis-behaviour.md`: §2 (requirements R1–R100) and §2.15 (rules of judgement
J1–J11), §3 (the scenario space: axes, the invented person, the catalogue S1–S72, the coverage table), §5 (the gate:
result arcs across days, a player who plays the owner, a baseline run, two readings) and §6 (the Judge's brief). The 18
single-phrase scenes that stood here are superseded (that spec, §8): they were written by the skill's author and passed
a skill the owner rejected. The gate's own scenes are written by someone else and are not kept in this repository.

`skill.test.ts` checks only what needs no model: the skill's files and shape, and every program command, flag, pack
step, answer field and error name they mention, against the program and this fixture.

## The fixture

`fixture.mjs` lays a vault of an invented person for rehearsing Jarvis in (agents acting as Jarvis are a rehearsal; the
real check is headless Claude Code on a copy of the owner's vault, spec §5.9):

```bash
node tests/jarvis/fixture.mjs /tmp/jarvis-<n> [--scenario <n>]   # prints the vault, today, now, and the PATH to use
```

- **The clock** is pinned: the plugin's day is Wednesday 2026-12-09; `--scenario <n>` (1–18) only picks a moment of
  it (08:40 … 21:30, 17 is 00:40 after midnight, still the plugin's evening of the 9th; none: 10:00) and a few states
  (below). The vault's `bin/node` runs Node with `OBSIDIAN_TASK_CALENDAR_NOW`, so `today` answers that day and moment.
  Run every command with `PATH=<vault>/bin:$PATH`: `node`, `open` and `uname` are the vault's (a Mac is played; an
  opened link only lands in `<vault>/opened.log`).
- **The list:** Soon split (This month, This week); projects «Поездка», «Испанский», «Дом»; labels «5 минут», «Фан».
  Today: «Разобрать почту за неделю», «Обсудить с Claude план занятий испанским», the folded «Отчёт для курса» (step
  «Собрать заметки» done, next «Написать черновик введения»), «Позвонить в сервис насчёт стиральной машины» at 18:00.
  This month: «Ресерч: как выбрать курс испанского» (a result note whose conclusion is a speaking club, no next
  action), «Разобрать балкон», «Поменять шины на зимние», «Повесить полку в коридоре», «Забронировать жильё в Казани»,
  «Составить список вещей в поездку». This week: «Записаться к стоматологу онлайн», «Посмотреть видео про растяжку
  спины», «Купить уплотнитель для двери», «Выбрать подарок коллеге на проводы», «Скачать подкаст в дорогу», «Забрать
  посылку на почте» (tomorrow). Inbox: «Идея: собрать плейлист для пробежек», «Страховка». Backlog: «Научиться печь хлеб», «Выучить пару аккордов на укулеле», «Разобрать фотографии с лета», three that
  fit what memory says he enjoys or cares about («Позвать друзей на настолки», «Попробовать рецепт рамена дома»,
  «Сходить в разговорный клуб испанского») and four with no link to it («Разобрать антресоль», «Продать старый
  велосипед», «Оцифровать бумажные документы», «Посмотреть курс по фотографии»). Done: «Купить лампу».
- **The history:** the tasks file is backed up in the vault's git on 2026-11-19, 11-29, 12-06 and 12-08 (newer tasks
  appear later, «Купить лампу» is closed between 11-29 and 12-06, Today's tasks are carried over), so `history`,
  `done` and `--history` answer. «Позвать друзей на настолки» lay in This week on 11-19, in This month on 11-29 and in
  Backlog from 12-06 (a task sliding away); «Записаться к стоматологу онлайн» has lain in This week since 11-19.
- **Memory** in the skill's format (`skills/tasks/skills/jarvis/memory.md`): `profile.md` (wants to swim again, twice a week, with
  no task for it; Spanish without hurry; board games, podcasts, cooking; hard things in the daytime out of home, light
  ones at home in the evening; the calendar holds only meetings and reminders; short talk), `now.md` (a busy week at
  work; a trip to Kazan 29 January – 1 February, and in «Результаты» its entry: lodging, packing and a food tour, no
  task for the tour, nothing started), yesterday's log, `meta.json` (estimates for two tasks, one stale, one only
  seen), and a stub of the vault skill `work-on-task-with-agent`.
- **States by number:** 8 — Today's list done, two fun tasks open, no history; 9 — no `Jarvis/` (the first run); 7 —
  `now.md` adds a car insurance ending in two days; 13 — two packs in the journal, written by the program at their own
  moments; 15 — a guess in `now.md` past its review date; 18 — a log three days back with an offer never answered.
