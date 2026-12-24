# Jarvis brings things up by itself — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jarvis looks at This week, This month and Backlog against what it knows of Max's life and brings what fits, with a reason; proposes moves to later lists; a refusal changes nothing about a task.

**Architecture:** Skill text only. The rules of when Jarvis looks and how it answers a refusal go into `SKILL.md` (read whole each conversation); the detail goes into a new reference file `far-lists.md`, opened when it looks. No new state in `Jarvis/`, no change to the program.

**Tech Stack:** Markdown skill files of the `tasks` plugin; vitest (`tests/jarvis/skill.test.ts`); the fixture vault (`tests/jarvis/fixture.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-24-jarvis-proactive-design.md`

## Global Constraints

- No new file, section or field in `Jarvis/`; no per-task record, counter or term (spec, «Anti-goals», «Memory»).
- No task changes place without a pack and his «да».
- `SKILL.md` grows as little as possible: it is read whole per conversation. Detail lives in `far-lists.md`.
- Skill text is English with his words in Russian, as the rest of the skill; no rule stated as a bare number without its reason.
- Skills are edited in the repository only, never in `~/Obsidian/.claude/skills/tasks/`.
- Commit messages carry no AI attribution (the repository's hook refuses it).
- No version bump, merge or release in this plan: those follow Max's approval (`CLAUDE.md`, «Branches», «Releasing»).

## Review Focus

- A task from a far list that serves a result in `now.md`: nothing may be written to that entry's «Предлагал без ответа» or «Отложено» (Task 2 exception text; rehearsal scene 3).
- A bare «чё как» in a hard period: the existing «ask what he wants» must still come first, with nothing from the far lists before his pick (rehearsal scene 6b).
- A Backlog task with no link to his life: the «ещё N, к которым повода не нашёл» line must appear (rehearsal scene 2).
- An old rule left standing somewhere (the ban, «hold in memory with when it comes back») that contradicts the new one: grep in Task 2 Step 5 and Task 4.
- A reply that states «давно в …» from `since`: every example added must take it from `inPlace` (Task 3).

---

### Task 1: The rule in `SKILL.md` and the reference file

**Files:**
- Create: `skills/tasks/skills/jarvis/far-lists.md`
- Modify: `skills/tasks/skills/jarvis/SKILL.md` (opening list of reference files ~l.35–40; «What he let pass» l.122–139; «The day's room» l.325–339; «Order» l.355–364; the weekly-look item l.383–391; the last check ~l.485; «A date without a reason» l.500–510; J1 l.533; «A conversation, start to finish» steps 3–4 and 6)
- Test: `tests/jarvis/skill.test.ts`

**Interfaces:**
- Produces: the file name `far-lists.md`; the log wordings «Предложил из <список>: …» and «Смотрел <список>: к месту ничего»; the term «the far lists» (This week, This month, Backlog).

- [ ] **Step 1: Failing test.** In `skill.test.ts`, the expected file list becomes `["SKILL.md", "examples.md", "far-lists.md", "handoff.md", "memory.md", "program.md"]`; add a test «proposes moves and keeps no record of a task»: `TEXT` does not contain `is where tasks commonly vanish`, `never a place to make room`, `A later list is the same loss`; `BODY` contains `far-lists.md`; `read("far-lists.md")` contains `inPlace` and does not match `/\b(second|third) time\b/`.
- [ ] **Step 2:** `npx vitest run tests/jarvis/skill.test.ts` → fails on the file list.
- [ ] **Step 3: `far-lists.md`**, the spec's sections «Looking at the far lists», «What is worth bringing», «How much», «When his life changes», «When he says no», «What keeps it visible», rewritten as instructions to Jarvis with the reason beside each.
- [ ] **Step 4: `SKILL.md`.** A new short section «The far lists: what fits his life now» after «What you weigh before answering» (when it looks; that a move later is an ordinary proposal in a pack; that a refusal changes nothing; `far-lists.md` is opened when it looks). Rewrite the places listed under Files: the ban goes; «hold it in memory with when it comes back» for a waiting task becomes «propose the list it belongs in»; each place that carries the let-pass rule gets the exception for a task brought from a far list.
- [ ] **Step 5:** `grep -n "vanish\|make room\|same loss\|is lost" skills/tasks/skills/jarvis/*.md` → no line that still states the ban.
- [ ] **Step 6:** `npx vitest run tests/jarvis/skill.test.ts` → green. Commit.

### Task 2: `memory.md` and `program.md`

**Files:**
- Modify: `skills/tasks/skills/jarvis/memory.md` (the log's «What goes in», l.168–195), `skills/tasks/skills/jarvis/program.md` (l.64–72, l.83–90)

- [ ] **Step 1:** `memory.md`: the two log wordings from Task 1; an offer from a far list is logged without «which time», and nothing about it goes into a result's entry.
- [ ] **Step 2:** `program.md`: `soon --brief --history` and `backlog --brief --history` are read in the turn when he gave the occasion for a look at the far lists, after the reply otherwise; sliding away is read from `path` and `later` there; `review` unchanged.
- [ ] **Step 3:** `npx vitest run tests/jarvis/skill.test.ts` → green (the commands named exist). Commit.

### Task 3: Examples

**Files:**
- Modify: `skills/tasks/skills/jarvis/examples.md` (add 19–21; adjust 11 and 16 only if they state the ban)

- [ ] **Step 1:** 19 «Я в отпуске» → one pack, three groups. 20 a free evening → a handful from This month and Backlog with reasons, «в Backlog ещё N…», then «похуй» → moves on. 21 a later conversation → the same task may come again; «учёба сейчас не про меня» → a point about him, and the clause naming what is left out. Each with a «Плохо» line.
- [ ] **Step 2:** `npx vitest run tests/jarvis/skill.test.ts` → green. Commit.

### Task 4: The behaviour spec

**Files:**
- Modify: `docs/superpowers/specs/2026-12-06-jarvis-behaviour.md` (R64 l.689–697, R69 ~l.740, R72 ~l.771, J1 and R9 in §2.15 and §2.1, §3.3 catalogue, §3.4 coverage, §9)

- [ ] **Step 1:** Rewrite R64, R69, R72 to the new rule on moves and waiting tasks; add to R9/J1 the exception for a task brought from a far list; add requirements for the look at the far lists, the change of life, the refusal, the visibility lines.
- [ ] **Step 2:** Add the scenes of the spec's «Done when» to the catalogue and the coverage table; add §9.6 naming what changed and why (issue #117).
- [ ] **Step 3:** `grep -n "is where tasks vanish\|not unloading but losing" docs/superpowers/specs/2026-12-06-jarvis-behaviour.md` → nothing. Commit.

### Task 5: The fixture

**Files:**
- Modify: `tests/jarvis/fixture.mjs` (the list l.85–115, the backups' history), `tests/jarvis/scenarios.md` («The list», «The history»)
- Test: `tests/jarvis/skill.test.ts` and whatever reads the fixture (`grep -rl "jarvis/fixture" tests`)

- [ ] **Step 1:** Backlog grows to about ten tasks: some that fit the invented person's memory (swimming, Spanish, board games, cooking), some with no link to it. In the history, one task lies in This week since the first backup (outstayed) and one went This week → This month → Backlog.
- [ ] **Step 2:** `node tests/jarvis/fixture.mjs <scratch>/jarvis-check` then `backlog --brief --history` there: the two paths show as written.
- [ ] **Step 3:** `npx vitest run` (whole) → green; a test that pinned the old list is updated to the new one, not loosened. Update `scenarios.md`. Commit.

### Task 6: Rehearsal

Agents acting as Jarvis in a fresh fixture vault each, the skill laid in from the branch, one scene per agent, the reply and the files of `Jarvis/` read afterwards by the lead against the spec's «Done when» 1–8:

1. «Я в отпуске до 10 января»; 2. «чем заняться, вечер свободный»; 3. scene 2, then «да похуй сейчас», then a new conversation on a later day; 4. «учёба сейчас не про меня», then «чем заняться»; 5. a greeting with the 18:00 call already passed (scenario with a burning item); 5b. plain «чё как»; 6. «заболел, температура»; 6b. bare «чё как» with a hard period in `now.md`.

- [ ] **Step 1:** Run the scenes; for each, a line: passed, or what the reply did instead.
- [ ] **Step 2:** Fix the skill text for each failure, re-run that scene and one neighbour. Commit.
- [ ] **Step 3:** `npx vitest run` → green. Report to Max what he will see, in product words.
