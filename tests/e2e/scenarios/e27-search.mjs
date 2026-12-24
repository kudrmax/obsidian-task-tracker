import { cardBy } from "../lib/carry.mjs";
import { menuButton } from "../lib/menu.mjs";

/**
 * «⋯», the search and the Done column (F250–F257, F261; docs/plugin/tasks.md «Поиск», docs/plugin/screen.md «Колёсико»,
 * «Колонка Done»; the design's «Поиск», «Выбор задач»): «⋯» opens its menu over the capsule, Search and Select tasks, and
 * on the desktop Best task; Search opens a field (over the keyboard on the phone, a panel from the top on the Mac, ⌘F there
 * too) whose finds are grouped by list with the found words picked out; nothing typed shows nothing, no find says so; a
 * find picked takes the screen to the task, its card ringed until the screen is touched; a found task of Done brings Done
 * left of Inbox into sight, and a swipe on leaves it for good.
 */
const capsuleMore = ".task-calendar > .tc-capsule:not(.tc-select-capsule) .tc-more-open";

export default {
	name: "e27-search",
	features: ["«⋯» (F261), Search (F250–F256), the Done column (F257), a found Done task outside Two columns (F258)"],
	cases: ["more", "find", "nothing", "done", "done rename", "done notes", "cmd-f", "path", "done by project", "far find"],
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const rows = () => t.cdp.eval(`[...document.querySelectorAll(".tc-panel.is-more .tc-menu-label")].map((e) => e.textContent)`);
		const openMore = async () => {
			await tap(await t.oracle.rect(capsuleMore));
			await t.sleep(400);
		};
		const pressRow = async (words) => {
			const at = await t.cdp.eval(`(() => { const b = [...document.querySelectorAll(".tc-panel.is-more button")].find((e) => e.textContent.trim() === ${JSON.stringify(words)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			if (t.expect(at !== null, `«⋯» offers ${words}`)) await tap(at);
			await t.sleep(450);
		};
		const type = async (text) => {
			await t.cdp.send("Input.insertText", { text });
			await t.sleep(400);
		};
		const searchOpen = () => t.cdp.eval(`!!document.querySelector(".tc-search.is-shown")`);
		const found = () => t.cdp.eval(`[...document.querySelectorAll(".tc-search .tc-search-results .tc-list-item > *, .tc-search .tc-search-results > .tc-search-empty")].map((e) => e.classList.contains("tc-group-head") ? "## " + e.textContent.trim() : e.querySelector(".tc-card-title")?.textContent ?? e.textContent.trim())`);
		const columns = () => t.oracle.columns();
		const ringed = () => t.cdp.eval(`[...document.querySelectorAll(".task-calendar .tc-card.is-found, .task-calendar .tc-block-card.is-found")].map((e) => e.querySelector(".tc-card-title").textContent)`);

		if (item === "more") {
			await openMore();
			const expected = t.platform === "phone" ? ["Search", "Select tasks"] : ["Search", "Select tasks", "Best task", "Find by topic"];
			t.expect(JSON.stringify(await rows()) === JSON.stringify(expected), `«⋯» offers ${expected.join(", ")}: ${JSON.stringify(await rows())}`);
			const panel = await t.oracle.rect(".tc-panel.is-more");
			const capsule = await t.oracle.rect(".task-calendar > .tc-capsule:not(.tc-select-capsule)");
			t.expect(panel && capsule && panel.bottom <= capsule.top && Math.abs(panel.left - capsule.left) < 1.5, `the menu stands over the capsule by its left edge: ${JSON.stringify({ panel, capsule })}`);
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
			await t.sleep(400);
			t.expect((await rows()).length === 0, "Escape closes «⋯»");
			return;
		}

		if (item === "cmd-f") {
			if (t.platform === "phone") return;
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "f", code: "KeyF", windowsVirtualKeyCode: 70, modifiers: 4 });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "f", code: "KeyF", windowsVirtualKeyCode: 70, modifiers: 4 });
			await t.sleep(400);
			t.expect(await searchOpen(), "⌘F opens the search");
			const panel = await t.oracle.rect(".tc-search.is-desk");
			const view = await t.oracle.rect(".task-calendar");
			t.expect(panel && Math.abs(panel.top - view.top - 16) < 1.5 && Math.abs(panel.x - view.x) < 1.5, `the panel hangs 16 under the view's top, in its middle: ${JSON.stringify({ panel, view })}`);
			return;
		}

		if (item === "path") {
			/** A project chosen (F254): each find shows its place among the projects small over its title. */
			await t.setStop("inbox");
			await t.stand('addFromOutside("inbox", "Покрасить стены 🗂️ Ремонт")');
			await t.sleep(800);
			const mark = await t.cdp.eval(`(() => { const c = [...document.querySelectorAll('[data-list] .tc-card[data-id]')].find((e) => e.querySelector('.tc-card-title')?.textContent === "Покрасить стены"); const m = c?.querySelector(".tc-project-mark"); if (!m) return null; const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			if (!t.expect(mark !== null, "the task wears its project's folder")) return;
			await tap(mark);
			await t.sleep(700);
			t.expect((await t.cdp.eval(`document.querySelector(".tc-filter-title")?.textContent ?? null`)) === "Ремонт", "a tap on the folder chooses the project");
			await openMore();
			await pressRow("Search");
			await type("Покрасить");
			const over = await t.cdp.eval(`[...document.querySelectorAll(".tc-search .tc-search-results .tc-card")].map((c) => [c.querySelector(".tc-card-over-text")?.textContent ?? null, c.querySelector(".tc-card-title")?.textContent])`);
			t.expect(over.some(([path, title]) => title?.includes("Покрасить") && path === "Дом › Ремонт"), `under a chosen project a find shows its tree path over its title: ${JSON.stringify(over)}`);
			await t.shot("search-path");
			return;
		}

		if (item === "done by project") {
			/** Outside Two columns no place shows Done (F258): a found task of Done opens on the full screen. */
			await tap(await t.oracle.rect(".tc-view-btn"));
			await t.sleep(400);
			const by = await t.cdp.eval(`(() => { const b = [...document.querySelectorAll(".tc-panel.is-view .tc-menu-row")].find((e) => e.textContent.trim() === "By project"); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			await tap(by);
			await t.sleep(600);
			await openMore();
			await pressRow("Search");
			const title = (await t.oracle.tasks("Done"))[0].title;
			await type(title);
			const row = await t.cdp.eval(`(() => { let inDone = false; for (const e of document.querySelectorAll(".tc-search .tc-search-results .tc-list-item > *")) { if (e.classList.contains("tc-group-head")) inDone = e.textContent.trim() === "Done"; else if (inDone && e.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(title)}) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } } return null; })()`);
			if (!t.expect(row !== null, `«${title}» is found under Done`)) return;
			await tap(row);
			await t.sleep(1000);
			t.expect((await t.cdp.eval(`document.querySelector(".tc-full.is-shown .tc-full-title")?.textContent ?? null`)) === title, `By project: the found Done task opens on the full screen: «${title}»`);
			await t.shot("done-full");
			return;
		}

		await openMore();
		await pressRow("Search");
		t.expect(await searchOpen(), "Search opens the search");
		t.expect((await found()).length === 0, "nothing typed shows nothing");

		if (item === "nothing") {
			await type("щщщщщщ");
			t.expect(JSON.stringify(await found()) === JSON.stringify(["No tasks found"]), `a query with no find says so: ${JSON.stringify(await found())}`);
			if (t.platform === "phone") await tap(await t.oracle.rect(".tc-search-cancel"));
			else await t.input.click(20, 20);
			await t.sleep(400);
			t.expect(!(await searchOpen()), "Cancel or a click beside the panel closes it");
			return;
		}

		/**
		 * The acceptance pass (step 9), on Max's file: a find far down a long list was scrolled to the list's very foot, its card
		 * half under the undo capsule, the wheel and the plus. It stands whole in the list's room, clear of them.
		 */
		if (item === "far find") {
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
			await t.cdp.eval(`(async () => { window.__tcStand.step("step-long-lists"); await new Promise((r) => setTimeout(r, 800)); return 1; })()`);
			await openMore();
			await pressRow("Search");
			const target = { title: "Скоро 58" };
			await type(target.title);
			const row = await t.cdp.eval(`(() => { let inList = false; for (const e of document.querySelectorAll(".tc-search .tc-search-results .tc-list-item > *")) { if (e.classList.contains("tc-group-head")) inList = e.textContent.trim() === "Soon"; else if (inList && e.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(target.title)}) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } } return null; })()`);
			if (!t.expect(row !== null, `«${target.title}» is found under Soon`)) return;
			await tap(row);
			await t.sleep(900);
			const seen = await t.cdp.eval(`(() => { const c = document.querySelector(".task-calendar .tc-card.is-found"); if (!c) return null; const r = c.getBoundingClientRect(); const room = c.closest(".tc-list").getBoundingClientRect(); const foot = Math.min(...[...document.querySelectorAll(".task-calendar > .tc-capsule, .task-calendar > .tc-plus, .task-calendar > .tc-seg")].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.left < r.right && b.right > r.left).map((b) => b.top)); return { top: r.top, bottom: r.bottom, room: room.top, foot }; })()`);
			t.expect(seen && seen.top >= seen.room && seen.bottom <= seen.foot, `the found card stands whole in its list, clear of the controls at the foot: ${JSON.stringify(seen)}`);
			return;
		}

		if (item === "find") {
			const [target] = await t.oracle.tasks("Inbox");
			const word = target.title.split(" ")[1];
			await type(word);
			const list = await found();
			t.expect(list[0] === "## Inbox" && list.includes(target.title), `the finds are grouped by list, Inbox first, with «${target.title}»: ${JSON.stringify(list.slice(0, 6))}`);
			t.expect(await t.cdp.eval(`[...document.querySelectorAll(".tc-search mark.tc-hit")].some((m) => m.textContent.toLowerCase() === ${JSON.stringify(word.toLowerCase())})`), "the found word is picked out");
			if (t.platform === "desktop") {
				const walked = () => t.cdp.eval(`document.querySelector(".tc-search .tc-hit-card.is-picked .tc-card-title")?.textContent ?? null`);
				t.expect((await walked()) === list[1], `the first find is walked to: ${await walked()}`);
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
				await t.sleep(100);
				t.expect((await walked()) === list[1], "the arrows stop at the first");
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
			} else {
				const row = await t.cdp.eval(`(() => { const c = [...document.querySelectorAll(".tc-search .tc-hit-card")].find((e) => e.querySelector(".tc-card-title").textContent === ${JSON.stringify(list[1])}); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
				await tap(row);
			}
			await t.sleep(900);
			t.expect(!(await searchOpen()), "a pick closes the search");
			t.expect(JSON.stringify(await ringed()) === JSON.stringify([list[1]]), `the found card wears the ring: ${JSON.stringify(await ringed())}`);
			t.expect(JSON.stringify(await columns()) === JSON.stringify(["Inbox", "Soon"]), `the screen goes to Inbox: ${JSON.stringify(await t.oracle.columns())}`);
			await tap({ x: (await t.oracle.rect(".task-calendar")).x, y: (await t.oracle.rect(".task-calendar")).top + 20 });
			await t.sleep(300);
			t.expect((await ringed()).length === 0, "a touch of the screen lets the ring go");
			return;
		}

		/** A task of Done: Done comes into sight left of Inbox. */
		const done = (await t.oracle.tasks("Done"))[0].title;
		const view0 = await t.oracle.rect(".task-calendar");
		await type(done);
		const doneRow = await t.cdp.eval(`(() => { let inDone = false; for (const e of document.querySelectorAll(".tc-search .tc-search-results .tc-list-item > *, .tc-search .tc-search-results > .tc-search-empty")) { if (e.classList.contains("tc-group-head")) inDone = e.textContent.trim() === "Done"; else if (inDone && e.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(done)}) { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } } return null; })()`);
		if (!t.expect(doneRow !== null, `«${done}» is found under Done`)) return;
		await tap(doneRow);
		await t.sleep(1000);
		t.expect(JSON.stringify(await columns()) === JSON.stringify(["Done", "Inbox"]), `Done stands left of Inbox: ${JSON.stringify(await t.oracle.columns())}`);
		t.expect((await ringed()).includes(done), `the found card of Done wears the ring: ${JSON.stringify(await ringed())}`);
		if (item === "done rename" || item === "done notes") {
			/** Its card in Done takes the field, as in any list (#196). */
			const field = () => t.cdp.eval(`(() => { const e = document.querySelector('[data-list="done"] .tc-quick-row'); if (!e) return null; const r = e.getBoundingClientRect(); const room = document.querySelector(".task-calendar").getBoundingClientRect(); return { caret: e.contains(document.activeElement), lines: e.querySelectorAll("[contenteditable]").length, inside: r.left >= room.left - 1 && r.right <= room.right + 1 && r.height > 20, stray: document.querySelectorAll(".tc-quick-row").length - 1 }; })()`);
			const card = await cardBy(t, done, "done");
			if (item === "done rename" && t.platform === "desktop") {
				for (const clickCount of [1, 2]) {
					for (const type of ["mousePressed", "mouseReleased"]) await t.cdp.send("Input.dispatchMouseEvent", { type, x: card.x, y: card.y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount });
					await t.sleep(60);
				}
			} else {
				await tap(card);
				await t.sleep(450);
				await tap(await menuButton(t, item === "done rename" ? "Rename" : "Notes"));
			}
			await t.sleep(600);
			const open = await field();
			t.expect(open?.caret && open.inside && open.stray === 0 && open.lines === (item === "done notes" ? 2 : 1), `the field stands on the card in Done, the caret in it: ${JSON.stringify(open)}`);
			await t.shot(item === "done rename" ? "done-rename" : "done-notes");
			await t.cdp.send("Input.insertText", { text: " и ещё" });
			await tap({ x: view0.x, y: view0.top + 20 });
			await t.sleep(600);
			t.expect((await field()) === null, "a tap elsewhere ends it");
			const line = (await t.file()).split("## Done")[1];
			t.expect(line.includes(item === "done rename" ? `[x] ${done} и ещё` : " и ещё"), `written in Done: ${line.slice(0, 300)}`);
			return;
		}
		const pill = await t.cdp.eval(`(() => { const wheel = document.querySelector(".task-calendar > .tc-seg"); const pill = wheel.querySelector(".tc-seg-pill").getBoundingClientRect(); return [...wheel.querySelectorAll(".tc-seg-view .tc-seg-icon")].filter((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; return x > pill.left && x < pill.right; }).map((e) => e.getAttribute("aria-label")); })()`);
		t.expect(pill.length === 1, `at Done the wheel's pill narrows to Inbox alone (F257): ${JSON.stringify(pill)}`);
		const view = await t.oracle.rect(".task-calendar");
		if (t.platform === "phone") await t.input.swipe({ x: view.x + 100, y: view.y }, { x: view.x - 120, y: view.y }, { steps: 8 });
		else {
			await t.input.click(view.x, view.top + 20);
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
		}
		await t.sleep(800);
		t.expect(JSON.stringify(await columns()) === JSON.stringify(["Inbox", "Soon"]), `a swipe on leaves Done for Inbox: ${JSON.stringify(await t.oracle.columns())}`);
		if (t.platform === "phone") await t.input.swipe({ x: view.x - 120, y: view.y }, { x: view.x + 100, y: view.y }, { steps: 8 });
		else await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 });
		await t.sleep(800);
		t.expect(JSON.stringify(await columns()) === JSON.stringify(["Inbox", "Soon"]), `Done is gone until the next search: ${JSON.stringify(await t.oracle.columns())}`);
	},
};
