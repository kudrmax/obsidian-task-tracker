/**
 * Looks found by QA (2026-12-24): the copy over a task's menu is as tall as its card, its marks level with each other as
 * on the card (#141, #142), and no Obsidian tooltip is drawn under the menu's blur (#137); the circle of Select tasks
 * takes the progress dot's place (#139); the menu for picked tasks parts its groups with the thin line of a task's menu
 * (#140); on the full screen a new subtask's text starts where the others' titles do (#143), and the labels' panel lets
 * nothing under it show through (#144).
 */
const MARKS = [".tc-project-mark", ".tc-marks", ".tc-due", ".tc-stage-mark"];
/** The heights of `el`'s marks' middles from its top, and its own height. */
const measure = `(el) => { const top = el.getBoundingClientRect().top; const marks = {}; for (const m of ${JSON.stringify(MARKS)}) { const r = el.querySelector(m)?.getBoundingClientRect(); if (r) marks[m] = r.top + r.height / 2 - top; } return { height: el.getBoundingClientRect().height, marks }; }`;
const shown = `[...document.querySelectorAll('[data-list] .tc-card[data-id]')].filter((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top > 0 && r.bottom < innerHeight * 0.8; })`;
const card = (title) => `(${shown}).find((c) => c.textContent.includes(${JSON.stringify(title)}))`;

export default {
	name: "e45-copy-and-circle",
	features: ["F110", "F137", "F145", "F185", "F241"],
	async run(t) {
		const press = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const middle = (expression) => t.cdp.eval(`(() => { const r = (${expression})?.getBoundingClientRect(); return r ? { x: r.left + r.width / 3, y: r.top + r.height / 2 } : null; })()`);
		const escape = async () => {
			for (const type of ["keyDown", "keyUp"]) await t.cdp.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
		};
		await t.cdp.eval(`(async () => { await window.__tcStand.setLabels(["Важно"]); return 1; })()`);
		await t.setStop("inbox");
		await t.stand('addFromOutside("inbox", "Со счётчиком 🗂️ Дом\\n\\t- [ ] Шаг")');
		await t.stand('addFromOutside("inbox", "Свёрнутая 🗂️ Дом 📁\\n\\t- [ ] Первый шаг")');
		await t.stand('addFromOutside("inbox", "Рядом\\n- [/] В работе")');
		await t.sleep(900);
		for (const title of ["Со счётчиком", "Первый шаг"]) {
			const at = await middle(card(title));
			if (!t.expect(at !== null, `the card «${title}» is on the screen`)) return;
			const own = await t.cdp.eval(`(${measure})(${card(title)})`);
			t.expect(Object.keys(own.marks).length === 2, `«${title}» wears its folder and its counter: ${JSON.stringify(own)}`);
			await press(at);
			await t.sleep(600);
			const copy = await t.cdp.eval(`(${measure})(document.querySelector(".tc-menu-over > .tc-lifted"))`);
			t.expect(Math.abs(copy.height - own.height) < 0.6, `the copy of «${title}» is as tall as its card (#141): ${copy.height}, ${own.height}`);
			for (const mark of Object.keys(own.marks)) t.expect(Math.abs(copy.marks[mark] - own.marks[mark]) < 0.6, `${mark} of the copy of «${title}» stands as on the card (#142): ${copy.marks[mark]}, ${own.marks[mark]}`);
			t.expect((await t.cdp.eval(`getComputedStyle(document.querySelector(".tc-menu-block")).getPropertyValue("--no-tooltip").trim()`)) === "true", "Obsidian draws no tooltip for the menu's name (#137)");
			await escape();
			await t.sleep(500);
		}

		await press(await middle(`document.querySelector(".task-calendar > .tc-capsule:not(.tc-select-capsule) .tc-more-open")`));
		await t.sleep(400);
		await press(await middle(`[...document.querySelectorAll(".tc-panel.is-more button")].find((e) => e.textContent.trim() === "Select tasks")`));
		await t.sleep(500);
		const dots = await t.cdp.eval(`[...document.querySelectorAll('.tc-list.is-pickable .tc-card[data-status="inProgress"]')].map((c) => getComputedStyle(c, "::before").opacity)`);
		t.expect(dots.length > 0 && dots.every((o) => o === "0"), `in Select tasks no progress dot stands by a circle (#139): ${JSON.stringify(dots)}`);
		await press(await middle(card("Со счётчиком")));
		await t.sleep(400);
		await press(await middle(`document.querySelector("button.tc-select-menu")`));
		await t.sleep(600);
		const lines = await t.cdp.eval(`[...document.querySelectorAll(".tc-panel.is-bulk > * + *")].map((g) => parseFloat(getComputedStyle(g).borderTopWidth))`);
		t.expect(lines.length > 2 && lines.every((w) => w <= 1), `the picked tasks' menu parts its groups with a thin line (#140): ${JSON.stringify(lines)}`);
		await t.shot("bulk");
		await escape();
		await t.sleep(400);
		await escape();
		await t.sleep(500);

		await press(await middle(card("Со счётчиком")));
		await t.sleep(600);
		await press(await middle(`[...document.querySelectorAll(".tc-menu-layer button")].find((e) => e.textContent.trim() === "Open full screen" || e.getAttribute("aria-label") === "Open full screen")`));
		await t.sleep(700);
		await press(await middle(`document.querySelector(".tc-full button.tc-plus")`));
		await t.sleep(600);
		await t.cdp.send("Input.insertText", { text: "Второй" });
		await t.sleep(300);
		const starts = await t.cdp.eval(`(() => { const field = document.querySelector(".tc-full-list .tc-quick-field"); return { typed: field.getBoundingClientRect().left + parseFloat(getComputedStyle(field).paddingLeft), title: document.querySelector(".tc-full-list .tc-card-title").getBoundingClientRect().left }; })()`);
		t.expect(Math.abs(starts.typed - starts.title) < 0.6, `a new subtask's text starts where the titles do (#143): ${JSON.stringify(starts)}`);
		await press(await middle(`document.querySelector(".tc-bar-flag")`));
		await t.sleep(500);
		const ground = await t.cdp.eval(`getComputedStyle(document.querySelector(".tc-quick-panel")).backgroundColor`);
		t.expect(/^rgb\(/.test(ground), `the labels' panel stands on an opaque ground (#144): ${ground}`);
		await t.shot("labels-panel");
	},
};
