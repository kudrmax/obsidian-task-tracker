/**
 * The stand's made-up tasks (spec 2026-11-18, «Mock data»): about 300 tasks in memory with every case the screen draws:
 * sections and an empty one, nested subtasks, a description, tasks in progress, due dates, timed tasks later today
 * (a long one, two that overlap, one already past), Backlog, Done. The same titles every time, so a scenario names the
 * tasks it means by their titles. Not the core: written for the stand only.
 */

export type ListKey = "inbox" | "now" | "soon" | "backlog" | "done";
export const LIST_KEYS: readonly ListKey[] = ["inbox", "now", "soon", "backlog", "done"];
export const LIST_NAMES: Readonly<Record<ListKey, string>> = { inbox: "Inbox", now: "Now", soon: "Soon", backlog: "Backlog", done: "Done" };

export interface MockTask {
	id: string;
	title: string;
	/** Open, in progress, done, won't do. */
	status: " " | "/" | "x" | "-";
	/** `YYYY-MM-DD`. */
	due: string | null;
	/** A time on its due day, minutes from the day's start; no end: no length. */
	slot: { start: number; end: number | null } | null;
	description: string | null;
	children: MockTask[];
	/** Its subtasks folded under its card. */
	folded?: boolean;
	/** Its projects, each written `🗂️ Name`. */
	projects?: string[];
	/** Put off with Decide later: its last interval in days. */
	later?: number;
	/** Its repeat rule as the file has it: `every 2 days`. */
	repeat?: string;
	/** How a timed task reminds; none set: Live Activity, as a task first put on a time gets. */
	reminder?: "live" | "notification" | "alarm" | "none";
}

/** A calendar's event, every day at the same minutes from the day's start; `color` its calendar's. */
export interface MockEvent {
	id: string;
	title: string;
	start: number;
	end: number;
	color: string;
}

/** An all-day event, every day. */
export interface MockAllDay {
	id: string;
	title: string;
	color: string;
}

export interface MockSection {
	id: string;
	/** Null: the tasks outside any section. */
	name: string | null;
	tasks: MockTask[];
}

/** A project of the tree, in its order: a subproject one deeper; a folder takes no task of its own. */
export interface MockProject {
	name: string;
	depth: number;
	folder: boolean;
}

/**
 * The made-up file: each list's sections, Soon's being This week's where Soon is written in two parts (`soonFar`, This
 * month's sections, under `### This month`; docs/plugin/file.md).
 */
export type MockFile = Record<ListKey, MockSection[]> & { soonFar?: MockSection[]; events: MockEvent[]; allDay: MockAllDay[]; projects: MockProject[] };

/** Soon's two parts' headings as the settings name them by default (docs/plugin/file.md, «Soon в двух частях»). */
export const SOON_PART_NAMES = { soonFar: "This month", soonNear: "This week" } as const;

/** The made-up calendars' colours (the design's palette: work, Google, pink, green). */
export const CALENDAR_COLORS = { work: "#0A84FF", google: "#FF9F0A", pink: "#FF375F", green: "#30D158" } as const;

/** The day starts at 5:00: before it, today is still yesterday's date. */
export const DAY_START_HOUR = 5;
const MINUTE_MS = 60_000;

const VERBS = ["Позвонить", "Написать", "Купить", "Проверить", "Разобрать", "Оплатить", "Отправить", "Подготовить", "Прочитать", "Обновить", "Записаться", "Починить", "Собрать", "Заказать", "Спланировать"];
const THINGS = ["отчёт", "билеты", "врачу", "маме", "счёт за свет", "заметки", "презентацию", "документы", "письмо Косте", "продукты", "велосипед", "план недели", "книгу", "расписание", "квартиру", "налоги", "доклад", "ревью PR", "лекцию", "подарок"];

const pad = (n: number) => String(n).padStart(2, "0");
export const dateOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The day `clock` falls on, the day starting at 5:00. */
export function dayOf(clock: Date): Date {
	const shifted = new Date(clock.getTime() - DAY_START_HOUR * 60 * MINUTE_MS);
	return new Date(shifted.getFullYear(), shifted.getMonth(), shifted.getDate());
}

export function addDays(day: Date, days: number): Date {
	return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days);
}

/** The minute from the day's start of `clock`. */
export function minuteOf(clock: Date): number {
	return Math.floor((clock.getTime() - dayOf(clock).getTime()) / MINUTE_MS) - DAY_START_HOUR * 60;
}

export function mockFile(clock: Date): MockFile {
	const day = dayOf(clock);
	const today = dateOf(day);
	let n = 0;
	let s = 0;
	let k = 0;
	const title = () => {
		n++;
		return `${VERBS[n % VERBS.length]} ${THINGS[(n * 7) % THINGS.length]} ${n}`;
	};
	const task = (name: string, more: Partial<MockTask> = {}): MockTask => ({ id: `t${++k}`, title: name, status: " ", due: null, slot: null, description: null, children: [], ...more });
	const section = (name: string | null, tasks: MockTask[]): MockSection => ({ id: `s${++s}`, name, tasks });

	/** Every few tasks belong to a project, so the stand can choose one (a change of context, F23). */
	const home = (i: number, every: number): Partial<MockTask> => (i % every === every - 1 ? { projects: ["Дом"] } : {});
	const inbox = [section(null, Array.from({ length: 40 }, (_, i) => task(title(), home(i, 5)))), section("Идеи", Array.from({ length: 30 }, () => task(title())))];

	const nowTasks: MockTask[] = [
		task("Длинная задача, у которой название не помещается в колонку и уходит за правый край карточки", { status: "/", due: today }),
		task("Задача с описанием", { due: today, description: "первая строка описания" }),
	];
	for (let i = 0; i < 28; i++) {
		const t = task(title(), { status: i % 9 === 0 ? "/" : " ", due: today, ...home(i, 4) });
		if (i % 10 === 3) t.children = [task(`шаг ${title()}`, { children: [task(`подшаг ${title()}`)] }), task(`шаг ${title()}`, { status: "x" }), task(`шаг ${title()}`)];
		nowTasks.push(t);
	}
	/** Timed today: one already past, then ahead of the clock a short one, a long one, two that overlap, two more. */
	const at = minuteOf(clock);
	const quarter = (m: number) => Math.ceil(m / 15) * 15;
	const timed: [number, number, string][] = [
		[quarter(at - 70) - at, 30, "Прошедшая по времени"],
		[30, 30, title()],
		[90, 120, "Длинный блок на два часа"],
		[240, 30, "Пересекается первая"],
		[255, 45, "Пересекается вторая"],
		[330, 15, title()],
	];
	for (const [offset, minutes, name] of timed) {
		const start = quarter(at + offset);
		if (start >= 0 && start + minutes <= 24 * 60) nowTasks.push(task(name, { due: today, slot: { start, end: start + minutes }, ...(minutes === 120 ? { projects: ["Дом"] } : {}) }));
	}
	const now = [section(null, nowTasks), section("Вечер", Array.from({ length: 6 }, () => task(title(), { due: today })))];

	const soon = [
		section(null, Array.from({ length: 50 }, (_, i) => task(title(), { due: i % 3 === 0 ? dateOf(addDays(day, 1 + (i % 10))) : null, ...home(i, 6) }))),
		section("Поездка", Array.from({ length: 20 }, () => task(title()))),
		section("Пустая секция", []),
	];
	const backlog = [section(null, Array.from({ length: 80 }, () => task(title())))];
	const done = [section(null, Array.from({ length: 30 }, () => task(title(), { status: "x" })))];
	const events: MockEvent[] = [
		{ id: "ev1", title: "Стендап", start: quarter(at - 150), end: quarter(at - 150) + 30, color: CALENDAR_COLORS.work },
		{ id: "ev2", title: "Встреча с дизайнером", start: quarter(at + 60), end: quarter(at + 60) + 60, color: CALENDAR_COLORS.google },
		{ id: "ev3", title: "Планирование квартала", start: quarter(at + 180), end: quarter(at + 180) + 90, color: CALENDAR_COLORS.work },
		{ id: "ev4", title: "Звонок с клиентом", start: quarter(at + 210), end: quarter(at + 210) + 30, color: CALENDAR_COLORS.pink },
		{ id: "ev5", title: "Синк с Олей", start: quarter(at + 225), end: quarter(at + 225) + 30, color: CALENDAR_COLORS.google },
	].filter((e) => e.start >= 0 && e.end <= 24 * 60);
	return { inbox, now, soon, backlog, done, events, allDay: [{ id: "ad1", title: "День рождения Кости", color: CALENDAR_COLORS.green }], projects: mockProjects() };
}

const noEventsAndTheTree = (): Pick<MockFile, "events" | "allDay" | "projects"> => ({ events: [], allDay: [], projects: mockProjects() });

/** The made-up projects, the tree in its order. */
export const MOCK_PROJECTS: readonly MockProject[] = [
	{ name: "Дом", depth: 0, folder: false },
	{ name: "Ремонт", depth: 1, folder: false },
	{ name: "Работа", depth: 0, folder: true },
	{ name: "Отчёты", depth: 1, folder: false },
	{ name: "Отпуск", depth: 0, folder: false },
];

const mockProjects = (): MockProject[] => MOCK_PROJECTS.map((project) => ({ ...project }));

/** The file as a tasks file's text (docs/plugin/file.md): the checks' oracle reads it, never the screen's state. */
export function fileText(file: MockFile, clock: Date): string {
	const day = dayOf(clock);
	const time = (minute: number) => {
		const clockMinute = DAY_START_HOUR * 60 + minute;
		return `${pad(Math.floor(clockMinute / 60) % 24)}:${pad(clockMinute % 60)}`;
	};
	const line = (t: MockTask, depth: number): string[] => {
		/** The date a slot's start falls on by the clock: past midnight the calendar's next date (docs/plugin/file.md). */
		const slotDate = (due: string, start: number) => (DAY_START_HOUR * 60 + start >= 24 * 60 ? dateOf(addDays(new Date(`${due}T00:00`), 1)) : due);
		const slot = (due: string, s: NonNullable<MockTask["slot"]>) => ` 📌 ${slotDate(due, s.start)} ${time(s.start)}${s.end === null ? "" : `-${time(s.end)}`}`;
		const fields = [t.title, t.later ? ` 🤔 ${t.later}` : "", t.repeat ? ` 🔁 ${t.repeat}` : "", t.due ? ` 📅 ${t.due}` : "", t.slot ? slot(t.due ?? dateOf(day), t.slot) : "", (t.projects ?? []).map((name) => ` 🗂️ ${name}`).join(""), t.folded ? " 📁" : ""].join("");
		const own = `${"\t".repeat(depth)}- [${t.status}] ${fields}`;
		const description = t.description ? t.description.split("\n").map((line) => `${"\t".repeat(depth + 1)}- ${line}`) : [];
		return [own, ...description, ...t.children.flatMap((c) => line(c, depth + 1))];
	};
	const out: string[] = [];
	const sections = (list: readonly MockSection[]) => {
		for (const section of list) {
			if (section.name !== null) out.push("", `#### ${section.name}`);
			for (const t of section.tasks) out.push(...line(t, 0));
		}
	};
	for (const key of LIST_KEYS) {
		out.push(`## ${LIST_NAMES[key]}`);
		if (key === "soon" && file.soonFar) out.push(`### ${SOON_PART_NAMES.soonNear}`);
		sections(file[key]);
		if (key === "soon" && file.soonFar) {
			out.push("", `### ${SOON_PART_NAMES.soonFar}`);
			sections(file.soonFar);
		}
		out.push("");
	}
	return out.join("\n");
}

/** The stand's first step (spec 2026-11-18, «Part 1, step by step»): one column of a dozen plain tasks, nothing else. */
export function oneColumnFile(): MockFile {
	const names = ["Купить молоко", "Позвонить маме", "Оплатить свет", "Записаться к врачу", "Прочитать книгу", "Починить велосипед", "Ответить Косте", "Собрать документы", "Заказать билеты", "Разобрать почту", "Полить цветы", "Спланировать неделю"];
	const tasks: MockTask[] = names.map((title, i) => ({ id: `c${i + 1}`, title, status: " ", due: null, slot: null, description: null, children: [] }));
	return { inbox: [{ id: "c-s1", name: null, tasks }], now: [{ id: "c-s2", name: null, tasks: [] }], soon: [{ id: "c-s3", name: null, tasks: [] }], backlog: [{ id: "c-s4", name: null, tasks: [] }], done: [{ id: "c-s5", name: null, tasks: [] }], ...noEventsAndTheTree() };
}

/** The stand's second step: two columns, Inbox and Soon, of plain tasks, to carry tasks between them. */
export function twoColumnsFile(): MockFile {
	const file = oneColumnFile();
	const names = ["Купить подарок", "Сдать отчёт", "Написать письмо", "Забрать посылку", "Обновить резюме", "Сходить в зал", "Убрать балкон", "Записать идеи"];
	file.soon[0].tasks = names.map((title, i) => ({ id: `d${i + 1}`, title, status: " ", due: null, slot: null, description: null, children: [] }));
	return file;
}

/**
 * Soon in two (spec 2026-11-30): the two columns' file with Soon written as This week (its tasks, a dated one among them,
 * and a section) and This month (its own tasks and a section), to carry tasks between the parts and onto their titles.
 */
export function splitSoonFile(clock: Date): MockFile {
	const file = twoColumnsFile();
	const plain = (id: string, title: string, due: string | null = null): MockTask => ({ id, title, status: " ", due, slot: null, description: null, children: [] });
	file.soon[0].tasks.push(plain("d9", "Позвонить в банк", dateOf(addDays(dayOf(clock), 2))));
	file.soon.push({ id: "s-evening", name: "Вечер", tasks: [plain("d10", "Сходить в бассейн"), plain("d11", "Погладить рубашки")] });
	file.soonFar = [
		{ id: "s-far", name: null, tasks: ["Начать блог", "Разобрать шкаф", "Выбрать курс английского", "Починить кран"].map((title, i) => plain(`h${i + 1}`, title)) },
		{ id: "s-unsorted", name: "Не разобрано", tasks: [plain("h5", "Подумать о мероприятиях"), plain("h6", "Идея для подарка")] },
	];
	return file;
}

/** The stand's subtasks step: the two columns, with tasks that have subtasks (one level and two) in both. */
export function subtasksFile(): MockFile {
	const file = twoColumnsFile();
	const plain = (id: string, title: string, children: MockTask[] = []): MockTask => ({ id, title, status: " ", due: null, slot: null, description: null, children });
	file.inbox[0].tasks.splice(3, 0, plain("e1", "Спланировать отпуск", [plain("e2", "Выбрать даты"), plain("e3", "Купить билеты", [plain("e4", "Сравнить цены")]), plain("e5", "Забронировать отель")]));
	file.soon[0].tasks.splice(2, 0, plain("f1", "Переезд", [plain("f2", "Найти грузчиков"), plain("f3", "Упаковать книги")]));
	return file;
}

/** The stand's sections step: the subtasks step, with sections in both columns and an empty one. */
export function sectionsFile(): MockFile {
	const file = subtasksFile();
	const take = (from: MockTask[], n: number) => from.splice(from.length - n, n);
	file.inbox.push({ id: "s-ideas", name: "Идеи", tasks: take(file.inbox[0].tasks, 4) }, { id: "s-empty", name: "Пустая секция", tasks: [] });
	file.soon.push({ id: "s-trip", name: "Поездка", tasks: take(file.soon[0].tasks, 3) });
	return file;
}

/**
 * The stand's calendar step: Soon, today's list and today's calendar. A dozen plain tasks in Soon and in today's list; on
 * today's calendar, from the hour after the present one: blocks with a length (two of them overlapping), tasks without a
 * length (one standing close under a block, so they stack; one starting on a long block's body), a folded task named by
 * its next step; one task whose time has passed, riding the now line; events (one over, a dense evening of three overlapping, one under a
 * task) and an all-day event. All within the day.
 */
export function calendarFile(clock: Date): MockFile {
	const file = oneColumnFile();
	const today = dateOf(dayOf(clock));
	const plain = (id: string, title: string, due: string | null, slot: MockTask["slot"] = null, children: MockTask[] = []): MockTask => ({ id, title, status: " ", due, slot, description: null, children });
	file.soon[0].tasks = ["Купить подарок", "Сдать отчёт", "Написать письмо", "Забрать посылку", "Обновить резюме", "Сходить в зал"].map((title, i) => plain(`g${i + 1}`, title, null));
	file.inbox[0].tasks = [];
	/**
	 * The blocks start an hour after the present hour and spread over the next eight. Late in the stand's day (it starts at
	 * 05:00, so 00:12 is its twentieth hour) there are fewer hours left: the plan draws closer together, down to a quarter of
	 * its spread, so it stands ahead of the now line as far as the day lets it, never past the day's end.
	 */
	const hour = Math.max(0, Math.floor(minuteOf(clock) / 60) * 60);
	const DAY = 24 * 60;
	const spread = Math.min(1, Math.max(0.25, (DAY - hour - 60 - 30) / 480));
	const ahead = (offset: number, length = 30) => Math.min(hour + 60 + Math.round(((offset - 60) * spread) / 5) * 5, DAY - length);
	const blocks: [string, number, number | null][] = [
		["Созвон с командой", ahead(60), 30],
		["Заметки к созвону", ahead(65), null],
		["Обед", ahead(120, 60), 60],
		["Позвонить в банк", ahead(150), null],
		["Ревью дизайна", ahead(240, 60), 60],
		["Звонок врачу", ahead(270), 30],
		["Тренировка", ahead(360, 90), 90],
	];
	const folded = plain("k8", "Переезд", today, { start: ahead(480), end: null }, [{ ...plain("k9", "Найти грузчиков", null), status: "x" }, plain("k10", "Упаковать книги", null), plain("k11", "Заказать машину", null)]);
	folded.folded = true;
	const late = Math.max(0, hour - 45);
	file.now[0].tasks = [
		...["Разобрать почту", "Полить цветы", "Ответить Косте", "Оплатить свет", "Купить молоко", "Позвонить маме"].map((title, i) => plain(`h${i + 1}`, title, today)),
		...blocks.map(([title, start, length], i) => ({ ...plain(`k${i + 1}`, title, today, { start, end: length === null ? null : start + length }), description: title === "Тренировка" ? "разминка, потом зал" : null })),
		folded,
		...(late < minuteOf(clock) ? [plain("k12", "Прошедшая по времени", today, { start: late, end: late + 30 })] : []),
	];
	file.events = [
		{ id: "ev1", title: "Стендап", start: Math.max(0, hour - 120), end: Math.max(0, hour - 120) + 30, color: CALENDAR_COLORS.work },
		{ id: "ev2", title: "Встреча с дизайнером", start: ahead(330, 60), end: ahead(330, 60) + 60, color: CALENDAR_COLORS.google },
		{ id: "ev3", title: "Планирование квартала", start: ahead(420, 90), end: ahead(420, 90) + 90, color: CALENDAR_COLORS.work },
		{ id: "ev4", title: "Звонок с клиентом", start: ahead(450), end: ahead(450) + 30, color: CALENDAR_COLORS.pink },
		{ id: "ev5", title: "Синк с Олей", start: ahead(465), end: ahead(465) + 30, color: CALENDAR_COLORS.google },
	].filter((e) => e.end <= DAY);
	file.allDay = [{ id: "ad1", title: "День рождения Кости", color: CALENDAR_COLORS.green }];
	return file;
}

/**
 * The stand's crowded day, at fixed hours: an event all through the working day with six more overlapping on it by the
 * morning, a task without a length over all of them and one over three; an event through the night with a task lying on it;
 * events of no length, one at the day's very start, two at the same minute.
 */
export function crowdedDayFile(clock: Date): MockFile {
	const file = calendarFile(clock);
	const today = dateOf(dayOf(clock));
	const at = (hour: number, minute = 0) => ((hour + 24 - DAY_START_HOUR) % 24) * 60 + minute;
	const timed = (id: string, title: string, start: number, end: number | null): MockTask => ({ id, title, status: " ", due: today, slot: { start, end }, description: null, children: [] });
	file.now[0].tasks = [timed("c1", "Проверить почту", at(9, 30), null), timed("c2", "Забрать посылку", at(12), null), timed("c3", "Собрать чемодан", at(23, 30), at(1, 30))];
	file.events = [
		{ id: "ev1", title: "Конференция", start: at(8), end: at(18, 30), color: CALENDAR_COLORS.work },
		{ id: "ev2", title: "Открытие", start: at(8, 30), end: at(10), color: CALENDAR_COLORS.google },
		{ id: "ev3", title: "Завтрак", start: at(9), end: at(10), color: CALENDAR_COLORS.pink },
		...["Доклад", "Разбор", "Панель", "Стенды", "Интервью"].map((title, i) => ({ id: `ev${4 + i}`, title, start: at(10, 15 * i), end: at(13), color: CALENDAR_COLORS.green })),
		{ id: "ev10", title: "Подъём", start: at(5), end: at(5), color: CALENDAR_COLORS.pink },
		{ id: "ev11", title: "Билеты", start: at(20), end: at(20), color: CALENDAR_COLORS.green },
		{ id: "ev12", title: "Такси", start: at(20), end: at(20), color: CALENDAR_COLORS.pink },
		{ id: "ev9", title: "Ночной поезд", start: at(22, 30), end: 24 * 60, color: CALENDAR_COLORS.google },
	];
	return file;
}

/**
 * The stand's Decide later step: today's list with a repeating task with a step, one with a step to put it under, a
 * section Max named the same, and two tasks put off to today, one with steps; two days on, a day with a task of its own
 * and one put off; three days on, a day with nothing but one put off.
 */
export function decideLaterFile(clock: Date): MockFile {
	const file = oneColumnFile();
	const day = dayOf(clock);
	const today = dateOf(day);
	const plain = (id: string, title: string, due: string | null, more: Partial<MockTask> = {}): MockTask => ({ id, title, status: " ", due, slot: null, description: null, children: [], ...more });
	file.now = [
		{
			id: "q-s1",
			name: null,
			tasks: [
				...["Погладить рубашку", "Сварить суп", "Помыть окна"].map((title, i) => plain(`q${i + 1}`, title, today)),
				plain("r4", "Тренировка", today, { repeat: "every 2 days", children: [plain("r5", "Собрать сумку", null)] }),
				plain("r6", "Переезд", today, { children: [plain("r7", "Найти грузчиков", null)] }),
				plain("q4", "Записать итоги года", today, { later: 7, projects: ["Дом"] }),
				plain("q5", "Сменить тариф", today, { later: 3, children: [plain("q6", "Сравнить операторов", null), plain("q7", "Позвонить в поддержку", null)] }),
			],
		},
		{ id: "q-s2", name: "Decide later", tasks: [plain("q8", "Выбрать обои", today)] },
	];
	file.soon[0].tasks = [
		plain("r1", "Забрать посылку", dateOf(addDays(day, 2))),
		plain("r2", "Начать вести блог", dateOf(addDays(day, 2)), { later: 14 }),
		plain("r3", "Купить гитару", dateOf(addDays(day, 3)), { later: 3 }),
	];
	return file;
}

/** The stand's long lists step: the two columns with a hundred plain tasks in Inbox and sixty in Soon, so lists scroll under a carried card. */
export function longListsFile(): MockFile {
	const file = oneColumnFile();
	const plain = (id: string, title: string): MockTask => ({ id, title, status: " ", due: null, slot: null, description: null, children: [] });
	file.inbox[0].tasks = Array.from({ length: 100 }, (_, i) => plain(`l${i + 1}`, `Задача ${i + 1}`));
	file.soon[0].tasks = Array.from({ length: 60 }, (_, i) => plain(`m${i + 1}`, `Скоро ${i + 1}`));
	return file;
}
