# Decide later, and repeat on the whole task only

Status: designed with Max on 2026-12-23 in a Jarvis conversation; he approved every rule below marked «Max» and asked
for the spec, the build, the review and a tested release without checking anything in between. Plugin (phone and Mac)
from the core once. `apple/` is not touched (Max did not ask for the app); the core must not break it.

## Why

Some tasks Max cannot decide about: «Итоги года записать, в стиле итогов года от твича» did not go, but he may still
want it. Nothing can produce the decision now, and every move he has kills the chance the task gets done: closing it
means it is never done; Backlog means the same, slower, because he has to go there himself; leaving it in Soon means
tripping over it daily. The decision ripens by itself, with time and mood, and nobody knows when. The tool cannot speed
it up; it can only, cheaply and repeatedly, bring the task back in front of him at different moments until one day he
says «давай» or «нахер». The same move serves a task that is not relevant yet or needs rewriting and that he does not
want to deal with now: a way to put the decision off so the task stops looming.

Anti-goals (each was proposed and rejected by Max): one more place to store tasks (a shelf, Someday, an ideas list); a
review ritual; buttons of its own on the returned task («Take», «Not today»); a counter or any new visual style on the
card; asking why he cannot decide; a limit of one such task a day.

While designing it Max learnt that a subtask can repeat on its own and that its copy detaches into Soon without its
parent. He called it a bug: it was never meant. Repeat and Decide later are both properties of a whole task, and both
are rebuilt on one rule in this iteration.

## What Max sees

### Decide later

1. **One new action, «Decide later»**, in the task menu's When group, after Repeat. Tapping it opens a page built like
   Pick a date: at the top one tile **Automatically**, under it the month calendar (today and past days grey and not
   tappable). Nothing else is new on the screen: no new card style, no badge, no counter (Max).
2. **Automatically** puts the task off by the next step of the ladder **3 → 7 → 14 days** with a random spread, so
   tasks put off together come back on different days (Max):
   - the step is the first of 3, 7, 14 greater than the task's last interval; a task never put off before takes 3;
     after 14 it is always 14;
   - the spread is a whole number of days, uniform in −j…+j, j = ⌈step ÷ 5⌉: 3 → 2…4 days, 7 → 5…9, 14 → 11…17;
   - the days are counted from today (the plugin's day), not from the date the task stood on.
3. **A day of the calendar** puts the task off to exactly that day. Its interval becomes the number of days from today
   to that day, and the next Automatically goes on from it: picked 3 days ahead after two weeks → next auto is a week
   (Max's case «the deadline is near, I need 3 days, not 14»); picked 5 → 7; picked a month → 14.
4. **Where the task is meanwhile:** nowhere but its day (Max: «it lies in a date», not in Backlog, not in Soon). It is
   not in the Soon column, as no dated task is. Search and By project show it as any dated task.
5. **On its day** it stands in that day's list in a section of its own, **Decide later**, always the last one, under
   every section of the day. The section looks like a plain section heading in the look of «No section» (muted, not a
   button): it has no menu, cannot be renamed, moved or deleted, and is absent while it has no tasks. The same section
   shows in a future day's list for the tasks put off to that day. The rest of the day's list is drawn exactly as if
   these tasks did not exist (in particular no «No section» heading appears because of them).
6. **The card there is an ordinary card** with the ordinary menu: Done, Won't do, labels, dates, drag. Not handled on
   its day, it is there the next day too, like any task left undone, until Max gets to it (Max).
7. **Putting it off again**: the same action from its menu. Sitting in the section for days changes nothing: only
   the action changes the interval.
8. **Leaving the state** is any ordinary placing of the task by Max: dragging the card out of the section into the
   day's list or a section, onto the timeline, onto another day or column; whichever of Today, Tomorrow, Pick a date,
   a place tile, Section (No section included) and Remove due date the menu offers for the task as it stands (on its
   own day the menu has no Today and no Remove due date, as for any task of today); Repeat; nesting it under another
   task. From then on
   it is an ordinary task where he put it. Done, Won't do, Stop and Delete work as on any task.
9. **Who can be put off:** an open task that does not repeat, with or without a date or a time (a time and its
   reminder go, as with the date tiles). For a repeating task the action is absent. On a subtask the action puts off
   the whole task, the top-most parent, with all its steps (Max); it is absent when that parent repeats. In the bulk
   menu the action is offered when at least one of the selected can be put off; it writes each top-most parent once,
   each with its own spread.
10. **Nothing lands in the section**, and a card cannot be reordered inside it. Wherever «the end of the list» is
    meant (a new task, the plus, the double click, a new section's name field, a card dropped on the section or on the
    empty space under it), it is the end of the last real section, above Decide later; such a drop is an ordinary
    placing, never refused. A put-off card let go where it stood writes nothing.

### Repeat

11. **Repeat belongs to the whole task.** Repeat in a subtask's menu opens the page with the top-most parent's rule
    and writes to that parent; it is offered on a subtask exactly when it is offered on that parent. In the bulk menu
    the rule goes to each top-most parent once.
12. **A copy never detaches.** Only a top-level task leaves a copy when done; its steps are reopened in the copy, as
    today.
13. **A repeating task nested under another task loses its rule**; the screen says «Repeat removed» once, and one Undo
    brings back both the place and the rule. A task put off and then nested just loses the state, silently.
14. **A new subtask cannot be given a repeat**: the quick entry's repeat button is absent while the line being entered
    is a subtask.

## The file

- A new field, the marker `🤔` followed by a space and a positive whole number, the last interval in days:
  `- [ ] Итоги года записать 🤔 7 🗂️ Жизнь 📅 2027-01-03`.
- It is written right after the text, before the projects: an older reader (the iPhone app until it is reinstalled)
  then sees it as part of the title and keeps every other field. A test pins this against the old phone bundle, as
  `tests/phone/oldAppKeepsProjects.test.ts` does for projects.
- The marker is a setting like the other markers. A `🤔` without a positive whole number stays text.
- A task put off is an ordinary dated line in the Soon heading where dated tasks go (This week when Soon is split),
  outside any section; on its day the existing rule brings it to Now.

## The core (what the frontends get)

### One rule for a field of the whole task

Repeat and the Decide later marker are **whole-task fields**. Their validity is one predicate each, checked in one
place, and normalization strips a field that fails it, leaving the task wherever the other rules put it:

- repeat: the line is a top-level task (not a subtask at any depth);
- marker: the line is an open top-level task with a due date, no time, no repeat, outside any named section.

This is the whole of «broken states» (Max: not a pile of conditions, one priority rule that survives a forgotten case).
The marker never decides **whether** a task is shown, only **in which section of its day** it is drawn; its place is
decided by the rules that exist, which know nothing of it. So a write that forgets the marker, a half-applied move or a
hand edit can at worst leave the task put off (visible in its day's last section) or plain (visible in its day): it can
never vanish. The priority Max named falls out: a named section wins, no date wins, a time wins, a repeat wins, a
parent wins — in each case the marker goes.

- Stripping runs **before** `recurClosed`, so a closed subtask with a legacy repeat leaves no copy.
- `pastDatesToToday` keeps the marker: a task not handled on its day stays put off, on today.
- The copy of a repeat never carries the marker (a repeating task cannot have one).

### Writes

- `decideLater(refs, when)`, `when` = automatic or a day. For each top-most parent once: due date set, time and
  reminder cleared, marker = the new interval, the line moved to the end of the unsectioned tasks of the dated Soon
  list. One undo step for the call.
- Leaving the state is **not** written operation by operation. Every write that places a task (list, section, date,
  time, parent) or sets its repeat clears the marker in one shared spot of the write path; the predicate above is the
  net under it. Only `decideLater` sets it. Moves the engine does as a pure reorder inside the day (a card dragged from
  the section into the unsectioned part of the same day, Section → No section) must reach that spot too: they are
  placings.
- `setRepeat` on a subtask writes its top-most parent (the pattern of `TaskRules.holders` for projects). Nesting a
  repeating task clears its repeat in the same write and the write's answer carries the notice text; the frontend
  shows it as it shows the undo notice. No new port for notices.
- Randomness comes through a new port (a number in [0, 1)), drawn before the operation runs, as operations may be
  retried; the phone door, the agent program, the stand and the tests each supply it.

### Reads

- The day's list (`columnView` / `listView` for the day column, today and a future day) ends with a synthetic group for
  the put-off tasks of that day: its own identity (not its name), `menu: null`, `reorder: false`, a ready title
  «Decide later», absent when empty. Its tasks are left out of the other groups, and the headers of the others are
  computed as if these tasks did not exist. A real section a user named «Decide later» stays a real section and never
  collides with it. A move or a new task addressed to the synthetic group is refused cleanly, never an error thrown
  at the user.
- Everything that lists a day's tasks for another purpose leaves the put-off ones out as the day's groups do:
  `columnGroups` (so a new section never swallows them), Best task and the assistant's candidates, the landing and
  offer counts.
- `TaskItem`: whether the task is put off (for the agent and for the frontends' own needs), `can.decideLater`, and in
  the action table one new action `decideLater` in the When group with its conditions per place (task menu, bulk menu;
  absent in the quick entry field and wherever Repeat's page is absent for a reason that applies). It goes into the
  new layout only, never into the legacy `moves` list the Swift app reads (an unknown id there draws a second
  «Pick a Date…»).
- The Decide later page model: the Automatically tile and the first pickable day (tomorrow).
- Sync conflicts compare the marker as an aspect of its own.

### The agent program and the skills

- Reads: a task answers whether it is put off and its interval; a day's answer has the section. The word for agents
  is `decide later` (not «deferred»/«Отложено», which Jarvis's memory already uses for a result he holds).
- Writes: `decide-later <ref> [<date>]` (no date = automatic); `repeat` on a step writes the parent and says so in its
  answer (an effect naming the task that changed, never an empty `changed`).
- A task put off is not «carried over»: the history's rolled days and the review's postponements do not count days
  spent in the Decide later section, nor the deferral itself.
- `docs/plugin/agents.md`, `skills/tasks/skills/obsidian-task-calendar/SKILL.md` and the program's help get the new
  command and the new repeat rule («a step repeats too» goes). `skills/tasks/skills/jarvis/program.md` gets two lines:
  what a task in Decide later is (Max put the decision off on purpose: never a pick, a lead, «drags» or a candidate
  for Won't do because it sits there), and that Jarvis may put a task off only on Max's word, as any move.

### The iPhone app

Untouched. It must keep working on the new core once reinstalled: the Swift tests (`npm run test:apple`) pass, the
section reaches it through `columnView` as a group it can draw, the action simply does not appear in its menu.
Offering the action in the app is a separate task for when Max asks.

## Documentation

`docs/plugin/` in the same branch: `file.md` (the field, the rules the plugin applies itself, Repeat), `tasks.md`
(the action, the page, Repeat on a subtask, bulk), `screen.md` (the section), `settings.md` (the marker), `app.md`
(a subtask no longer repeats), `README.md` (how a day goes: what to do with a task you cannot decide about).

## Checks before the release

- Unit: the line (round trip, position, old reader), the ladder and the spread (bounds, each rung, a picked day),
  both predicates and every way a field becomes invalid, each way out of the state through the one clearing spot,
  the synthetic group (last, absent when empty, headers of the others unchanged, future day, a real section of the
  same name), end-of-list targets, repeat on a subtask → parent, nesting a repeating task with one undo, bulk.
- Agent: the command, the reads, the repeat answer, history not counting a put-off task.
- e2e (desktop and phone, dark and light): put off from the menu both ways; the section on its day; drag out; put off
  again; repeat from a subtask.
- By eye in the test Obsidian, both platforms and both themes: the page, the section today and on a future day, a
  card dragged out of it.

## Not in scope

A list of everything put off; a badge or count on the card; expiry dates; the action in the iPhone app; migrating
subtask repeats (Max's file has none, checked 2026-12-23: a legacy one is stripped by the predicate).

## Decisions

1. **Max:** the problem and the conclusion in «Why»; the ladder 3 → 7 → 14 with 14 as the ceiling; the spread; no
   limit a day; the task lies in its date; the last, non-renamable section with no design of its own; no buttons of
   its own; ordinary card and menu; carried to the next day when not handled; Automatically and Pick a date; no list
   of everything put off; no counter on the card; whole task only, a subtask acts on the top-most parent; repeating
   tasks are not put off; repeat rebuilt the same way now; a task may get a parent after the field was set; broken
   states by one priority rule.
2. **Lead:** the last interval is stored, not a count: it makes a picked day and «shorter now» one rule.
3. **Lead:** spread j = ⌈step ÷ 5⌉ (Max gave ±1, ±2, ±3 for 3, 7, 14 and asked for a formula); the stored interval is
   the step without the spread; a picked day has no spread.
4. **Lead:** a repeating task nested under a parent loses its rule with a notice and one undo. Max was offered three
   ways (lose it; lift it to the parent; keep it asleep) and went on to the build without choosing; this is the one
   without surprises and it matches what happens to the marker.
5. **Lead:** the marker is `🤔`, written right after the text for old readers; configurable like the others.
6. **Lead:** the section's title is «Decide later», the action's too; the section is not a drop target and has no
   reorder; end-of-list means the last real section.
7. **Lead:** a task with a time can be put off and loses the time; a new subtask is not offered a repeat.
8. **Lead:** By project and search show a put-off task as any dated task, with no section of their own.
9. **Lead:** a put-off task does not count as carried over in the agent's history and review.

## Builder check (2026-12-23)

A fresh reader checked the spec against the code before the build; these settle what it found. All are the lead's
calls.

10. **The ladder restarts after leaving the state.** The interval lives in the marker, so it lives only while the task
    is put off: placed by hand and put off again later, it starts from 3. Reopening a closed task gives a plain task.
11. **`decideLater` always moves the line explicitly** to the end of the unsectioned tasks of the near dated Soon list
    (This week when split), whatever list or section it came from; it is not built on `putOff`, which moves only on a
    change of list and keeps This month.
12. **The one clearing spot is a decorator of the placing operations in `core/domain/operations.ts`** (beside
    `leavingItsTask`): it clears the marker first, then runs the operation, so the operations' own «already there»
    early returns cannot skip it. `decideLater` and normalization use the undecorated moves. Not cleared, because
    the day does not change and nothing is placed: a reorder in By project; Rename and any edit whose placement is
    the task's own; nesting another card under a put-off task; reordering its steps. `sectionChange` must not return
    «nothing to do» for a put-off task choosing No section, and a drag is «home» for a put-off card only at its own
    place in its section.
13. **The synthetic group's identity:** `ListGroup` gets `kind` (`section`, `none`, `decideLater`), a ready `title`
    and a fixed `id`; its tasks keep `item.group` null. For readers that know groups only by name (the Swift app) its
    `name` is a reserved constant that reads «Decide later» and equals no name a user can type; the core's own
    name-based paths (`groupOf`, `resolve`, `moveGroup`, the quick entry's `endOf`/`openAbove`/`entryAt`) know it and
    redirect to the end of the last real section. The Obsidian adapters branch on `kind`, never on the name.
14. **Headers:** Obsidian draws the other groups' headers exactly as without the section (`group.header`). The Swift
    app has one flag for all headers, so there `showsHeaders` is true whenever the section is present and a day with
    no other sections also shows «No section»: an accepted difference until the app is taken up.
15. **A day whose only tasks are put off** shows its ordinary empty state above the section, as an empty day does.
16. **Repeat on a step:** `TaskItem` carries the top-most parent's rule, repeat day and availability in fields of
    their own (never in the step's `repeat`, which the card draws); the menu, the page and the agent's `repeat` read
    those. The legacy `edits` list the Swift app reads does not offer Repeat for a step: its sheet would show «no rule»
    and overwrite the parent's.
17. **Quick entry:** a repeat chosen for a line that then becomes a subtask (Tab) is dropped; while renaming a step
    the repeat button is absent.
18. **«Repeat removed»** needs a notice channel beside the undo notice; the answers of `tasks.drop` and `nest` keep
    their shape (the Swift app reads them).
19. **The marker as text:** `🤔 <n>` is a field wherever the line's fields are read, so the marker joins `fieldStops`,
    the slicer's cache key and `sameOwnLine`; typed text may not contain it, as with the other markers.
20. **History:** a put-off task moved by hand from the section to a later day is an ordinary postponement and counts.
21. **In the menu of a put-off task on its day** the Section page marks nothing as current.
22. **backend:** The marker's setting is `decideLaterMarker`, last of the markers. An interval beyond a safe integer or with leading zeros stays text.
23. **backend:** The two predicates live in `core/domain/wholeTask.ts` and run before every other normalization rule, in every list, Done included.
24. **backend:** `tasks.decideLater(keys, date | null)`, null = Automatically. One draw per key, taken before the write. A date before tomorrow or a task that cannot be put off writes nothing, without an error.
25. **backend:** `setRepeat(null)` does not end the state: there is no rule to lose. Any rule set does.
26. **backend:** «Repeat removed» is derived from the document before and after any write, not from the drop alone: `TaskService.onNotice(listener)` in the plugin, `notice` in the door's answer. The answers of `drop` and `nest` keep their shape.
27. **backend:** The door takes `random` (numbers in [0, 1)) in its context, for tests; without it, or when used up, the engine's own chance.
28. **backend:** The reserved name is «Decide later» and U+FEFF: trimming and heading parsing strip that mark, so no section can hold it.
29. **backend:** What is addressed to the section goes to the end of the last section the screen shows (a filter included), also when aimed before one of its cards. Moving, renaming or removing the section itself writes nothing.
30. **backend:** `TaskItem.repeatable` is false for a step; the whole task's rule, day and availability are in `TaskItem.whole`.
31. **backend:** For a task put off, the Section page's `choice.current` is the reserved name and no option is checked.
32. **backend:** The legacy `edits` leave Repeat out of a bulk menu as soon as one of the picked is a step.
33. **backend:** Sync conflicts: a marker that differs between two open sides reads as «moved».
34. **backend:** History: the day a task is put off to is not a planned day, and the day it was put off is not carried over; entering and leaving the state are changes of the task.
35. **backend:** Quick entry: Enter after renaming a card in the section opens the next line above the section; a step's line there cannot be outdented into it; a repeat in a draft that ends as a step is ignored.
36. **backend:** Agent: a task's `decideLater` is the interval in days; the day's section carries `decideLater: true`, which tells it from a section Max named the same.
37. **backend:** Agent: `repeat` and `decide-later` named by a step answer about the whole task (`task`, `before`, `after`, `changed`), its title in `effects.wholeTask`; the journal names that task too. `nest` says `effects.repeatRemoved`.
38. **backend:** Agent: in a pack the day of `decide-later` is `to`. Automatic draws anew in each run, so a dry run's day may differ from the real one; the help and the skill say so.
39. **frontend:** The action's icon is a clock, new in `obsidian/ui/shared/icons.ts`: none of the set reads as «later» (the hourglass is Soon, the dots are More). The page's tile has the same one.
40. **frontend:** The page's calendar marks no day as picked, also for a task already put off: a tap always puts off anew.
41. **frontend:** A card held over the section opens its place above the section, where it will land. Held between a put-off task and its steps, or swiped a level in, it goes under that task as a step, as under any task.
42. **frontend:** With several screens open «Repeat removed» shows once, by the first of them.
43. **frontend:** A line turned into a subtask while the Repeat panel is open closes the panel; its rule does not come back when the line is moved out again.
44. **frontend:** A section dragged below everything goes last of the sections, above Decide later. The new section's name field stands there too.
45. **frontend:** The empty state of 15 is the list's own: nothing on an unfiltered day, the «No tasks» plate under a filter.
46. **backend:** `🤔` without a number ends no project name: the name stops at `🤔 N` only where that is a field (a positive whole number of at most 15 digits, then the end, another field or a tag). The marker written several times on one line is one field, the last.
47. **backend:** `🤔 N` typed in the plugin as a title stays the title. The other markers give no usable precedent: the plugin's field checks none of them, so a typed `📅 2026-12-30` becomes the date and a typed `📁` is erased. This corrects 19, whose refusal exists only in the agent's program. A line is written with an invisible variation selector (U+FE0F) after such a `🤔`, in the one place that writes lines, so it looks as typed, puts nothing off and loses nothing.

## Build order

Backend, each a commit: (1) the line, the marker setting, the old-reader test; (2) the two predicates before
`recurClosed`, copies from top-level tasks only; (3) the placing decorator, `decideLater`, the randomness port,
`setRepeat` to the parent, nesting with the notice; (4) `TaskItem` fields, `columnView`/`columnGroups`, the reserved
group, end of list in the quick entry; (5) the action table, the page model, sync conflicts, history; (6) the agent
program, the skills, both bundles, `npm run test:apple`.

Frontend-obsidian, after the backend: (7) the adapters: the section, drag, the entry field; (8) the Decide later page,
Repeat on a step, the notice; (9) the setting, the stand case, e2e, `docs/plugin/`, the by-eye pass.

Then the reviewer over the whole diff against this spec.
