import { carry, cardBy } from "../lib/carry.mjs";
import { menuButton, menuNow } from "../lib/menu.mjs";

const pad = (n) => String(n).padStart(2, "0");
/** A day `days` after the page's today (its day starts at five), as the file writes it. */
const dateAfter = (days) => {
	const now = new Date(Date.now() - 5 * 3600e3);
	const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
	return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const PLAIN = ["Погладить рубашку", "Сварить суп", "Помыть окна", "Тренировка", "Собрать сумку", "Переезд", "Найти грузчиков"];

/**
 * Decide later (the spec of 2026-12-23; `docs/plugin/tasks.md`, `docs/plugin/screen.md`): a task put off from its menu, by
 * itself or to a day picked on the page; the section it comes back in, the last of its day and gone once empty; a card
 * dragged out of it, an ordinary task again; Repeat from a subtask, the whole task's; a repeating task put under another
 * loses its repeat, said once, and one Undo brings both back. What is written is read from the tasks file.
 */
export default {
	name: "e44-decide-later",
	features: ["Decide later: the menu's page, the day's last section, dragging out; Repeat of the whole task"],
	cases: ["put off", "a day picked", "the section", "dragged out", "to another column and the timeline", "dropped in", "again and empty", "repeat from a subtask", "repeat removed"],
	async run(t, item) {
		await t.setClock("12:00");
		await t.cdp.eval(`(async () => { window.__tcStand.step("step-decide-later"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		await t.setStop("soon");
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const press = async (words) => {
			const at = await menuButton(t, words);
			if (!t.expect(at !== null, `the menu shows «${words}»: ${JSON.stringify((await menuNow(t))?.words)}`)) return;
			await tap(at);
			await t.sleep(450);
		};
		const open = async (title) => {
			await tap(await cardBy(t, title, "day"));
			await t.sleep(400);
		};
		const line = async (title) => (await t.file()).split("\n").find((l) => l.includes(title)) ?? "";
		/** The day's list as a person reads it top to bottom, a section's name after «#». */
		const rows = () =>
			t.cdp.eval(`(() => {
				const list = [...document.querySelectorAll('.task-calendar [data-list="day"]')].find((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.width > 0; });
				if (!list) return [];
				return [...list.querySelectorAll(".tc-list-item, .tc-group-empty")]
					.map((el) => ({ el, top: el.getBoundingClientRect().top }))
					.sort((a, b) => a.top - b.top)
					.map(({ el }) => { const head = el.querySelector(".tc-group-name"); return head ? "# " + head.textContent : (el.querySelector(".tc-card-title")?.textContent ?? el.textContent); });
			})()`);
		const nextDay = async () => {
			const at = await t.cdp.eval(`(() => { for (const el of document.querySelectorAll('.tc-day-nav .tc-arrow[aria-label="Next day"]')) { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; if (el.contains(document.elementFromPoint(x, y))) return { x, y }; } return null; })()`);
			if (!t.expect(at !== null, "the Next day arrow")) return;
			await tap(at);
			await t.sleep(700);
		};
		const same = (now, want, what) => t.expect(JSON.stringify(now) === JSON.stringify(want), `${what}: ${JSON.stringify(now)}`);
		const until = (find) => {
			let aim = null;
			return async () => (aim ??= await find());
		};

		if (item === "put off") {
			await open("Сварить суп");
			const words = (await menuNow(t))?.words ?? [];
			t.expect(words.indexOf("Decide later") === words.indexOf("Repeat") + 1, `Decide later right after Repeat: ${JSON.stringify(words)}`);
			await t.shot("menu");
			await press("Decide later");
			await press("Automatically");
			t.expect((await menuNow(t)) === null, "the menu closes");
			const day = /Сварить суп 🤔 3 📅 (\S+)$/u.exec(await line("Сварить суп"))?.[1];
			t.expect([2, 3, 4].map(dateAfter).includes(day), `the first step, three days, a day either way: ${await line("Сварить суп")}`);
			t.expect(!(await rows()).includes("Сварить суп"), "and the card leaves today");
		}
		if (item === "a day picked") {
			await open("Сварить суп");
			await press("Decide later");
			const page = await menuNow(t);
			t.expect(page?.words.includes("Automatically") && page.words.some((w) => /^[A-Z][a-z]+ \d{4}$/.test(w)) && page.panels.length === 1 && Math.abs(page.panels[0].width - 300) <= 0.5, `one tile over the month, as wide as Pick a date: ${JSON.stringify(page)}`);
			const days = await t.cdp.eval(`[...document.querySelectorAll(".tc-menu-layer .tc-day")].map((b) => ({ date: b.dataset.date, off: b.disabled, on: b.classList.contains("is-selected") }))`);
			t.expect(days.length === 42 && days.every((d) => d.off === d.date <= dateAfter(0) && !d.on), `today and the days before it can't be picked: ${JSON.stringify(days.filter((d) => d.off).map((d) => d.date).pop())}`);
			await t.shot("page");
			await press(dateAfter(2));
			t.expect((await menuNow(t)) === null, "the menu closes");
			t.expect((await line("Сварить суп")).endsWith(`Сварить суп 🤔 2 📅 ${dateAfter(2)}`), `the day picked: ${await line("Сварить суп")}`);
			await nextDay();
			await nextDay();
			const later = await rows();
			t.expect(later.indexOf("# Decide later") === 1 && later.indexOf("Сварить суп") > 1, `in the section on its day: ${JSON.stringify(later)}`);
		}
		if (item === "the section") {
			same(await rows(), ["# No section", ...PLAIN, "# Decide later", "Выбрать обои", "# Decide later", "Записать итоги года", "Сменить тариф", "Сравнить операторов", "Позвонить в поддержку"], "last on its day, after a section of the same name");
			const heads = await t.cdp.eval(`[...document.querySelectorAll('[data-list="day"] .tc-group-head')].map((el) => ({ button: !!el.querySelector("button") || el.getAttribute("role") === "button", cursor: getComputedStyle(el).cursor, color: getComputedStyle(el.querySelector(".tc-group-name")).color, x: el.getBoundingClientRect().left + 30, y: el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 }))`);
			const [none, real, later] = heads;
			t.expect(!later.button && later.cursor === none.cursor && later.color === none.color && later.color !== real.color, `drawn as «No section», not as a section: ${JSON.stringify(heads)}`);
			await tap(later);
			await t.sleep(400);
			t.expect((await menuNow(t)) === null, "a tap on its name opens nothing");
			await t.shot("today");
			await nextDay();
			t.expect(!(await rows()).includes("# Decide later"), `none on a day without such tasks: ${JSON.stringify(await rows())}`);
			await nextDay();
			same(await rows(), ["Забрать посылку", "# Decide later", "Начать вести блог"], "on a later day under its own task");
			await t.shot("later-day");
			await nextDay();
			same(await rows(), ["# Decide later", "Купить гитару"], "alone on a day with nothing else");
			await t.shot("only-put-off");
		}
		if (item === "dragged out") {
			const from = await cardBy(t, "Записать итоги года", "day");
			await carry(t, from, until(async () => {
				const over = await cardBy(t, "Сварить суп", "day");
				return { x: over.x, y: over.top + 4 };
			}));
			await t.sleep(600);
			same((await rows()).slice(0, 5), ["# No section", "Погладить рубашку", "Записать итоги года", "Сварить суп", "Помыть окна"], "where it was let go");
			t.expect(!(await line("Записать итоги года")).includes("🤔"), `an ordinary task: ${await line("Записать итоги года")}`);
			t.expect((await rows()).filter((row) => row === "# Decide later").length === 2, "the section stays with the other one");
		}
		if (item === "to another column and the timeline") {
			const soon = await t.oracle.rect('[data-list="soon"]');
			await carry(t, await cardBy(t, "Записать итоги года", "day"), async () => ({ x: soon.x, y: soon.top + 60 }));
			await t.sleep(700);
			t.expect((await t.oracle.tasks("Soon")).some((task) => task.title === "Записать итоги года" && !task.dated), `into Soon, without a date: ${await line("Записать итоги года")}`);
			t.expect(!(await line("Записать итоги года")).includes("🤔"), "and no longer put off");
			await t.setStop("calendar");
			const scroller = await t.oracle.rect(".tc-canvas");
			await carry(t, await cardBy(t, "Сменить тариф", "day"), async () => ({ x: scroller.x, y: t.platform === "phone" ? 420 : 400 }));
			await t.sleep(700);
			t.expect(/📌 \d{4}-\d\d-\d\d \d\d:\d\d/u.test(await line("Сменить тариф")) && !(await line("Сменить тариф")).includes("🤔"), `onto the timeline, with a time and not put off: ${await line("Сменить тариф")}`);
			t.expect((await rows()).filter((row) => row === "# Decide later").length === 1, `the section goes with its last card: ${JSON.stringify(await rows())}`);
		}
		if (item === "dropped in") {
			const from = await cardBy(t, "Погладить рубашку", "day");
			let held = null;
			await carry(
				t,
				from,
				until(async () => {
					const over = await cardBy(t, "Записать итоги года", "day");
					return { x: from.x, y: over.top + over.height * 0.7 };
				}),
				{ during: async () => (held = await rows()) },
			);
			await t.sleep(600);
			const now = await rows();
			const at = now.indexOf("Погладить рубашку");
			t.expect(now[at - 1] === "Выбрать обои" && now[at + 1] === "# Decide later", `let go in the section, it lands above it: ${JSON.stringify(now)} (held: ${JSON.stringify(held)})`);
			t.expect(!(await line("Погладить рубашку")).includes("🤔"), "and is not put off");
			const before = await t.file();
			const home = await cardBy(t, "Записать итоги года", "day");
			await carry(t, home, async () => ({ x: home.x, y: home.y }));
			await t.sleep(500);
			t.expect((await t.file()) === before, "a put-off card let go at its own place changes nothing");
		}
		if (item === "again and empty") {
			await open("Записать итоги года");
			await press("Decide later");
			await press("Automatically");
			t.expect(/🤔 14 /u.test(await line("Записать итоги года")), `the interval doubles: ${await line("Записать итоги года")}`);
			await open("Сменить тариф");
			await press("Decide later");
			await press(dateAfter(5));
			t.expect((await line("Сменить тариф")).endsWith(`🤔 5 📅 ${dateAfter(5)}`), `to the day picked: ${await line("Сменить тариф")}`);
			same((await rows()).filter((row) => row === "# Decide later"), ["# Decide later"], "empty, the section is gone; Max's own of that name stays");
		}
		if (item === "repeat from a subtask") {
			await open("Собрать сумку");
			await press("Repeat");
			await t.shot("repeat-page");
			await press("Remove repeat");
			await t.sleep(300);
			t.expect(!(await t.file()).includes("🔁"), `the whole task's repeat is taken off: ${await line("Тренировка")}`);
		}
		if (item === "repeat removed") {
			const before = await t.file();
			const from = await cardBy(t, "Тренировка", "day");
			await carry(t, from, until(async () => {
				const under = await cardBy(t, "Переезд", "day");
				return { x: from.x, y: under.top + under.height * 0.6 };
			}));
			await t.sleep(600);
			t.expect(/^\t- \[ \] Тренировка/.test(await line("Тренировка")) && !(await t.file()).includes("🔁"), `under a task it has no repeat: ${await line("Тренировка")} ${JSON.stringify(await rows())}`);
			same(await t.stand("notices()"), ["Repeat removed"], "said once");
			await tap(await t.oracle.rect(".task-calendar > .tc-capsule .tc-undo"));
			await t.sleep(700);
			t.expect((await t.file()) === before, "one Undo brings both back");
		}
	},
};
