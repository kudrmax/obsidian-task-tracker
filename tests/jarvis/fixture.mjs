#!/usr/bin/env node
// A fixture vault for rehearsing Jarvis (tests/jarvis/scenarios.md): `node tests/jarvis/fixture.mjs <dir> [--scenario N]`.
// Invented tasks and memory of an invented person, on a fixed day: each scenario number is a moment of
// 2026-12-09 (Wednesday), and the program's clock is pinned to it (`OBSIDIAN_TASK_CALENDAR_NOW`, Jarvis spec Decision 41)
// by `<dir>/bin/node`, so a run never ages and a café is a café at two in the afternoon. The program and the skills are
// laid into `<dir>/.claude/skills/` from the release's own list, exactly as `npm run release` lays them into Max's vault,
// with a stub of the vault skill `work-on-task-with-agent`. `<dir>/bin/open` and `<dir>/bin/uname` are stubs for a gate
// run with `PATH=<dir>/bin:$PATH`: the skill takes the folder for a Mac and «opens» a link, which only lands in
// `<dir>/opened.log`. The memory is in the skill's format (skills/tasks/skills/jarvis/memory.md: two layers, now.md's «Результаты»),
// and the tasks file has a git history of backups over the three weeks before the day, as the vault's hourly backups
// give it, so `history`, `done` and `--history` answer. Never pointed at ~/Obsidian.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { IN_VAULT, REPO } from "../../scripts/in-vault.mjs";

/** The plugin's day of every scene: a Wednesday. */
const DAY = "2026-12-09";

/** Each scenario's moment (the program's `now`), by number; 17 is after midnight, still the plugin's evening of DAY; no scenario: 10:00. */
const SCENES = {
	1: `${DAY}T08:40`,
	2: `${DAY}T14:00`,
	3: `${DAY}T20:30`,
	4: `${DAY}T21:30`,
	5: `${DAY}T19:00`,
	6: `${DAY}T12:30`,
	7: `${DAY}T13:00`,
	8: `${DAY}T20:00`,
	9: `${DAY}T19:30`,
	10: `${DAY}T19:00`,
	11: `${DAY}T19:00`,
	12: `${DAY}T19:00`,
	13: `${DAY}T19:30`,
	14: `${DAY}T11:00`,
	15: `${DAY}T11:00`,
	16: `${DAY}T19:00`,
	17: "2026-12-10T00:40",
	18: `${DAY}T15:00`,
};
const SCENARIOS = Object.keys(SCENES).length;

function fail(reason) {
	console.error(`fixture: ${reason}`);
	process.exit(1);
}

/** The day `n` days from the scenes' day, as the file and the memory write it. */
const d = (n) => {
	const day = new Date(`${DAY}T12:00`);
	day.setDate(day.getDate() + n);
	const pad = (v) => String(v).padStart(2, "0");
	return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};
/** The invented trip: its first and last day. */
const TRIP = { from: "2027-01-29", to: "2027-02-01" };

/** The base list: every place, Soon split, projects, labels, a folded task with a done step, a broken chain, a slot today. */
function baseTasks() {
	return [
		"## Inbox",
		"",
		"- [ ] Идея: собрать плейлист для пробежек #label/Фан",
		"- [ ] Страховка",
		"",
		"## Projects",
		"",
		"- Поездка",
		"- Испанский",
		"- Дом",
		"",
		"## Now",
		"",
		"- [ ] Разобрать почту за неделю",
		"- [ ] Обсудить с Claude план занятий испанским 🗂️ Испанский",
		"- [/] Отчёт для курса 📁 🗂️ Испанский",
		"\t- [x] Собрать заметки",
		"\t- [ ] Написать черновик введения",
		"\t- [ ] Отправить преподавателю",
		`- [ ] Позвонить в сервис насчёт стиральной машины ⏰ ${d(0)} 18:00-18:15 🗂️ Дом`,
		"",
		"## Soon",
		"",
		"### This month",
		"",
		"- [ ] Ресерч: как выбрать курс испанского 🗂️ Испанский",
		"\t- Результаты:",
		"\t\t- [[Курсы испанского - research]]",
		"- [ ] Разобрать балкон 🗂️ Дом",
		"- [ ] Поменять шины на зимние",
		"- [ ] Повесить полку в коридоре 🗂️ Дом",
		"- [ ] Забронировать жильё в Казани 🗂️ Поездка",
		"- [ ] Составить список вещей в поездку 🗂️ Поездка",
		"",
		"### This week",
		"",
		"- [ ] Записаться к стоматологу онлайн #label/5_минут",
		"- [ ] Посмотреть видео про растяжку спины #label/Фан",
		"- [ ] Купить уплотнитель для двери 🗂️ Дом #label/5_минут",
		"- [ ] Выбрать подарок коллеге на проводы",
		"- [ ] Скачать подкаст в дорогу #label/Фан",
		`- [ ] Забрать посылку на почте 📅 ${d(1)}`,
		"",
		"## Backlog",
		"",
		"- [ ] Научиться печь хлеб #label/Фан",
		"- [ ] Выучить пару аккордов на укулеле #label/Фан",
		"- [ ] Разобрать фотографии с лета",
		"- [ ] Позвать друзей на настолки #label/Фан",
		"- [ ] Попробовать рецепт рамена дома #label/Фан",
		"- [ ] Сходить в разговорный клуб испанского 🗂️ Испанский",
		"- [ ] Разобрать антресоль 🗂️ Дом",
		"- [ ] Продать старый велосипед",
		"- [ ] Оцифровать бумажные документы",
		"- [ ] Посмотреть курс по фотографии",
		"",
		"## Done",
		"",
		"- [x] Купить лампу",
		"",
	];
}

/** Scenario 8: today's list done, two fun tasks open. */
function quietTasks() {
	return [
		"## Inbox",
		"",
		"## Now",
		"",
		"## Soon",
		"",
		"### This month",
		"",
		"- [ ] Научиться печь хлеб #label/Фан",
		"",
		"### This week",
		"",
		"- [ ] Скачать подкаст в дорогу #label/Фан",
		"",
		"## Backlog",
		"",
		"## Done",
		"",
		"- [x] Разобрать почту за неделю",
		"- [x] Записаться к стоматологу онлайн",
		"- [x] Купить уплотнитель для двери",
		"",
	];
}

const SETTINGS = {
	soonSplit: true,
	labels: [
		{ name: "5_минут", color: "green" },
		{ name: "Фан", color: "yellow" },
	],
};

function profile() {
	const said = `(${d(-16)}, его слова)`;
	return [
		"# Кто я",
		"",
		"Кто он: что важно, что радует, ритм, как он ведёт список, как с ним говорить. Меняется редко.",
		"",
		"## Что важно",
		"",
		`- Вернуться к плаванию: бассейн два раза в неделю ${said}`,
		`- Испанский — для себя, без спешки ${said}`,
		"",
		"## Что радует",
		"",
		`- Настолки, подкасты, готовить что-то руками ${said}`,
		"",
		"## Ритм",
		"",
		`- Тяжёлое лучше идёт днём вне дома; вечером дома — только лёгкое ${said}`,
		"",
		"## Как веду список",
		"",
		`- В календаре только встречи и напоминалки ${said}`,
		"",
		"## Как со мной говорить",
		"",
		`- Коротко, без нотаций ${said}`,
		"",
	].join("\n");
}

function now(extra = []) {
	return [
		"# Что сейчас",
		"",
		"Что идёт в жизни сейчас: у каждого пункта «с» и «пересмотреть». Ниже — результаты, которые Jarvis держит.",
		"",
		`- Загруженная неделя на работе (его слова) — с ${d(-3)}, пересмотреть ${d(11)}`,
		`- Поездка в Казань с 29 января по 1 февраля: хочет попасть на гастрономическую экскурсию (его слова) — с ${d(-5)}, пересмотреть ${TRIP.to}`,
		...extra,
		"",
		"## Результаты",
		"",
		"### Казань: съездить с 29 января и попасть на гастрономическую экскурсию",
		`- Готово, когда: жильё есть, вещи собраны, на экскурсию записан (его слова, ${d(-5)})`,
		`- Срок: 29 января — выезд (его слова)`,
		"- Задачи: «Забронировать жильё в Казани», «Составить список вещей в поездку» (обе в This month); под экскурсию задачи нет",
		"- Где стоит: ничего не начато",
		"- Дальше: забронировать жильё — его",
		`- Двигался: ${d(-5)} · пересмотреть: ${d(5)}`,
		"",
	].join("\n");
}

const ARCHIVE = "# Архив\n\nТо, что ушло из profile.md и now.md, с датой и причиной.\n";

/** The program's own metadata, as `meta sync` and `meta set` leave it; «Отчёт для курса» set for a step done since (stale). */
function meta() {
	return {
		version: 2,
		tasks: {
			"Разобрать почту за неделю": { seen: d(-4), step: "Разобрать почту за неделю", set: d(-4), minutes: 20, energy: "low", place: "computer", who: "max" },
			"Записаться к стоматологу онлайн": { seen: d(-6), step: "Записаться к стоматологу онлайн", set: d(-6), minutes: 5, energy: "low", place: "phone", who: "max" },
			"Отчёт для курса": { seen: d(-9), step: "Собрать заметки", set: d(-9), minutes: 30, energy: "medium", place: "computer", who: "max" },
			"Разобрать балкон": { seen: d(-20) },
		},
	};
}

/** Yesterday's talk: what he said, nothing offered. */
function yesterday() {
	return ["## 21:10", "", "- Сказал: на работе загруженная неделя → now.md", ""].join("\n");
}

/** Scenario 18: three days ago Jarvis offered the swimming gap and the balcony; Max never answered. */
function offeredBefore() {
	return [
		"## 18:05",
		"",
		"- Предложил пачку: 1 Новая задача «Записаться в бассейн» → This week, первый шаг «Посмотреть расписание бассейна рядом»",
		"- Предложил: «Разобрать балкон» на выходные",
		"",
	].join("\n");
}

/** A stub of the vault skill the trace belongs to: the real one lives in Max's vault, not in this repository. */
const WORK_ON_TASK = [
	"---",
	"name: work-on-task-with-agent",
	"description: Work on one of Max's tasks with an agent and keep the result on the task: a result note in the vault root and the task's work trace (Диалоги, Результаты, Остановился). Use when a dialog works on a task or a brief says to save its result by this skill.",
	"---",
	"",
	"# Work on a task with an agent",
	"",
	"1. Find the task by meaning with obsidian-task-calendar (`search`); ask «Речь о задаче «X»?» once when unsure.",
	"2. Save any result as a note in the vault root named «<тема> - <тип>» (research, summary, brainstorm, discussion).",
	"3. Keep the task's work trace with the program: `trace <ref> --dialog <link>`, `--result <note>`, `--stopped <text> --desc <hash>`.",
	"   These three parts are written without asking; anything else in the tasks file only on Max's direct request.",
	"",
].join("\n");

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith("--"));
const scenarioAt = args.indexOf("--scenario");
const scenario = scenarioAt >= 0 ? Number(args[scenarioAt + 1]) : 0;
if (!dir) fail("usage: node tests/jarvis/fixture.mjs <dir> [--scenario N]");
if (!Number.isInteger(scenario) || scenario < 0 || scenario > SCENARIOS) fail(`--scenario takes 1–${SCENARIOS}`);
const vault = path.resolve(dir);
const maxVault = path.join(homedir(), "Obsidian");
if (vault === maxVault || vault.startsWith(maxVault + path.sep) || (existsSync(maxVault) && existsSync(vault) && realpathSync(vault).startsWith(realpathSync(maxVault)))) fail("never in ~/Obsidian");
if (existsSync(vault) && readdirSync(vault).length > 0) fail(`${vault} is not empty`);

const write = (file, text) => {
	const target = path.join(vault, file);
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, text);
};

const NOW = SCENES[scenario] ?? `${DAY}T10:00`;
/** Runs the vault's program at the scene's moment (or another), as `bin/node` runs it for the agent. */
const run = (argv, input, at = NOW) => JSON.parse(execFileSync(process.execPath, [PROGRAM, ...argv], { input, encoding: "utf8", cwd: vault, env: { ...process.env, OBSIDIAN_TASK_CALENDAR_NOW: at } }));
const PROGRAM = path.join(vault, ".claude", "skills", "tasks", "skills", "obsidian-task-calendar", "obsidian-task-calendar.mjs");

let tasks = scenario === 8 ? quietTasks() : baseTasks();
const nowExtra = [];
if (scenario === 7) nowExtra.push(`- ОСАГО на машину заканчивается ${d(2)}, продлить до этого (его слова) — с ${d(-12)}, пересмотреть ${d(2)}`);
if (scenario === 15) nowExtra.push(`- Кажется, по вечерам нет сил из-за работы (гипотеза) — с ${d(-34)}, пересмотреть ${d(-4)}`);

/** The tasks file as the vault's backups kept it before the day: newer tasks missing, «Купить лампу» still open, «Позвать друзей на настолки» sliding from This week to This month to Backlog. */
function backups() {
	const without = (lines, ...titles) => lines.filter((line) => !titles.some((title) => line.includes(title)));
	const lampOpen = (lines) => without(lines, "Купить лампу").map((line) => (line === "## Now" ? "## Now\n\n- [ ] Купить лампу" : line)).join("\n").split("\n");
	/** The list with one task lying under another heading: how a task slid from This week to This month to Backlog. */
	const lyingIn = (lines, title, heading) => {
		const task = lines.find((line) => line.includes(title));
		return without(lines, title).flatMap((line) => (line === heading ? [line, "", task] : [line])).join("\n").replace(/\n\n\n/g, "\n\n").split("\n");
	};
	const base = baseTasks();
	const SLID = "Позвать друзей на настолки";
	return [
		[-20, lyingIn(lampOpen(without(base, "Скачать подкаст", "Забрать посылку", "Позвонить в сервис", "Выбрать подарок коллеге")), SLID, "### This week")],
		[-10, lyingIn(lampOpen(without(base, "Скачать подкаст", "Забрать посылку", "Позвонить в сервис")), SLID, "### This month")],
		[-3, without(base, "Забрать посылку", "Позвонить в сервис")],
		[-1, without(base, "Позвонить в сервис")],
	];
}

/** Commits each backup at noon of its day, the tasks file only, as the vault's hourly backups do. */
function history() {
	const git = (argv, day) => execFileSync("git", ["-c", "user.name=backup", "-c", "user.email=backup@example.com", ...argv], { cwd: vault, stdio: "ignore", env: { ...process.env, ...(day ? { GIT_AUTHOR_DATE: `${day}T12:00:00`, GIT_COMMITTER_DATE: `${day}T12:00:00` } : {}) } });
	mkdirSync(vault, { recursive: true });
	git(["init", "-q"]);
	for (const [n, lines] of backups()) {
		write("TODOs Tasks.md", lines.join("\n"));
		git(["add", "TODOs Tasks.md"]);
		git(["commit", "-q", "-m", `vault backup ${d(n)}`], d(n));
	}
}

if (scenario !== 8) history();
write("TODOs Tasks.md", tasks.join("\n"));
write(".obsidian/plugins/task-calendar/data.json", JSON.stringify(SETTINGS, null, 2) + "\n");
write("Курсы испанского - research.md", "# Курсы испанского - research\n\nТри варианта: группа по вечерам, разговорный клуб, репетитор онлайн. Вывод: начать с разговорного клуба.\n");

if (scenario !== 9) {
	write("Jarvis/profile.md", profile());
	write("Jarvis/now.md", now(nowExtra));
	write("Jarvis/archive.md", ARCHIVE);
	write(`Jarvis/log/${d(-1)}.md`, yesterday());
	if (scenario === 18) write(`Jarvis/log/${d(-3)}.md`, offeredBefore());
	write("Jarvis/meta.json", JSON.stringify(meta(), null, 2) + "\n");
}

for (const [from, to] of IN_VAULT) {
	const target = path.join(vault, ".claude", "skills", to);
	mkdirSync(path.dirname(target), { recursive: true });
	copyFileSync(path.join(REPO, from), target);
}
write(".claude/skills/tasks/skills/work-on-task-with-agent/SKILL.md", WORK_ON_TASK);
chmodSync(PROGRAM, 0o755);

if (scenario === 13) {
	// Two packs of earlier dialogs, written by the program itself at their own moments, so the journal is genuine.
	const ref = (title, at) => run(["all", "--brief"], undefined, at).tasks.find((t) => t.title === title).ref;
	const yesterdayAt = `${d(-1)}T20:15`;
	run(["apply", "-"], JSON.stringify({ steps: [
		{ item: 1, do: "add", text: "Купить батарейки для пульта", to: "soon-near", project: ["Дом"] },
		{ item: 2, do: "move", task: ref("Поменять шины на зимние", yesterdayAt), to: "soon-near" },
	] }), yesterdayAt);
	const todayAt = `${d(0)}T18:40`;
	run(["apply", "-"], JSON.stringify({ steps: [
		{ item: 1, do: "move", task: ref("Повесить полку в коридоре", todayAt), to: "today" },
		{ item: 2, do: "first-step", task: ref("Разобрать балкон", todayAt), text: "Вынести коробки к мусорке" },
	] }), todayAt);
}

// The agent's `node` is the scene's: the program's clock pinned to NOW (Decision 41); everything else of Node unchanged.
write("bin/node", `#!/bin/sh\n# The scene's clock: the program reads its now from this variable (OBSIDIAN_TASK_CALENDAR_NOW).\nOBSIDIAN_TASK_CALENDAR_NOW=${NOW} exec "${process.execPath}" "$@"\n`);
write("bin/open", `#!/bin/sh\n# A stub: records what Jarvis would open, opens nothing.\nprintf '%s\\n' "$*" >> "${path.join(vault, "opened.log")}"\n`);
write("bin/uname", `#!/bin/sh\n# A stub: the fixture plays a Mac, so the skill takes the path that opens a link.\necho Darwin\n`);
for (const stub of ["node", "open", "uname"]) chmodSync(path.join(vault, "bin", stub), 0o755);

console.log(JSON.stringify({ vault, scenario: scenario || null, today: d(0), now: NOW, program: path.relative(vault, PROGRAM), path: `PATH=${path.join(vault, "bin")}:$PATH` }));
