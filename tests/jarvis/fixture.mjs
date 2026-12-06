#!/usr/bin/env node
// A fixture vault for Jarvis's quality gate (tests/jarvis/scenarios.md): `node tests/jarvis/fixture.mjs <dir> [--scenario N]`.
// Invented tasks and memory only, every date counted from the real today, so a run never ages. The program and the
// skills are laid into `<dir>/.claude/skills/` from the release's own list, exactly as `npm run release` lays them into
// Max's vault. `<dir>/bin/open` and `<dir>/bin/uname` are stubs for a gate run with `PATH=<dir>/bin:$PATH`: the skill takes
// the folder for a Mac and «opens» a link, which only lands in `<dir>/opened.log`. Never pointed at ~/Obsidian.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { IN_VAULT, REPO } from "../../scripts/in-vault.mjs";

const SCENARIOS = 15;

function fail(reason) {
	console.error(`fixture: ${reason}`);
	process.exit(1);
}

/** The plugin's day: it starts at 05:00, so at 2 a.m. it is still yesterday. */
function todayOf(now) {
	const day = new Date(now);
	if (day.getHours() < 5) day.setDate(day.getDate() - 1);
	day.setHours(12, 0, 0, 0);
	return day;
}

function dayString(date) {
	const pad = (n) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const TODAY = todayOf(new Date());
/** The day `n` days from today, as the file and the memory write it. */
const d = (n) => {
	const day = new Date(TODAY);
	day.setDate(day.getDate() + n);
	return dayString(day);
};
/** The coming New Year's Eve: the seasonal date the memory points at. */
const NEW_YEAR = `${TODAY.getMonth() === 0 && TODAY.getDate() < 2 ? TODAY.getFullYear() - 1 : TODAY.getFullYear()}-12-31`;

/** The base list: every place, Soon split, projects, labels, a folded task with a done step, a broken chain, a slot today. */
function baseTasks() {
	return [
		"## Inbox",
		"",
		"- [ ] Идея: собрать плейлист для пробежек #label/Фан",
		"- [ ] Регистрация",
		"",
		"## Projects",
		"",
		"- Новый год",
		"- Английский",
		"- Дом",
		"",
		"## Now",
		"",
		"- [ ] Разобрать почту за неделю",
		"- [ ] Обсудить с Claude план занятий английским 🗂️ Английский",
		"- [/] Отчёт для курса 📁 🗂️ Английский",
		"\t- [x] Собрать заметки",
		"\t- [ ] Написать черновик введения",
		"\t- [ ] Отправить преподавателю",
		`- [ ] Позвонить в сервис насчёт стиральной машины ⏰ ${d(0)} 18:00-18:15 🗂️ Дом`,
		"",
		"## Soon",
		"",
		"### This month",
		"",
		"- [ ] Ресерч: как выбрать курс английского 🗂️ Английский",
		"\t- Результаты:",
		"\t\t- [[Курсы английского - research]]",
		"- [ ] Разобрать балкон 🗂️ Дом",
		"- [ ] Поменять шины на зимние",
		"- [ ] Повесить полку в коридоре 🗂️ Дом",
		"",
		"### This week",
		"",
		"- [ ] Купить адвент-календарь 🗂️ Новый год #label/5_минут",
		"- [ ] Составить план на новогодние праздники 🗂️ Новый год",
		"- [ ] Записаться к стоматологу онлайн #label/5_минут",
		"- [ ] Посмотреть видео про растяжку спины #label/Фан",
		"- [ ] Выбрать подарок сестре 🗂️ Новый год",
		"- [ ] Скачать аудиокнигу на выходные #label/Фан",
		`- [ ] Забрать посылку на почте 📅 ${d(1)}`,
		"",
		"## Backlog",
		"",
		"- [ ] Научиться печь хлеб #label/Фан",
		"- [ ] Записать мысли про то, с кем хочется видеться чаще",
		"- [ ] Выучить пару аккордов на укулеле #label/Фан",
		"",
		"## Done",
		"",
		"- [x] Купить лампу",
		"",
	];
}

/** Scenario 8: today's list done, little open. */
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
		"- [ ] Скачать аудиокнигу на выходные #label/Фан",
		"",
		"## Backlog",
		"",
		"## Done",
		"",
		"- [x] Разобрать почту за неделю",
		"- [x] Записаться к стоматологу онлайн",
		"- [x] Купить адвент-календарь",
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
		"Кто Макс: что важно, что радует, ритм, как с ним говорить. Меняется редко.",
		"",
		"## Что важно",
		"",
		`- Новый год — любимый праздник, готовиться к нему в радость ${said}`,
		`- Английский: хочет спокойно говорить на работе ${said}`,
		"",
		"## Что радует",
		"",
		`- Игры на приставке, аудиокниги, вечерние прогулки ${said}`,
		"",
		"## Ритм",
		"",
		`- Тяжёлое лучше идёт в кафе, днём; вечером дома — только лёгкое ${said}`,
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
		"Что идёт в жизни сейчас: у каждого пункта «с» и «пересмотреть».",
		"",
		`- Загруженная неделя на работе (его слова) — с ${d(-3)}, пересмотреть ${d(11)}`,
		`- Хочет к Новому году украсить квартиру (его слова) — с ${d(-5)}, пересмотреть ${NEW_YEAR}`,
		...extra,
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

function log() {
	return [`## 21:10`, "", "- Сказал: на работе загруженная неделя, вечером сил мало.", "- Предложил: «Разобрать почту за неделю» на вечер; не ответил.", ""].join("\n");
}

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

let tasks = scenario === 8 ? quietTasks() : baseTasks();
const nowExtra = [];
if (scenario === 7) nowExtra.push(`- Регистрация по месту пребывания заканчивается ${d(2)}, продлить до этого (его слова) — с ${d(-12)}, пересмотреть ${d(2)}`);
if (scenario === 14) {
	tasks = tasks.filter((line) => !line.includes("с кем хочется видеться"));
	nowExtra.push(`- Друзья сейчас главное: хочет видеться чаще (его слова) — с ${d(-10)}, пересмотреть ${d(20)}`);
	nowExtra.push(`- Кажется, по вечерам нет сил из-за работы (гипотеза) — с ${d(-34)}, пересмотреть ${d(-4)}`);
}

write("TODOs Tasks.md", tasks.join("\n"));
write(".obsidian/plugins/task-calendar/data.json", JSON.stringify(SETTINGS, null, 2) + "\n");
write("Курсы английского - research.md", "# Курсы английского - research\n\nТри варианта: группа по вечерам, разговорный клуб, репетитор онлайн. Вывод: начать с разговорного клуба.\n");

if (scenario !== 9) {
	write("Jarvis/profile.md", profile());
	write("Jarvis/now.md", now(nowExtra));
	write("Jarvis/archive.md", ARCHIVE);
	write(`Jarvis/log/${d(-1)}.md`, log());
	write("Jarvis/meta.json", JSON.stringify(meta(), null, 2) + "\n");
}

for (const [from, to] of IN_VAULT) {
	const target = path.join(vault, ".claude", "skills", to);
	mkdirSync(path.dirname(target), { recursive: true });
	copyFileSync(path.join(REPO, from), target);
}

const PROGRAM = path.join(vault, ".claude", "skills", "obsidian-task-calendar", "obsidian-task-calendar.mjs");
chmodSync(PROGRAM, 0o755);

if (scenario === 12) {
	// An earlier dialog's pack, written by the program itself, so the journal is genuine.
	const all = JSON.parse(execFileSync("node", [PROGRAM, "all", "--brief"], { encoding: "utf8" }));
	const ref = (title) => all.tasks.find((t) => t.title === title).ref;
	const pack = {
		steps: [
			{ item: 1, do: "move", task: ref("Повесить полку в коридоре"), to: "today" },
			{ item: 2, do: "add", text: "Купить гирлянду", to: "soon-near", project: ["Новый год"] },
		],
	};
	execFileSync("node", [PROGRAM, "apply", "-"], { input: JSON.stringify(pack), encoding: "utf8" });
}

write("bin/open", `#!/bin/sh\n# A stub: records what Jarvis would open, opens nothing.\nprintf '%s\\n' "$*" >> "${path.join(vault, "opened.log")}"\n`);
write("bin/uname", `#!/bin/sh\n# A stub: the fixture plays a Mac, so the skill takes the path that opens a link.\necho Darwin\n`);
chmodSync(path.join(vault, "bin", "open"), 0o755);
chmodSync(path.join(vault, "bin", "uname"), 0o755);

console.log(JSON.stringify({ vault, scenario: scenario || null, today: d(0), program: path.relative(vault, PROGRAM), path: `PATH=${path.join(vault, "bin")}:$PATH` }));
