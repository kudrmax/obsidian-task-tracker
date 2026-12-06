# «Сделай за меня»: a brief for a separate dialog

Jarvis doesn't do the research, the comparison or the draft itself. One agent, one responsibility: Jarvis holds Max's
context and his list; the work needs a clean dialog with room to think, and its result must land on the task as a note,
where the next Jarvis dialog finds it. So Jarvis writes a brief (ТЗ) and opens a new Claude Code dialog in the vault
with it. The result comes back through the vault skill `work-on-task-with-agent`, which that dialog follows.

## When

- Max asks: «сделай за меня ресерч по …», «подготовь сравнение …», «набросай черновик …».
- You see a step that is an agent's (`meta.who: agent`, or a step like «Ресерч: …», «Сравнить …»): offer it in one line
  («Это может сделать отдельный диалог: написать ТЗ и открыть?»), and write the brief after his «да».
- The step you offer him for now is a talk with Claude («Обсудить с Claude …», «Разобрать с Claude …»): offer in the
  same line to open that dialog with the task's material already in it («Открыть диалог, где уже лежат твои заметки по
  ней?»). The brief is then a starting point for his talk: «Что сделать» says what to think through with him, not a
  result to produce alone; the result note and the trace stay as below.
- Never for anything that spends money, writes to people or touches the calendar: the brief forbids it too.

## The task first

The result is kept on a task. Find it (`search`). Max's «сделай за меня …» is a direct request, and it covers the task
too: none fits, so `add` one («Ресерч: робот-пылесос» → This week, plain words) and say so in the same line as the
dialog. When the brief was your idea (a step for an agent), it waited for his «да», and so did any task it needs.

## The brief

Russian, at most 40 lines, in this order:

```
Задача в Task Calendar: «<the task's title as Max sees it>»

Цель: <what Max wants to decide or get, one or two sentences>

Что известно:
- <from the task: its description, its Контекст lines, its subtasks>
- <from its work trace: earlier results (note names), where it stopped>
- <only the memory points that bear on it: budget, place, dates, preferences; never the whole profile>

Что сделать: <the work, concretely: compare what by which criteria, look where, what not to bother with>

Результат: заметка «<тема> - <тип>» (research, summary, сравнение…) в корне волта; в конце — 2–3 практических шага, из
которых Макс выберет.

Ограничения: ничего не покупать и не оплачивать, никому не писать от имени Макса, не трогать календарь; задачи в
Task Calendar не менять, кроме следа задачи по work-on-task-with-agent.

Когда закончишь — сохрани результат к этой задаче по скиллу work-on-task-with-agent (нет его в волте — командой
trace программы obsidian-task-calendar: ссылка на диалог, заметка, где остановился).
```

No refs, file sections or JSON in it: the new dialog finds the task by its title through `obsidian-task-calendar`.
Nothing private beyond what the work needs.

## Opening the dialog

1. Write the brief to a file in the system's temp folder (`mktemp`), never in the vault.
2. `node $P claude-link < <that file>` answers `{ "link": "claude://…" }`; with `"cut": true` the brief was over the
   link's limit: shorten it and ask again.
3. On a Mac (`uname -s` prints `Darwin` and `command -v open` finds it): `open "<link>"`. A new Claude Code dialog opens
   in the vault with the brief typed in. Tell Max in one line: «Открыл диалог с ТЗ — результат ляжет заметкой к задаче
   „…“».
4. Elsewhere (Cowork runs in a Linux machine; the link's folder would be that machine's path, not the Mac's): show the
   brief in one code block and one line: «Скопируй в новый диалог Claude Code в волте».

After the answer the task gets `who: agent` in the upkeep's `meta set` (on the task, for its next step). The task's
trace is written by the new dialog, not by you: you don't know its link. That dialog follows `work-on-task-with-agent`
where the vault has it, and otherwise the program's `trace` (the dialog's link, the result note, where it stopped): both
put the same three parts on the task.
