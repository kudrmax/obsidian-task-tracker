# Soon in two: «This month» and «This week»

Status: asked by Max on 2026-11-30 («Пиши спеку, план и делай, без вопросов»). Plugin (phone and Mac) and the iPhone
app, from the core once.

## Why

Max dumps tasks from Today into Soon and they never come back: in November 51 moves Today → undated Soon, 8 back to
Today, 5 done; 20 of the 28 Soon tasks lay there a week and more. He does not send them on to Backlog either, because
Backlog is a heap (0 → 40 tasks in a month, 7 came out). He already split Soon by hand: a short top for the coming days
and a `### Not processed` section of 19 thoughts below it. The missing step is a layer between «this week» and
«someday», so throwing a task out of Today is safe.

Max keeps his words Inbox, Backlog, Soon, Today as the concepts; what the screen calls each column is a setting.

## What Max sees

1. **A setting splits Soon in one or two columns.** Settings → Section headings: a switch **Split Soon** (off by
   default) and, under it, the two part names, **This month** and **This week** by default. Off: everything is exactly
   as today. On: the Soon column becomes two columns side by side, This month on the left, This week on the right
   (further from today is further left, as the ribbon reads from Inbox to the calendar).
2. **Every column's name is a setting.** The same Section headings page names Inbox, Now, Soon, Backlog, Done and the
   two Soon parts. Each name is used everywhere that place is named on screen: its column header, the wheel, the iPhone
   tab bar, the place tiles of the menu and the quick entry, the By project stage marks and headers, search groups. The
   day column keeps its day names (Today, Tomorrow, Mon 1). The names are also the file's headings (below), as today.
3. **The ribbon, split on.** Two Columns (phone «Columns») shows two neighbouring columns of
   `[Inbox/Backlog] [This month] [This week] [day list] [timeline]`, four positions: Inbox–This month,
   This month–This week, This week–day, day–timeline. One swipe moves one position, never two. Every list position splits
   the screen in half; the divider sets the day list against the calendar only at day–timeline. The wheel has one icon
   more (This month and This week each have their own). The iPhone tab bar has the same places.
4. **All columns (Mac), split on.** Inbox/Backlog, This month, This week, the day list and the timeline side by side,
   four lists of one width, the divider between the day list and the timeline moving all four; in the middle all five
   columns are equal. Nothing overflows a 1280-pt window: each list keeps at least its minimum width; a window too narrow
   for four lists of the minimum plus the timeline's minimum shrinks the timeline first, never cuts a list.
5. **Moving.** Every place where Soon is a target offers both parts when split: drag to either column or its header,
   the menu's place tiles (Inbox, Backlog, This month, This week, Today), the quick entry's place tiles, the phone
   capture's place list. Dragging between This month and This week moves the line between the two parts, keeping its
   date, section and fields. The menu action that today sends a task «to Soon» sends it to This week.
6. **Dated tasks** stay where Max sees them today: only in their day's column, never in either Soon column. When the
   plugin itself dates a task into Soon (Tomorrow, Pick a date, a drop on another day, the copy of a repeat) the line goes
   to This week, unless the task is already in This month (then it stays). When the day comes the task goes to Today as
   now.
7. **Sections** work inside each part as they do in any list (add, rename, move, the «No section» head); a section of
   This month and one of This week with the same name are linked to Now's like any same-named sections.
8. **By project** shows the stages Inbox, Backlog, This month, This week, Today, Done when split, each with its mark.
9. **The agent program** (`obsidian-task-calendar`) answers `soon` with both parts in their names and gives every Soon
   task its part; its help and skill say so.

Split off is today's product byte for byte; the guarded behaviours (one swipe one place, Inbox and Soon halves) hold
for every position, split or not.

## The file

Levels: `##` places, `###` the Soon parts, `####` the sections Max makes. Sections move from `###` to `####` in every
place, split or not.

```markdown
## Now
- [ ] Task
#### Evening
- [ ] Call mom

## Soon
### This week
- [ ] Reply to Vanya
#### Evening
- [ ] Gym 📅 2026-12-02
### This month
- [ ] Start the blog
#### Not processed
- [ ] Think about events

## Backlog
```

- The two part headings are the setting's names, matched like place names. Their order in the file is free; the plugin
  writes a missing one at the end of `## Soon`.
- Split on: tasks under `## Soon` above the first part heading belong to This week; the plugin never writes there.
  A `###` under Soon that is not a part name is not a heading the plugin knows: its line is kept as text and its tasks
  belong to the part above it (This week if none).
- Split off: `###` part headings under Soon are kept as text, every Soon task belongs to Soon, wherever it lies.
- `###` under any other place is kept as text; its tasks belong to the place, without a section.
- **No automatic migration.** An old file's `###` sections read as described above (text, no section). Max's file is
  moved once by hand: `###` → `####`, then the parts written (see the plan).
- Projects (`## Projects`) keep their list; nothing there changes.

## The core (what the frontends get)

The UI decides nothing; every list of columns, stops, stages, tiles and names below comes ready from the core.

- `settings.ts`: `sections` gains the two part names (`soonFar`, `soonNear`; defaults This month, This week) and a
  switch `soonSplit` (default false).
- A Soon part is a list of its own wherever a list is named: `soonFar` and `soonNear` join `inbox`, `backlog`, `soon`,
  `now`, `done` in the column, drop, landing, entry place, capture and stage unions. Split off, only `soon` is offered;
  split on, only the two parts (never `soon`). Which of them exist is decided once in the core and read by everyone
  (the ribbon's strip and stops, `SHOWN_LISTS`, `ROW_LISTS`, the view layout's columns, the place tiles, the stages).
- `listName` names every list from the settings; the wheel's and tab bar's words come from it too (no hard-coded
  «Inbox / Soon / Now» in a frontend).
- The view layout and the all-columns widths count the lists they get (three or four), never a fixed 3.
- `swipeLanding` stays as it is; the ribbon paging works on however many stops the core gives.
- The door only adds; old calls keep answering for split off. `docs/door.md` gets every new call.

## Not now

- Automatic return of snoozed tasks (dates on «Today → Soon»): a separate feature (Max, 2026-11-30).
- More than two Soon parts.
- A weekly review prompt that moves This month into This week.

## Decisions

(Agents add here what they decided, numbered, with who decided.)

1. backend: The parts are lists of their own in the core: `soonFar` (This month) and `soonNear` (This week) join
   `SectionKey`, `GroupedList`, `EndList`, `DropColumn`, `LandingColumn`, `Placement`, `TaskPlace`, `ProjectsStage`,
   `FunnelPlace` and `LayoutColumnId`. While split, `soon` is the lines between `## Soon` and the first part heading.
2. backend: The tasks above both part headings belong to This week (spec) and the rules move them there on the next read,
   each into This week's section of its own section's name (made as a section for Now is made), the rest to the start of
   This week's No section, in their order. The plugin keeps nothing above the parts.
3. backend: A missing part heading is written after Soon's last filled line, This week first, then This month (the
   spec's example order). Only the first `###` of each part's name counts; a second one is text.
4. backend: Split off answers byte for byte as before: a part's key shows in an answer only while split
   (`ScreenView.soonFar`/`soonNear`, `sections`, `offer.lists`, `ViewChoice.plates`, the assistant's lists, search
   groups; types `PerList`, `PerColumn`, `PerSection`). `ScreenView.titleDrops` alone has every column's always, a part's
   being Soon's while whole, so a frontend can index any column.
5. backend: `"soon"` handed in while split means This week; a part handed in while whole means Soon (placements,
   capture, a saved place, a column).
6. backend: Where the plugin dates a task into Soon it goes to This week unless it lies in This month: Tomorrow, Pick a
   date, a drop on another day, a timed task leaving today, «to Soon» from today, a new task of a later day, Inbox's or
   Backlog's task given a date, a repeat's copy (in This month's section of the same name for a This month task).
7. backend: A later day's column shows This week's sections; a This month task dated that day leads its No section (as
   Now's tasks lead a later day's No section), and a section made there is This week's.
8. backend: The funnel model is a service answer, `TaskService.funnel()` (door `tasks.funnel`), not a field of
   `ViewChoice`, so no existing answer changes. Each wheel icon has a stable glyph key (`inbox`, `soon`, `soonFar`,
   `soonNear`, `now`, `calendar`), the glyph is the frontend's; names are the settings', the calendar's word
   («Calendar») the core's. Today and the day names stay the day's own.
9. backend: Order of the parts: far then near wherever lists stand left to right or in the funnel's order (strip, stops,
   wheel, place tiles, rows, search groups, By project's stages and ranks). The phone's capture list keeps its own order
   with This week next to Now: Inbox, Now, This week, This month, Backlog.
10. backend: All columns' widths count the lists the layout has (`n` = 3 or 4): a list `share·room/(1+(n−1)·share)`, the
    middle share all `n+1` columns equal; each list keeps its least width, the timeline shrinks first down to 0, never
    below.
11. backend: By project ranks a dated Soon card with This week (and with Soon while whole, as before), This month before
    it.
12. backend: The agent program: `soon` answers `parts` (`[{ name, sections }]`, This month first) instead of `sections`
    while split; every task lying in a part has `part` (its name), a dated one too; `place` stays `soon` (or its day).
13. backend: `soonSplit` is a top-level shared setting (`FileFormatSettings`), the part names live in `sections`;
    data.json writes them after the keys it had (the parts at the end of `sections`, `soonSplit` after `assistant`).
    Changing the switch redraws (`ShownChange.tasks` and `drawn`).
14. backend: Sections moved from `###` to `####` everywhere, Soon whole too, as the spec says; the stand's mock file
    (`obsidian/stand/mockData.ts`, `standSource.ts`) and the e2e oracle (`tests/e2e/lib/oracle.mjs`) were moved the same
    way so they keep reading sections. No other frontend file reads the level.
15. obsidian: The engine's ribbon is one `Strip` (`obsidian/ui/engine/layout/columns.ts`) built from the core's
    `FunnelModel` (strip, stops, `halves`): the columns, the rules between them, every stop's place, the day list's width
    from the last stop of halves to the calendar, the keys' steps, the wheel's last place. The store keeps `funnel` and
    `strip` and reads them again with the view (`ShownChange.drawn`). Soon whole's strip is kept only as `WHOLE`, which
    the guarded tests of «one swipe, one place» and «halves» read through the old free functions; the screen never draws it.
16. obsidian: Split Soon turned while the screen is open: the ribbon stands at once, without a glide, at the place that
    stands for the one it stood at (Soon ↔ This week, read as the core's `funnelPlaceShowing` of the list of the same
    name); Inbox, the calendar and the day stay. A stop of the other Soon set from outside maps the same way. The
    frontend needs nothing new from the door for it.
17. obsidian (changed by the lead, from the Swift frontend: two hourglass halves were indistinguishable at icon size):
    the parts' glyphs are the same in both frontends, This month a calendar (SF `calendar`), This week an hourglass (SF
    `hourglass`), on the wheel, the place tiles of the menu and the quick entry and By project's stage marks. In the
    plugin This month is a month's page, its top filled and its days as dots (as SF `calendar` draws it; QA found the outline with dots alone too close to the Date tile's plain calendar on the Mac), so it stays apart from the
    wheel's plain calendar of the day's timeline and the Date tile; This week is Soon's own hourglass.
18. obsidian: The Split Soon switch stands on More → Tasks file under Section headings, after the five names; the two
    part names show under it only while it is on («Heading text after ###.»).
19. obsidian: The folder button's room at the left edge (`--tc-lead`) follows the strip column by its index
    (`--tc-strip-col`), so the parts' columns make it as Soon's did; All columns keeps it on Inbox.
20. obsidian: The stand has the step «Soon in two: This month and This week» (a file with both parts, sections in both,
    a dated task in This week) and the commands Split Soon on/off; the e2e page and `__tcStand.setSoonSplit(on)` use them.
21. obsidian: The place tiles (the menu's Pick a date and the quick entry's place) stay one row while the lists are Soon
    whole's four; Soon split's five go in rows of three as the levels' tiles do (five: three and two; with the quick
    entry's Date six: three and three). In one row of five on the phone «This month» was drawn at 9 px and «Backlog» at
    7.5 px; in rows each name is whole at or near the tile's own size.
22. obsidian: All columns with four lists in a narrow Mac window (700 pt: lists of 118) drew the day's title under its
    right arrow: the arrows' row kept the ribbon's padding while the column's head had All columns' own, and the title,
    a flex box, never cut with «…». The day's arrows take the head's padding in All columns, the title stops before the
    right arrow and ends in «…» when it is too long (no change where it fits).
23. swift: The app draws the core's `FunnelModel` (`tasks.funnel`, `FunnelModel` in `apple/Core`): the tab bar's tabs are
    its `places`, named by its `names`; the ribbon's columns are its strip left of the day; `RibbonColumns` counts the
    stops that halve the screen (`lists`, two with Soon whole, so split off keeps its old widths), the places standing at
    the ribbon's stops in the core's order. The calendar's tab keeps the word Today with the sun, as before: the place
    opens on today's list; the core's «Calendar» is the plugin wheel's last icon, which the app has no tab for.
24. swift: The parts' tab glyphs are This month `calendar` (the month's grid) and This week `hourglass` (Soon's own, the
    Soon close at hand); Soon whole keeps `hourglass`. Tried first as decision 17 says (`hourglass.tophalf.filled` and
    `hourglass.bottomhalf.filled`): at the tab bar's size the two read as the same hourglass, and split the tabs show
    glyphs alone (25), so the pair must differ at a glance. The lead chose this pair for both frontends (17).
25. swift: Split, the four places' names (two words each) don't fit their tabs: iOS 26's bar runs a title under its
    neighbour (the selected pill showed a piece of «This month» in Inbox's). Then the bar shows the glyphs alone, each
    named to VoiceOver; whenever every name fits (Soon whole, or short part names), titles as before. The bar is made
    anew when its places or names change (the system reads a tab's look once).
26. swift: New Task's list chooser stays the segmented control while every name fits; with five lists (Soon split) it is
    a List row with a menu, like the Project row under it, never a name cut short.
27. swift: Settings → Sections: the Split Soon switch in its own group after Lists, the two part names under it only
    while it is on, rows labelled This month and This week as the plugin's settings label them. Every list's name stays
    editable under Lists.
28. swift: Split Soon switched while the board is open: the read after Settings closes brings the other places; a place
    the screen stood at that is gone is the core's `tasks.firstPlace` (the other Soon read as the one it stands for), and
    the ribbon stands there at once, without a glide.
29. swift: By project's stage marks are read out to VoiceOver with the lists' names from the settings (`FunnelModel.names`),
    the parts' too, never fixed words.
30. backend: A Soon part renamed in the settings (`setSection("soonFar" | "soonNear", name)`) renames its `###` heading
    under `## Soon` in the tasks file before the setting changes, so its tasks never move; whole Soon too (its part
    headings are text then, renamed all the same, so switching on later finds them). The name is trimmed; a blank or
    the same one writes nothing. The rename is no step of undo: undo can't take the setting back, and a heading
    undone alone would scramble the parts. The plugin gets the settings service from the core (`Core.settings`,
    wired to the tasks file); the door renames in the same call and answers both `settings` and `tasks`.
31. backend: Renaming a `##` list (Inbox, Now, Soon, Backlog, Done) stays as it was: the file is not touched, the old
    heading reads as no list (its tasks are off the screens until renamed back), the next read writes an empty
    `## <new name>` at the file's end, and tasks written meanwhile land there. Nothing moves between lists; it is a
    separate defect for Max to decide, not this feature's. (Changed 2026-12-24: a `##` list's heading is renamed as a
    part's is, unless the file has a heading of the new name; its name is trimmed, a blank one and `Projects` refused.)
32. backend: Split Soon switched on over a Soon without part headings writes nothing at once; every Soon task reads as
    This week's, and the next write to the file puts both headings at Soon's end and moves the tasks under This week
    (`####` sections by name; an old `###` line stays as text). Switched off, nothing moves. Contract and door say so.
33. backend: `DayService.funnelPlaceShowing(column, spot)` and `DayService.viewEntryLists(mode, spot)` (door `days.*`)
    read Soon whole or split from the settings, as `stepFunnel` does; the frontends call them instead of the pure rules
    with `split` handed in (those keep answering).
34. backend: Soon's undated tasks (`soonWithoutDateView`) and the assistant's Soon column list This month before This
    week (Decision 9).
35. backend: The plus opens its field at the end of the day's list while the window shows it, else of the window's left
    list (the first list shown), else of Inbox: Inbox–Soon and Inbox–This month open Inbox, This month–This week opens
    This month, Soon–the day and This week–the day open the day's list, as Soon–the day does today. A frontend hands the
    quick entry the shown lists from `days.viewEntryLists`, so the split stops count.
36. backend: A list's name is refused when it is a part's and blank (a `##` list's blank name stays written as typed, as
    its test pins), or when another list or part already has it, trimmed and case aside,
    `##` lists and parts alike, the parts' names counted while Soon is whole too: `setSection` writes nothing (no setting,
    no heading renamed), and `SettingsService.refusedSectionName(key, name)` (door `settings.refusedSectionName`) says
    why, with the words the tab shows. A `##` name otherwise stays saved as typed; a part's is trimmed (Decision 30).
37. obsidian: Every list's and part's name on the settings page is written when typed (Enter or leaving the field), never
    at each key: a part's write renames its `###` heading in the tasks file (Decision 30), and a name typed letter by
    letter passed through other lists' names. Before writing, the tab asks `refusedSectionName` (Decision 36); a refused
    name writes nothing, its words stand under the field in Obsidian's error style, and the field shows the old name
    again.
38. obsidian: All columns in a narrow Mac window: while a list's column is 160 px or narrower its title, the day's between
    its arrows and Backlog's step down to 15 px (`--tc-font-title-narrow`, a container query on the list's column), so «This
    month» and «Today» stay whole at 700 px with Soon split; past that they end in «…». A section's name keeps the
    design's fade at the card's end, as a card's title does, not «…».
39. swift: The app's Pick a Date sheet carries the core's place tiles (`TaskMenuModel.places`) above the calendar, as the
    plugin's Pick a date does: glass buttons with the list's glyph over its name from the settings, the list the tasks
    are in filled; four in one row (Soon whole), five in rows of three (decision 21). A tap is `tasks.sendTo`. The
    glyphs come from one place in the app (`ListGlyph`) for the tab bar, the tiles and By project's marks.
40. swift: A list's or part's name in the app's Settings is written when committed (Return, or the field left), never
    per letter; a name `settings.refusedSectionName` refuses is not written, the field goes back to the name saved and
    says the core's `words` under it in red footnote type, until the field is typed in again.
41. swift: The ribbon's own moves (a tab, the ribbon settling on a place) have one owner, the scroll view's own animation
    (`RibbonHeading` in `apple/Core`): a touch that stops one ends it, so nothing it headed for outlives it. Before, a
    swipe that stopped a tab's glide left a SwiftUI settle animation and the tab's target alive, and the next tab tap
    did nothing or stopped a place short (QA, 3 of 5).
42. backend: A This month task dropped on a later day's list (any of its sections, or a new section made there) keeps its
    place and section in This month and only takes that day, as Tomorrow and Pick a date do (Decision 6); a This week
    task, or one from elsewhere, goes into the day's section as before. Its drop preview and landing say the same.
43. obsidian: The place tiles' names (the menu's Pick a date, the quick entry's place) break between their words before
    they would be drawn smaller, so every name in the rows stands at the tile's own 13 px: on the phone «This month»
    goes on two lines in its 67 px tile instead of 11.5 px on one. The icon stays where a one-line tile centres it and a
    row grows to its tallest tile; a single word too long for its tile still steps down as before, never cut.
