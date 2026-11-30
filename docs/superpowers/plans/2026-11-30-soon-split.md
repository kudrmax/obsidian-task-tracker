# Plan: Soon in two

Spec: `docs/superpowers/specs/2026-11-30-soon-split-design.md`. Integration branch `claude/project-thread-fa42mt`
(worktree `.worktrees/soon-split`). Every step ends green (`npm test`, `npm run build`, and for Swift
`npm run test:apple`), committed in small slices, never hours uncommitted.

## Rules every step keeps

- Split off is today's product byte for byte: every existing test passes unchanged, except tests that pin `###` as the
  section level, which move to `####` and nothing else.
- The guarded tests (`swipeLanding.test.ts`, `RibbonPagingTests`, `RibbonColumnsTests`, `e7-calendar-drop-flight`) are
  not edited; split-on behaviour gets new tests beside them.
- The UI decides nothing: no frontend lists columns, stops, stages or names of its own.
- Decisions taken on the way go into the spec's «Decisions».

## Steps

1. **Backend** (`backend`, in `.worktrees/soon-split`).
   1. File: sections at `####`; Soon parts at `###` under `## Soon`, read and written per the spec; `###` elsewhere is
      text. Tests for every rule of «The file».
   2. Settings: `soonSplit`, `sections.soonFar`, `sections.soonNear`, the settings service and form.
   3. Lists: `soonFar`/`soonNear` through the column, drop, landing, entry place, capture, stage and search unions;
      moves between parts; where the plugin writes a dated or repeated task.
   4. Screen model: strip, stops, `SHOWN_LISTS`, `ROW_LISTS`, view layout and all-columns widths for three or four
      lists; `listName` for every list and the wheel's words.
   5. Door (`docs/door.md`), phone build, agent program and skill.
2. **Frontends at once**, each in its own worktree from the backend's branch:
   - `frontend-obsidian` (`.worktrees/soon-split-obsidian`): the engine's ribbon, wheel, columns, drop targets, all
     columns view, settings tab, By project, styles tokens, `docs/plugin/`, e2e scenarios for split on (desktop and
     phone, dark and light), checked in a test Obsidian.
   - `frontend-swift` (`.worktrees/soon-split-swift`): tab bar, ribbon and paging over the core's stops, columns, drops,
     settings page, By project; tests; checked on a simulator taken with `ios-sim`.
3. **Review** (`reviewer`): all diffs against the spec; findings back to their side.
4. **QA like Max**: a fresh agent on a copy of Max's real tasks file (migrated as in step 6), split on and off, every
   gesture and transition on the phone view and the Mac window, light and dark; told to break it.
5. **Merge**: `origin/master` into the branch, all green, then the main clone: `pull --ff-only`, `merge --no-ff`,
   `push origin master`.
6. **Release and Max's file**: `npm run release`, BRAT update, then Max's `TODOs Tasks.md` moved by hand once (a copy
   kept in the scratchpad first): every `###` → `####`; under `## Soon` a `### This week` holding the tasks above
   `Not processed` (dated ones too) and a `### This month` holding `#### Not processed` and
   `#### Нельзя просто взять и сделать`; `soonSplit` switched on in the plugin's settings. Then the iPhone installer.
