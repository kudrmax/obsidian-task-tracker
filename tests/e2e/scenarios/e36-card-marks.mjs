/**
 * The marks on a card (docs/plugin/screen.md «Карточка задачи»; F70–F74): a repeating task wears the repeat's mark by its
 * date, or without a date among the card's marks, two to a column (#87); a task in a project wears its folder, named on the Mac by its tooltip, and a tap on it
 * chooses the project in the filter instead of opening the menu; under the chosen project no card wears it; in Select
 * tasks a tap on it picks the task. A link in a title shows by its word in the accent; the card's tap is the card's, and
 * only the menu's copy opens it (F77, F78).
 */
const card = (title) => `[...document.querySelectorAll('[data-list] .tc-card[data-id]')].find((c) => c.querySelector('.tc-card-title')?.textContent === ${JSON.stringify(title)})`;

export default {
	name: "e36-card-marks",
	features: ["F70", "F71", "F72", "F73", "F74", "F77", "F78", "F114", "F143"],
	cases: ["marks", "labels", "mod-click"],
	async run(t, item) {
		if (item === "labels") return labels(t);
		if (item === "mod-click") return modClick(t);
		await t.setStop("inbox");
		await t.stand('addFromOutside("inbox", "Полить цветы 🔁 every day")');
		await t.stand('addFromOutside("inbox", "Купить краску 🗂️ Дом")');
		await t.stand('addFromOutside("inbox", "Прочитать [[Статья о красках|статью]] вечером")');
		await t.sleep(900);
		const repeat = await t.cdp.eval(`(() => { const c = ${card("Полить цветы")}; return c ? { due: !!c.querySelector(".tc-due"), mark: !!c.querySelector(".tc-marks .tc-meta-repeat") } : null; })()`);
		t.expect(repeat?.mark && !repeat.due, `a repeating task without a date wears the repeat's mark among the card's marks, no date column (F70, #87): ${JSON.stringify(repeat)}`);

		const linked = await t.cdp.eval(`(() => { const c = ${card("Прочитать статью вечером")}; const l = c?.querySelector(".tc-link"); if (!l) return null; const r = l.getBoundingClientRect(); return { word: l.textContent, accent: getComputedStyle(l).color !== getComputedStyle(c.querySelector(".tc-card-title")).color, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		if (t.expect(linked?.word === "статью" && linked.accent, `a link in a title shows by its word in the accent (F77): ${JSON.stringify(linked)}`)) {
			const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
			await tap(linked);
			await t.sleep(700);
			t.expect((await t.stand("opened()")).every((o) => !o.includes("Статья")), "a tap on the card's link opens no note: the card's tap is its menu (F78)");
			const inCopy = await t.cdp.eval(`(() => { const l = document.querySelector(".tc-menu-layer .tc-lifted .tc-link"); if (!l) return null; const r = l.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			if (t.expect(inCopy !== null, "the menu's copy shows the link")) {
				await tap(inCopy);
				await t.sleep(700);
				t.expect((await t.stand("opened()")).includes("note Статья о красках"), `a tap on the copy's link opens its note (F78): ${JSON.stringify(await t.stand("opened()"))}`);
				t.expect(!(await t.cdp.eval(`!!document.querySelector(".tc-menu-layer .tc-panel:not(.is-closing)")`)), "and the menu closes");
			}
		}

		const mark = await t.cdp.eval(`(() => { const m = ${card("Купить краску")}?.querySelector(".tc-project-mark"); if (!m) return null; const r = m.getBoundingClientRect(); const title = ${card("Купить краску")}.querySelector(".tc-card-title").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, name: m.getAttribute("title"), right: r.left >= title.right - 1, height: ${card("Купить краску")}.getBoundingClientRect().height }; })()`);
		if (!t.expect(mark !== null, "a task in a project wears its folder (F71)")) return;
		t.expect(mark.name === "Дом" && mark.right, `the folder stands right of the title, named «Дом» by its tooltip (F71, F73): ${JSON.stringify(mark)}`);
		await t.shot("card-marks");

		if (t.platform === "phone") await t.input.tap(mark.x, mark.y);
		else await t.input.click(mark.x, mark.y);
		await t.sleep(700);
		t.expect(!(await t.cdp.eval(`!!document.querySelector(".tc-menu-layer .tc-panel")`)), "a tap on the folder opens no menu (F72)");
		t.expect((await t.cdp.eval(`document.querySelector(".tc-filter-title")?.textContent ?? null`)) === "Дом", "a tap on the folder chooses its project in the filter (F72)");
		t.expect(await t.cdp.eval(`![...document.querySelectorAll('[data-list] .tc-card[data-id] .tc-project-mark')].some((m) => m.getBoundingClientRect().width > 0)`), "under the chosen project no card wears the folder (F74)");

		const press = async (r) => (t.platform === "phone" ? t.input.tap(r.x, r.y) : t.input.click(r.x, r.y));
		const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
		await press(centre(await t.oracle.rect(".tc-filter-clear")));
		await t.sleep(600);
		await press(centre(await t.oracle.rect(".task-calendar > .tc-capsule:not(.tc-select-capsule) .tc-more-open")));
		await t.sleep(400);
		await press(await t.cdp.eval(`(() => { const b = [...document.querySelectorAll(".tc-panel.is-more button")].find((e) => e.textContent.trim() === "Select tasks"); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`));
		await t.sleep(500);
		const picking = await t.cdp.eval(`(() => { const m = ${card("Купить краску")}?.querySelector(".tc-project-mark"); if (!m) return null; const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		if (!t.expect(picking !== null, "in Select tasks the card still wears its folder")) return;
		await press(picking);
		await t.sleep(500);
		t.expect(await t.cdp.eval(`${card("Купить краску")}?.classList.contains("is-selected") === true`), "in Select tasks a tap on the folder picks the task (F72)");
		t.expect((await t.cdp.eval(`document.querySelector(".tc-filter-title")?.textContent ?? null`)) === null, "and chooses no project");
	},
};

/** A label tapped in a task's menu (F114; docs/plugin/tasks.md «Метки»): set at once, the card over the menu painted, the menu open for the next. */
async function labels(t) {
	await t.cdp.eval(`(async () => { await window.__tcStand.setLabels(["Важно", "Быстро"]); return 1; })()`);
	await t.setStop("inbox");
	await t.stand('addFromOutside("inbox", "Позвонить в банк")');
	await t.sleep(900);
	const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
	const at = await t.cdp.eval(`(() => { const r = ${card("Позвонить в банк")}.getBoundingClientRect(); return { x: r.left + r.width / 3, y: r.top + r.height / 2 }; })()`);
	await tap(at);
	await t.sleep(600);
	const label = (name) => t.cdp.eval(`(() => { const b = [...document.querySelectorAll(".tc-menu-layer .tc-menu-tile")].find((e) => e.querySelector(".tc-menu-tile-label")?.textContent === ${JSON.stringify(name)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, on: b.classList.contains("is-on") }; })()`);
	const first = await label("Важно");
	if (!t.expect(first !== null, "the menu offers the label «Важно»")) return;
	await tap(first);
	await t.sleep(800);
	const line = () => (t.stand("fileText()")).then((f) => f.split("\n").find((l) => l.includes("Позвонить в банк")) ?? "");
	t.expect((await line()).includes("#label/Важно"), `the label is written at once: ${await line()}`);
	t.expect(await t.cdp.eval(`!!document.querySelector(".tc-menu-layer .tc-panel:not(.is-closing)")`), "the menu stays open for the next label (F114)");
	t.expect((await label("Важно"))?.on === true, "its tile is lit");
	t.expect(await t.cdp.eval(`!!document.querySelector(".tc-menu-layer .tc-lifted[data-priority]")`), "the card over the menu is painted");
	await tap(await label("Быстро"));
	await t.sleep(800);
	t.expect((await line()).includes("#label/Быстро") && (await line()).includes("#label/Важно"), `a second label beside the first: ${await line()}`);
}

/** On the Mac a ⌘-click on the folder picks the task as on the rest of the card (F290), choosing no project. */
async function modClick(t) {
	if (t.platform === "phone") return;
	await t.setStop("inbox");
	await t.stand('addFromOutside("inbox", "Купить краску 🗂️ Дом")');
	await t.sleep(900);
	const mark = await t.cdp.eval(`(() => { const m = ${card("Купить краску")}?.querySelector(".tc-project-mark"); const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
	await t.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: mark.x, y: mark.y, button: "left", clickCount: 1, modifiers: 4 });
	await t.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: mark.x, y: mark.y, button: "left", clickCount: 1, modifiers: 4 });
	await t.sleep(500);
	t.expect(await t.cdp.eval(`${card("Купить краску")}?.classList.contains("is-selected") === true`), "a ⌘-click on the folder picks the task (F290)");
	t.expect((await t.cdp.eval(`document.querySelector(".tc-filter-title")?.textContent ?? null`)) === null, "and chooses no project");
}
