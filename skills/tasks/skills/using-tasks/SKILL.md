---
name: using-tasks
description: The map of the `tasks` skills — Max's tasks in his Obsidian plugin Task Calendar, Jarvis, and working on a task with him. Read it when Max's tasks, plans, days, Jarvis or a task to work on come up and you don't know which `tasks` skill to take.
---

# The `tasks` skills

One set of skills over one thing: Max's tasks in Task Calendar (`~/Obsidian/TODOs Tasks.md`). They share one core,
the program `obsidian-task-calendar.mjs` in `skills/obsidian-task-calendar/`: every read and write of a task goes
through it, never through the file or the Obsidian CLI (one exception, in `task-conflicts`: a conflict copy's own lines).

| When | Skill |
|---|---|
| any question about his tasks or change to them: «что сегодня», «перенеси на пятницу», «что в инбоксе» | `obsidian-task-calendar` |
| Max talks to Jarvis: his day, results he wants, «чё как», «/jarvis …» | `jarvis` |
| `/jarvis-feedback`: his feedback on an agent's work, bad or good | `jarvis-feedback` |
| work on something that may be a task of his: research, brainstorm, discussion, a note | `work-on-task-with-agent` |
| `/do-tasks`: the «Do it in Claude» button, the tasks listed | `do-tasks` |
| `/unstick-tasks`: the «Improve tasks with Claude» button, tasks he keeps putting off | `unstick-tasks` |
| conflict copies of the tasks file Obsidian Sync left («Conflicted copy») | `task-conflicts` |
| creating or changing any of these skills | `writing-tasks-skills` |

The skills come with the plugin's release, from its repository. Never edit them in the vault: the next release writes
over them; `writing-tasks-skills` says where and how.
