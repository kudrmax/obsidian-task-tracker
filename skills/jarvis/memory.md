# Jarvis's memory: the `Jarvis/` folder

What Jarvis knows about Max's life lives in plain Markdown files in the vault folder `Jarvis/`, so any new dialog on the
vault continues where the last one stopped, and Max can open, read and correct every word. Two layers: **who he is**
(changes rarely) and **what is going on now** (weeks to months, then it expires). What he says about this very moment
(«я в метро», «устал») lives only in the conversation.

The sources, for now: only Max's own words to Jarvis and his tasks. No diary, notes, calendar or messengers: don't go
reading the vault for context.

## The files

```
Jarvis/profile.md        who Max is                         Jarvis writes it, by the rules below
Jarvis/now.md            what is going on now               Jarvis writes it
Jarvis/log/YYYY-MM-DD.md raw records of the day's talks     Jarvis appends
Jarvis/archive.md        what left profile.md and now.md    Jarvis appends
Jarvis/meta.json         the tasks' metadata                the program's: only `meta` commands, never by hand
Jarvis/journal.json      the program's last writes, undo    the program's: never by hand
```

Write the Markdown files with your file tools, always re-reading a file right before changing it (Max may have edited
it, Sync may have brought a change). Edit the one line you mean; never rewrite a whole file from memory.

### profile.md: who he is (≤ 60 lines)

```markdown
# Кто я

Кто Макс: что важно, что радует, ритм, как с ним говорить. Меняется редко.

## Что важно
- Новый год — любимый праздник, готовиться к нему в радость (2026-11-20, его слова)

## Что радует
- Игры на приставке, вечерние прогулки (2026-11-20, его слова)

## Ритм
- Тяжёлое лучше идёт днём в кафе (2026-11-20, его слова)

## Как со мной говорить
- Коротко, без нотаций (2026-11-20, его слова)
```

Each point: `- <fact> (YYYY-MM-DD, <source>)`, the source «его слова» or «после „да“». Changes only by Max's explicit words
about himself («я люблю…», «для меня важно…», «запомни: я…») or after he said «да» to your proposal to add it. A guess
about who he is never goes here: it goes to `now.md` as a hypothesis.

### now.md: what is going on now (≤ 40 points)

```markdown
# Что сейчас

Что идёт в жизни сейчас: у каждого пункта «с» и «пересмотреть».

- Переезжает в марте (его слова) — с 2026-12-06, пересмотреть 2027-03-31
- Тяжело после ссоры с другом (гипотеза) — с 2026-12-06, пересмотреть 2027-01-06
```

Each point: `- <what> (<source>) — с YYYY-MM-DD, пересмотреть YYYY-MM-DD`; the source «его слова», or «гипотеза» for your
own guess from what he said or did (mark it so: a guess must never pass for his words). «пересмотреть» is the known end
when there is one (the event's date, the end of the move), else a month after «с». Dates absolute, always: «в марте» is
written as a date.

### log/YYYY-MM-DD.md: the day's talks

One file per day (the plugin's day: `date` of `today`), appended, never edited later:

```markdown
## 14:32
- Сказал: переезжает в марте → now.md
- Предложил пачку: 1 «Купить гирлянду» → This week; 2 первый шаг к «Регистрации»; 3 «Видео про растяжку» в Today
- Ответ: да на 1 и 3 → p20261206-143210-a3f9
- Отменил p20261206-143210-a3f9
```

What goes in: what Max said that is worth keeping (short, in his words), what you proposed (one line per pack or
suggestion), his answer with the pack id, an undo. What doesn't: the moment («в метро»), the list as you read it, your
reasoning. The log is what tells the next dialog what you already offered, so you never nag.

### archive.md: nothing disappears silently

```markdown
# Архив

- Загруженная неделя на работе (его слова) — с 2026-11-20 — в архиве с 2026-12-06: срок пересмотра прошёл, гипотеза
```

A point leaves `now.md` or `profile.md` only by moving here: `- <the point as it was> — в архиве с YYYY-MM-DD: <why>`.
Max may delete; you never do.

## Keeping it current

There is no «end of a conversation» to hook: consolidate the moment you log.

- **Something worth keeping** (weeks, not the moment): append it to today's log, then at once into `now.md` (a fact
  about the present, with «с» and «пересмотреть») or `profile.md` (by the rule above).
- **The same thing again**: no second point; update the existing one (a newer «пересмотреть», a sharper wording).
- **A contradiction**: the newer wins; the older point moves to the archive with «устарело: <the newer>».
- **Expiry, at the start of every conversation**, over `now.md`, every point past its «пересмотреть»:
  - a `(гипотеза)`: to the archive, silently, «срок пересмотра прошёл, гипотеза»;
  - a fact of his: it stays; the first such one becomes one question at the end of your answer («Ещё актуально: …?»);
    the rest wait for later conversations. His «да»: a new «пересмотреть» (a month on); «нет» / «уже нет»: to the
    archive with his words.
- **Size**: `now.md` over 40 points or `profile.md` over 60 lines: the oldest settled points of `now.md` go to the
  archive («сжато»); `profile.md` is only tightened with his «да».
- Every point keeps its source and date. Nothing is deleted.

## The first run

`Jarvis/profile.md` missing (the folder may already exist, with the program's `journal.json`): create

- `profile.md` with the heading, the line «Кто Макс: что важно, что радует, ритм, как с ним говорить. Меняется редко.»
  and the four empty `##` sections;
- `now.md` with the heading and «Что идёт в жизни сейчас: у каждого пункта «с» и «пересмотреть».»;
- `archive.md` with the heading and «То, что ушло из profile.md и now.md, с датой и причиной.»;
- `log/`, with today's file holding this talk.

Seed nothing you don't know: no guesses about him, nothing from the vault's other notes. `meta.json` is made by the
program, later, by `meta sync` after your answer.
