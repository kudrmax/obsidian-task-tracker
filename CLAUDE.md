# Task Calendar

## One repository, one core, several frontends

This repository holds the whole product, one core and its frontends:

- `core/` — the core, TypeScript: `domain`, `application`, `settings.ts`, and `phone/main.ts`, the door the Apple apps call. `core/build.mjs` builds it into `core/task-calendar-phone.js` (committed; `tests/phone/build.test.ts` keeps it the build of the current source).
- `obsidian/` — the Obsidian frontend: `ui`, `infrastructure` (vault, Google, the work file), `main.ts`, `compose.ts`. esbuild bundles it with the core into `main.js`.
- `apple/` — the Swift frontends: the iPhone app today, a Mac app later. They run `core/task-calendar-phone.js` in JavaScriptCore through `apple/Core`.
- `agent/` — `obsidian-task-calendar`, the agents' command line program (Node): argv in, the core's answers out as JSON, in product words; it reads the tasks as the screen shows them and writes them only through the core's own writes (spec: `docs/superpowers/specs/2026-12-06-jarvis.md`). `agent/build.mjs` builds the committed `agent/obsidian-task-calendar.mjs`; `npm run release` copies it with the agents' skills into the vault (`scripts/in-vault.mjs`), so an agent that sees only the vault (Cowork) has them, and Sync carries them to every Mac; the program reads the vault it sits in. It has no screen, so no visual check; its answers are checked against the plugin's screen (`tests/agent/`). Spec: `docs/superpowers/specs/2026-11-18-agent-cli-design.md`.
- `skills/tasks/` — the agents' skills over the tasks (`obsidian-task-calendar`, `jarvis`, `jarvis-feedback`, `work-on-task-with-agent`, `do-tasks`, `unstick-tasks`, `task-conflicts`, the map `using-tasks`, and `writing-tasks-skills`, how a skill here is changed), one Claude Code plugin named `tasks` (`.claude-plugin/plugin.json`), as superpowers is one. The release lays the folder into `~/Obsidian/.claude/skills/tasks/`, the program into its `skills/obsidian-task-calendar/`; Claude Code loads it in place as a skills-directory plugin, so the skills read `tasks:<skill>` and an edit needs no install, and Codex finds them through the vault's `.agents/skills`. Skills are edited here, never in the vault: the next release writes over the vault's copy.
- The root holds what Obsidian and BRAT take from a plugin's repository: `manifest.json`, `versions.json`, `styles.css`, the built `main.js`, `README.md`. `tests/` covers the core and the Obsidian frontend.

The core is one code, never a copy or a port. A rule a Swift frontend needs is added to the core and asked for through the door (`docs/door.md`), never written again in Swift. The apps are installed from Xcode, never as GitHub releases of this repository: BRAT takes the highest release as the plugin's. `kudrmax/task-calendar-ios` is the apps' old repository: emptied, its README points here.

## Size the task first

Before anything else, decide which of two kinds the task is. Max counts time and tokens: the full cycle on a small change is a defect.

- **Simple** (the default): a small UI fix, a bug whose cause is known, a rename or a removal, a behaviour Max has already decided. One session does it all in one branch: no subagents, no spec, no separate review, no full e2e run. Run only the unit tests of what changed, and at most one short look in the test Obsidian at the changed thing (one platform and theme unless the change is platform- or theme-specific). Then merge, release, install.
- **Full cycle**: a new feature with design decisions still open. Only then the spec, the agents («Agents» below), the reviewer, the full e2e run and the by-eye pass on both platforms and themes.

When unsure, it is simple. Max's «баг» / «заведи баг» means file an issue (below) and stop: no code until he says to take it.

## Questions to Max

Only product questions, as a short numbered list or table he answers by number («1а 2б»).

## The screen is decided

`docs/design/README.md` and the boards in `docs/design/canvas/` are the approved design; `docs/superpowers/specs/2026-10-30-task-calendar-design.md` is the spec behind them. Where they disagree, the design wins. The main screen is transferred **pixel for pixel** (every size, colour, radius, font, mask and shadow from `canvas/Screen.dc.html`), except Obsidian's own chrome. A screen the design doesn't show is built only as `docs/design/README.md`'s last section says, and gets designed before it is polished.

## Both platforms

The plugin is used every day on the phone (iOS) and on the desktop (macOS). Every screen, gesture and control must work and look designed on both: a board for each platform where they differ, and, for a full-cycle feature, a visual check of both in the test Obsidian (phone view and a desktop window, light and dark) before its release. A simple task gets only the short check of «Size the task first».

## Documentation

`docs/plugin/` is the plugin's user documentation, in Russian: `README.md` is the core (how the tool is built, part by part in product words, and how a day goes with it; an agent helping Max plan reads it to know the tool), the inner pages hold the file format, the screen, the actions, calendars, settings, how an agent edits the tasks file, and what Max sets up by hand (Scriptable, Shortcuts, Google) and how to check it. Not the spec and not the design. To learn how the plugin behaves, read these pages, not the code. A change to behaviour a user sees or to anything set up by hand (steps, names, buttons, files) updates these pages in the same branch.

## Layers

`core/domain` (pure: the file, the tasks, the rules), `core/application` (`contracts.ts` is the API the UI talks to; services), `obsidian/infrastructure` (vault, Google, the work file), `obsidian/ui` (the view). `ui` imports `application` only, never `domain` internals or `infrastructure`. `core/settings.ts` and `core/application/contracts.ts` are shared contracts: change them only with the whole team, never in a side branch alone.

**The UI decides nothing.** The Swift frontends in `apple/` use the same core. Everything it would have to repeat lives in `application`: what is offered and what is disabled, what a tap writes, defaults, where a new task goes, what counts as the same, empty or overdue. The UI gets the decision ready (a field in `TaskItem.can`, a service method, a ready menu model) and only draws and turns gestures into minutes and places. The test: if the Swift version would have to write this line, it doesn't belong here.

`domain` and `application` are pure: no host globals (`window`, `document`, `setTimeout`, `localStorage`…), they get the clock and timers through ports. `core/phone` is the Apple apps' door, `globalThis.TaskCalendarPhone`: its functions keep their names, arguments and results (adding is fine), the app calls them. `tests/architecture.test.ts` guards the imports, the host globals (`core/tsconfig.json`) and what `contracts.ts` re-exports; `tests/uiDecides.test.ts` trips on task fields compared in `obsidian/ui`. Don't loosen them or raise a baseline: move the decision into `application`.

## The engine (the screen being rebuilt)

The plugin's screen is being rebuilt on the standard stack (React, Zustand, Motion, @use-gesture, dnd-kit) as the engine, `obsidian/ui/engine/`. Its spec is `docs/superpowers/specs/2026-11-18-ui-engine.md`: the Principles and the owners table are binding (one owner per concern, a second path is a defect); its «Decisions» record what was decided. The run to the release follows `docs/superpowers/plans/2026-11-21-to-release.md` (integration branch `ui-engine`, master merged at the start of every step); read its «rules every step keeps» first. The engine imports nothing from `core/`: it gets everything through its port (`engine/port.ts`).

- **The plugin's screen is the engine.** `obsidian/host/` assembles it once (`ScreenHost`, `ScreenMounts` — the only way to mount `TaskScreen`; the leaf, a project note's block, pop-outs); each screen gets its own `CorePort` (`obsidian/adapters/`, the port over the core's services, deciding nothing) in its own project context. `obsidian/ui/` holds only the engine plus `shared/` (design, icons, the embedded editor — the only thing the engine may take from outside itself), `paint/` and `settings/`.
- **The stand**, `obsidian/stand/`: a plugin of its own (id `task-calendar-stand`) running the same engine and `CorePort` over an in-memory tasks file with every case (`obsidian/memoryCore.ts`). `npm run build:stand` builds it into `build/stand/` (and a whole vault in `build/stand-vault/`), never the root `main.js`. It runs only in the test Obsidian, never in `~/Obsidian`; Max's own stand gets the built files only.
- **The trackpad module**, `native/trackpad/` (Decision 126, the one named exception to «standard, never invented»): a macOS N-API module reading the trackpad's own touch and lift. `npm run build:trackpad` rebuilds the committed universal `trackpad.node` and its source hash; `tests/infrastructure/trackpad.test.ts` fails when `addon.m` changed without a rebuild.
- **The trackpad's self-test**, `native/trackpad-selftest/` (Decision 194): real macOS scroll events with the trackpad's phases (touch, lift, momentum), played into a test Obsidian's own window, so the module above hears them as fingers and the ribbon's trackpad path is checked end to end. Start a test Obsidian of your own (`open -n -g -a Obsidian --args --user-data-dir=<scratch>/obsidian-user --remote-debugging-port=<port>`, the branch's `main.js` in its scratch vault, a tasks file with a long Soon; the places are read from the screen, Split Soon on or off), then `npm run trackpad-selftest -- --port <port> [gesture ...]`: it refuses `~/Obsidian` and Obsidian's own profile, loads the module into that Obsidian's main process, opens Task Calendar and plays fling-left, fling-right, fling-left-lists, fling-right-lists (across the Soon parts when Split Soon is on), hold-and-lift, catch, slow-drag, day-turn, day-back, vertical-then-horizontal and horizontal-then-vertical, each checked against the ribbon's rules (exit 1 on a failure; `--json <file>` keeps every frame, signal and wheel event). It never takes the focus and nothing outside that window sees the events; a window covered by others scrolls no list (the browser's scrolling needs it drawn), so the axis checks read whether the ribbon kept the wheel events, not the list's scroll. `npm run build:trackpad-selftest` rebuilds the committed universal `selftest.node`; `tests/infrastructure/trackpadSelftest.test.ts` fails when `selftest.m` changed without a rebuild.
- The end-to-end checks run the engine in Chromium: `npx playwright test` (`tests/e2e/`, every scenario on the desktop and the phone, dark and light, Max's recordings replayed).

## One design system

- `styles.css`: the `body { … }` block at the top holds every token (`--tc-…`): colours, radii, sizes, type, spacing, motion. Component rules only read `var(--tc-…)`. `tests/styles.test.ts` fails on a bare number, colour or radius in a rule, on an unused or undefined token, and on `DESIGN` in `obsidian/ui/shared/design.ts` disagreeing with the CSS. Don't loosen it: move the value into a token.
- Colours are the design's (explicit), not Obsidian's theme, except the light accent (`--interactive-accent`) and the ground: `--tc-bg` is the theme's `--background-primary` (black on the phone, grey on the desktop), and a plain card and the switch's track are that ground lifted towards the text (`color-mix`), so they stand out on either. The theme follows Obsidian's: the `body.theme-light { … }` block right after the tokens overrides the colours with the light values of the board «Палитра»; it defines no new names. Event colours are computed per theme by the core (`core/application/paints.ts`, `eventColors`).

## Trying a build

Never in `~/Obsidian`: it is production and syncs to the phone. A separate Obsidian with a scratch vault and its own profile: `open -n -a Obsidian --args --user-data-dir=<scratch>/obsidian-user --remote-debugging-port=9333`, the vault registered in that profile's `obsidian.json`, the branch build in `.obsidian/plugins/task-calendar/`. One such instance is usually already running on port 9333 (`ps aux | grep remote-debugging-port`): reuse it. Phone view: window 390×844, then `app.emulateMobile(true)` over the debugging port; screenshots through CDP (`Page.captureScreenshot`). A page in a browser is not a check: it runs the code outside Obsidian.

## Releasing

Per `~/.claude/CLAUDE.md`, «Свои плагины Obsidian». Version in `manifest.json`, `package.json`, `versions.json`. BRAT: `kudrmax/obsidian-task-tracker`, plugin id `task-calendar`.

**A release is made only by `npm run release -- "<notes>"`, in the main clone on master.** Never `gh release create` or `gh release upload` by hand, never a `main.js` built anywhere else. A release's `main.js` is not in git: `gh` uploads whatever file lies in the folder, so a failed build silently ships an old one (0.4.133 and 0.4.137 went out with a `main.js` from before the 📌 marker, and it spoiled task lines in Max's file). The script stops on anything wrong: not master, uncommitted changes, master behind origin, versions that disagree, a failing test or build, a `main.js` whose first line isn't `// task-calendar <version>` or that is older than the last commit, and assets on GitHub that differ from the local build. Never filter the output of a build or a test (`| grep error` hid «tsc: command not found»), and check a build by a mark of the new code, never by comparing two copies of the same file. A stopped release is fixed at its cause, never walked around.

**BRAT's update-all is forbidden, always** (the command «Check for updates to all beta plugins and UPDATE», `checkForUpdatesAndUpdate`, the Advanced URI to it, BRAT's update at startup): it updates every plugin of Max's and runs into GitHub's API limit. Max banned it twice (2026-11-30, 2026-12-10). `.claude/hooks/no-brat-update-all.sh` refuses such a command.

Installing the release on the Mac is a must, not a try, touches this plugin only, and has one way: `npm run install-mac`, which `npm run release` runs at its end. It updates `kudrmax/obsidian-task-tracker` alone through BRAT (`betaPlugins.updatePlugin` over the `obsidian` CLI) and reloads the plugin; when the CLI can't reach Max's Obsidian it copies this build's `main.js`, `manifest.json`, `styles.css` into `~/Obsidian/.obsidian/plugins/task-calendar/`; then it checks the installed `manifest.json` shows the version and its `main.js` starts with `// task-calendar <version>`. Never install by hand around it. Never restart Max's Obsidian and never close another session's test Obsidian.

## Issues

An issue filed from Max's message carries every screenshot and video he sent with it: an issue without them counts as not filed. They go, as they are, into the private repository `kudrmax/obsidian-task-tracker-media`, one folder per issue (`issue-<N>/`), and the issue gets a comment linking each file (an image as `![name](https://github.com/kudrmax/obsidian-task-tracker-media/blob/main/issue-<N>/<file>?raw=true)`, a video as a link). Never into this public repository, its `issue-attachments` branch or the issue itself: they show Max's own tasks and events. Nor Max's task or event text: the issue describes the bug in general words. Claude Code's guard refuses the push of such files; then Max runs the `git push` himself and the comments follow.

A bug issue gets its priority by the `bug-priority` skill (`[pN]` in the title). The agent closes an issue itself once its fix is on master (`gh issue close <N> --comment "<what, merge commit>"`); never ask Max to close one.

## Files

Delete only with `trash`, never `rm`.

## Branches

`master` is the only long-lived branch; the main clone stays on it. Every piece of work is a branch from a fresh master in its own worktree under `.worktrees/`. Once Max approves: merge `origin/master` into the branch and run the tests there; then, in the main clone, `git pull --ff-only`, `git merge --no-ff <branch>` and `git push origin master` at once, then the release. No PRs. (`mvp` was removed on 2026-11-05: it only mirrored master.)

## Agents

Only a full-cycle task («Size the task first») uses them; a simple task never does. A full-cycle feature that touches more than one layer is built by the project's agents in `.claude/agents/`, the session Max talks to leads them:

- `backend`: `core/`, the contracts and the door, and the `agent/` program.
- `frontend-obsidian`: `obsidian/`, `styles.css`, `docs/plugin/`.
- `frontend-swift`: `apple/`, only when Max asked for the app.
- `reviewer`: reads all the diffs against the spec, changes nothing.

The lead writes the feature's spec in `docs/superpowers/specs/` (what Max sees, what the contract gives), then runs `backend` in its own worktree; once its contract is in, `frontend-obsidian` (and `frontend-swift`, if Max asked for the app) run at the same time, each in its own worktree from the backend's branch; then `reviewer`. A gap either frontend finds (in the design, the spec or the contract) is decided by that agent, written into the spec's «Decisions» list and named in its report. The spec only records it; carrying it to the other frontend is the lead's job, because the other may be mid-work or already finished:

- The other frontend still running: the lead sends it the decision (`SendMessage`) at once.
- The other frontend finished: the lead continues it (`SendMessage` to the same agent, its context intact) to apply the decision.
- The decision needs the core: the lead continues `backend` first, then both frontends.

The feature is done only when every entry of «Decisions» is in both frontends' last reports and the reviewer found none missing. Technical and small design decisions stay with the agents; only a product question reaches Max, from the lead, in product words. The lead checks every report against the diff, sends the review's findings back to the side that should fix them, and shows Max the result for approval before the merge.

## The Apple apps

Don't touch `apple/` or install the app unless Max asks for it.

`apple/` is an XcodeGen project (`project.yml`; the `.xcodeproj`, the Info.plists and the signing team `App/Config/Team.xcconfig` are not in git). `apple/Core` is a Swift package with the bridge to the core and what only Swift can do (files by bookmark, the repeat plan, the reminder sync); `swift test --package-path apple/Core` (`npm run test:apple`) runs its tests on the Mac against the committed `core/task-calendar-phone.js`, and the release runs them too. Everything the app shows is English, controls are stock iOS 26; Apple's guides and UI kits to design from are in `docs/design/apple.md`. Simulator builds take Xcode 26.3 (`DEVELOPER_DIR=/Applications/Xcode-26.3.0.app/Contents/Developer`) and one of the four simulators from `~/.claude/CLAUDE.md`, taken with `~/.claude/bin/ios-sim take` and given back with `ios-sim release` (one simulator, one agent; all busy — `ios-sim wait`, never a new one).

### Behaviours Max had to ask for twice

A behaviour Max reported broken a second time is guarded by a test that names him in its doc comment, and its rule lives in a tested type, not in a view. Never change such a test or route around its type (an audit, a parity pass, a «fix» that reads the design otherwise): ask Max first. Today:

- One swipe of the lists moves them one place, never two, from the very first swipe after launch: `RibbonPaging` (`apple/Core`) with `RibbonPagingTests`, the core's `rules.swipeLanding` with `tests/application/swipeLanding.test.ts`. Broken on 11-08 by a parity audit that read the plugin as gliding on, and on 11-09 by a ribbon that knew where a swipe started only after its first scroll.
- At Inbox and at Soon the two columns split the screen in half; the divider sets the day list against the calendar at Today only: `RibbonColumns` (`apple/Core`) with `RibbonColumnsTests`, as `docs/plugin/screen.md` says for the plugin. Broken three times by «no column may change its width while the ribbon moves», which made Inbox and Soon take the divider's widths.
- A card let go between the calendar and a list flies into its place's width in one motion, never growing part way and then jumping to full: Decision 121 of `docs/superpowers/specs/2026-11-18-ui-engine.md`, the carried plate's width in `styles.css` (`min(--tc-carried-w, 100%)`), with the e2e scenario `e7-calendar-drop-flight` (the copy's width goes one way, its last frame is the card's box). Reported by Max about five times.

A fix reaches Max only through the installer below; after merging anything for the app, run it, and before reading a recording of Max's, check which master his phone runs.

### Installing on the iPhone

`~/Applications/Install TaskCalendar.app` (Launchpad: «Install TaskCalendar») builds `origin/master` of this repository in Release (the project in `apple/`) and installs it on Max's iPhone over Wi-Fi or a cable, renewing the free 7-day signature. Max starts it with a click; Claude runs it whenever a build should reach the phone:

```bash
"$HOME/Applications/Install TaskCalendar.app/Contents/Resources/install.command"
```

Only what is on `origin/master` gets in: the installer warns about local commits that are not pushed and builds without them. So push master before running it.

### Reading the phone without opening the app

Opening Task Calendar runs a sync, which wipes the evidence of why reminders went wrong: read the phone from the Mac instead. The iPhone must be on a **cable** and unlocked (over Wi-Fi `devicectl` often reports it unavailable).

- The app's saved state (the latest sync): `xcrun devicectl device copy from --device <id from xcrun devicectl list devices> --domain-type appDataContainer --domain-identifier com.kudrmax.taskcalendar --source Library/Preferences/com.kudrmax.taskcalendar.plist --destination <scratch>/prefs.plist`, then `plutil -p`.
- The system log: `log collect --device-udid` needs root, so use `pymobiledevice3` from a venv in the scratchpad: `pymobiledevice3 syslog collect --start-time <epoch> <out>.logarchive`, then `log show <out>.logarchive --predicate …`.
- Shortcuts automations log in `siriactionsd` (`com.apple.shortcuts:Triggers`): `App.InFocus: BundleID: …, isStarting: …` names the app a trigger watches and says whether it fired. The intents log in the app's own process (`com.apple.appintents`: `SyncRemindersIntent.perform() finished`).
- 2026-11-06: reminders stopped updating because the «Update Reminders» automation watched Task Calendar itself instead of Obsidian closing; the log showed it in a minute.
