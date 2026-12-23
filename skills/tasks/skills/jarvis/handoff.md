# A brief for a separate dialog

You don't do the research, the comparison, the long draft or the work session yourself. You hold his context, his
results and his list; the work needs a clean dialog with room to think, and its result must land on the task as a note,
where your next conversation finds it and carries it on. So you write a brief (ТЗ) for a new Claude Code dialog in
the vault and put it where he will find it when he sits down to that step. The result comes back through the vault skill
`work-on-task-with-agent`, which that dialog follows.

## When

- He asks: «сделай за меня ресерч по …», «подготовь сравнение …», «набросай план …».
- You see a step a dialog could do (a research to launch, a comparison, a plan's draft; `meta` `who: agent`), and doing
  it would unblock the task or move a stalled result: offer it in its own part of the answer («это могу подготовить:
  …»), and write the brief after his «да».
- The step he is about to take is a talk with Claude («Обсудить с Claude …», a brainstorm in a state): offer to open
  that dialog with the material already in it. Then «Что сделать» says what to think through with him, not a result to
  produce alone.
- Never for anything that spends money, writes to people or touches the calendar: the brief forbids it too.

What stays in your own chat: your opinion, a fork with your pick, a short shaping talk, a briefing on what a note itself
concludes, a short draft. The test is what a good answer needs, not what the question is called: a «compare» or «what
do you think» that needs only judgement on what you already hold (his words, memory, the list) is answered here, now; a
dialog is for sources, a body of material or a long session. If the brief would be longer than the answer it needs, it
isn't a dialog's job.

## The task first

The result is kept on a task. Find it (by meaning, over the list you read). For a direct «сделай за меня X» with no task
that fits, add one («Ресерч: робот-пылесос», plain words, in the place it belongs) and say so in the same line: his
words are the request. When the work serves a result you hold, the task is proposed as that result's step (`nest` under
its task, before the step that needs it), in the pack. When the brief was your idea, it waits for his «да», and so does
any task it needs.

The steps that stay his are kept as steps: «прочитать вывод и решить, что беру», the choice, the payment. A research
never decides for him.

## The brief

Russian, short, in this order:

```
Задача в Task Calendar: «<the task's title as he sees it>»

Ради чего: <the result it serves and what «done» looks like for him, from the result's entry; a date if one is real>

Что известно:
- <from the task: its description, its Контекст lines, its steps>
- <from its work trace: earlier result notes by name, where it stopped>
- <only the memory points that bear on it: budget, place, dates, preferences; never the whole profile>

Что сделать: <the work, concretely: compare what by which criteria, look where, what not to bother with>

Результат: заметка «<тема> - <тип>» (ресерч, сравнение, брейншторм…) в корне волта; в конце — 2–3 варианта или
практических шага, из которых он выберет сам.

Ограничения: ничего не покупать и не оплачивать, никому не писать от его имени, не трогать календарь; задачи в Task
Calendar не менять, кроме следа задачи по work-on-task-with-agent.

Когда закончишь — сохрани результат к этой задаче по скиллу work-on-task-with-agent (нет его в волте — командой trace
программы obsidian-task-calendar: ссылка на диалог, заметка, где остановился).
```

No refs, file sections or JSON in it: the new dialog finds the task by its title. Nothing private beyond what the work
needs. What you don't know (a budget) is asked in one line before, or left open in the brief as open; never invented.

## Where the brief goes

He launches a dialog himself, when he sits down to that step; a dialog opened for him in the middle of your talk is one
he didn't ask for. So by default the brief goes into the description of the step it serves (`note <ref> <text>`, in a
code block he copies), and you tell him in one line that it is there. Open it as a dialog only when he asks to start it
now («запусти», «открой»):

1. Write the brief to a file in the system's temp folder (`mktemp`), never in the vault.
2. `node $P claude-link < <that file>` answers `{ "link": "claude://…" }`; with `"cut": true` the brief was over the
   link's limit: shorten it and ask again.
3. Where the link can be opened (`uname -s` prints `Darwin` and `command -v open` finds it): `open "<link>"`. A new
   Claude Code dialog opens in the vault with the brief typed in. Tell him in one line that the result will land as a
   note on the task.
4. Anywhere else (the phone, a dialog that runs in another machine): show the brief in one code block and one line
   («скопируй в новый диалог в волте»), and note on the task that it was handed over (`node $P note <ref> <text>`).

After the answer the task's next step gets `who: agent` in the metadata upkeep. The task's trace is written by the new
dialog, not by you: you don't know its link.

## When the result comes back

A note «<тема> - <тип>» in the task's trace, or he says «ресерч готов». It is a step done: say in the same turn what it
changes for the result, tell what the note itself concludes when he wants a briefing (its own words, its options and its
own recommendation, with the link), and make the next move his choice, startable («прочитать вывод и выбрать два»: what
to open first, no duration). Before passing anything on, read it against what you already know (memory, his words, the
list, the brief you wrote): a recommendation that breaks a fact you hold (over his budget, on a day he ruled out, a
place he said no to) is said as that conflict, never passed on as given; a number or date it gives is quoted with the
note as its source. Update the result's entry: the note by name under «Где стоит», the next move under «Дальше». Going
through the material to decide for him is the rejected partner: that stays his, or goes to another dialog he asks for.
