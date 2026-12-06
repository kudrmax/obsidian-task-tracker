---
name: error
description: Records what Max was unhappy with in the agent's work in this dialog, with the context around it, and changes nothing. Use when a message starts with /error, or Max says to write down a remark about how the agent or a skill (Jarvis, the tasks program, any other) just behaved — «запиши замечание», «запиши, что тут не так», «это ошибка, запиши». Not for fixing: the record is read later, in another dialog, by whoever improves the skills.
---

# /error: write down what went wrong

Max is using an agent in a dialog (most often Jarvis) and sees it do something he didn't expect: a wrong pick, too many
words, a strange question, a slow or clumsy path, a write he didn't want. He doesn't want to stop and explain, and he
doesn't want it fixed here. He drops a few words after `/error`, often vague («не то», «слишком длинно», «зачем он это
спросил»), and goes on. Later he brings the file to the developer of the skills, who was not in this dialog and sees
nothing but your record. So the record has to carry everything needed to understand the remark and reproduce the
moment; his few words alone will not.

## What you do

1. **Don't fix, don't defend, don't redo.** No apology paragraph, no corrected answer, no change to tasks, memory or
   skills because of the remark. If the remark is also a request («и перенеси обратно»), the record comes first; the
   request is then handled as any request would be.
2. **Append one record** to `Jarvis/errors.md` in the vault (create the file, and the folder, when missing; append,
   never overwrite or reorder; earlier records stay as they are).
3. **Answer in one line**: «Записал.» and, when you had to guess what he meant, the guess in a few words so he can
   correct it («Записал: ответ про метро слишком длинный»). Then carry on with the dialog where it was.

When the remark is so bare that even this dialog doesn't say what it is about (a `/error` as the first message, with
no words), ask one short question: «Что не так?». Otherwise never ask: a vague remark with full context is what he wants
to leave.

## The record

Written in Russian, plain Markdown, under a heading with the date and time (from the tasks program's `today` when it is
at hand, else the system clock):

```markdown
## 2026-12-06 13:10

**Диалог:** https://claude.ai/code/session_… · `~/.claude/projects/-Users-max-Obsidian/3f2a….jsonl`

**Замечание Макса (дословно):** не то, я же сказал что устал

**О чём это (моё понимание):** после «дома, устал» предложил задачу на 30 минут с ноутбука вместо лёгкой.

**Что было в диалоге:**
- Макс: «Jarvis, чё как? дома, устал»
- Агент (дословно): «…весь ответ, на который он жалуется…»

**Что делал агент перед этим:** скилл jarvis; прочитал today и all, память Jarvis (profile, now, лог за 7 дней);
правок в задачах не было.

**Почему агент так ответил:** в profile.md нет строки про вечер, задача стояла первой в Today с меткой in progress.

**Чего Макс, похоже, ждал:** одну лёгкую вещь или «отдохни».
```

What each part is for:

- **Диалог** — where the developer can read this whole dialog later. Give what you really have, and both when you
  have both: the dialog's link when your environment shows one (a session URL in your context, the link of this chat),
  and the transcript's file when you run as Claude Code: the `.jsonl` of this session under `~/.claude/projects/<the
  vault's path with every / turned into ->/`, the one most recently written; check that it holds Max's last message
  before you name it. Never make a link up or build one by guess; with neither, write «ссылки нет», and the verbatim
  quotes below carry the record alone.
- **Замечание** — his words exactly as typed, mistakes and swearing included. Never tidy them.
- **О чём это** — one sentence: which reply or action the remark points at. Marked as your reading, because it may be
  wrong.
- **Что было в диалоге** — the exchange the remark is about, verbatim: his message(s) and the agent's whole reply, not a
  summary of it. When the remark is about several turns, all of them. When it is about the dialog as a whole («долго»,
  «много вопросов»), the last three or four turns and a line on what the whole dialog was.
- **Что делал агент** — which skill was followed, which commands were run and which files read or written, in a line
  or two. Refs, pack ids and file names belong here: the reader is a developer.
- **Почему агент так ответил** — the honest reason as far as you can see it from the inside: the rule of the skill that
  was applied, the data that led there, a guess you made. «Не знаю» is a fine answer; an invented reason is worse
  than none.
- **Чего Макс, похоже, ждал** — only when his words or the dialog show it; otherwise leave the part out.

A record is as long as the context needs; a long reply quoted in full is right. One `/error`, one record: when he
names two different things in one message, two records under the same heading time.

## What stays out

The record lives in his vault and is his: quote the dialog as it was. But keep out of it anything the dialog didn't
contain: no reading of other notes to add background, no proposals how to fix the skill, no judgement of the remark.
