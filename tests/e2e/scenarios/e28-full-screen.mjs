import { cardBy } from "../lib/carry.mjs";
import { menuButton, menuNow } from "../lib/menu.mjs";

/**
 * Step 7, batch C: the full-screen task (F239–F249; the design's «Задача на весь экран»): Open full screen in the menu
 * shows the title, every subtask as a tree and the notes; a circle ticks a subtask done and leaves it struck in place,
 * the counter following; a subtask's menu opens over its card and its Open full screen goes a level in, its task over its
 * title leading back up; the plus types a new last subtask; Close (and Escape on the Mac) returns to the main screen.
 *
 * The acceptance pass (step 9), on Max's file: the circles stood invisible, Select tasks' hidden circle of the main
 * screen (opacity 0) taken by the full screen's tick, which bore its name; each row shows its circle.
 */
export default {
	name: "e28-full-screen",
	features: ["Step 7 C: the full-screen task (F239–F249)"],
<<<<<<< HEAD
	cases: ["tree and circles", "levels and close", "done and moved", "a done subtask's menu", "plus", "notes in the copy", "keys"],
=======
	cases: ["tree and circles", "levels and close", "done and moved", "plus", "notes in the copy", "keys", "typing ends"],
>>>>>>> origin/master
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const key = async (k, code = k, vk = 0) => {
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
		};
		const press = async (words) => {
			const at = await menuButton(t, words);
			if (!t.expect(at !== null, `the menu shows «${words}»: ${JSON.stringify((await menuNow(t))?.words)}`)) return;
			await tap(at);
			await t.sleep(400);
		};
		const at = (selector, index = 0) => t.cdp.eval(`(() => { const b = document.querySelectorAll(${JSON.stringify(selector)})[${index}]; if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		const pressAt = async (selector, index = 0) => {
			const p = await at(selector, index);
			if (!t.expect(p !== null, `${selector} shows`)) return;
			await tap(p);
			await t.sleep(400);
		};
		const sheet = () =>
			t.cdp.eval(`(() => { const s = document.querySelector(".tc-full.is-shown"); if (!s) return null; return { title: s.querySelector(".tc-full-title")?.textContent ?? null, parent: s.querySelector(".tc-full-parent-text")?.textContent ?? null, rows: [...s.querySelectorAll(".tc-full-list > .tc-card")].map((c) => ({ title: c.querySelector(".tc-card-title")?.textContent, depth: Number(getComputedStyle(c).getPropertyValue("--tc-level") || 0), done: c.dataset.mark === "done", struck: getComputedStyle(c.querySelector(".tc-card-title")).textDecorationLine === "line-through", count: c.querySelector(".tc-count")?.textContent ?? null })), notes: !!s.querySelector(".tc-full-desc") }; })()`);
		if (item === "notes in the copy") {
			await t.setStop("soon");
			const card = await cardBy(t, "Задача с описанием", "day");
			if (!t.expect(card !== null, "the task with notes shows")) return;
			await tap(card);
			await t.sleep(500);
			await pressAt(".tc-copy-notes .tc-notes");
			const full = await sheet();
			t.expect(full?.title === "Задача с описанием" && (await menuNow(t)) === null, `a tap on the notes in the menu's copy opens the task full screen (F129): ${JSON.stringify(full)}`);
			return;
		}
		await t.stand(`step("step-subtasks")`);
		await t.sleep(700);
		await t.setStop("inbox");
		const card = await cardBy(t, "Спланировать отпуск", "inbox");
		if (!t.expect(card !== null, "the task shows")) return;
		await tap(card);
		await t.sleep(450);
		await press("Open full screen");
		const first = await sheet();
		t.expect(first?.title === "Спланировать отпуск" && first.parent === null && first.notes, `the task over the whole screen, its notes' editor: ${JSON.stringify(first)}`);
		t.expect(JSON.stringify(first?.rows.map((r) => [r.title, r.depth])) === JSON.stringify([["Выбрать даты", 0], ["Купить билеты", 0], ["Сравнить цены", 1], ["Забронировать отель", 0]]), `every subtask as a tree: ${JSON.stringify(first?.rows)}`);
		if (item === "tree and circles") {
			await t.shot("full-screen");
			const seen = await t.cdp.eval(`[...document.querySelectorAll(".tc-full-list .tc-pick")].map((p) => { let o = 1; for (let e = p; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return +o.toFixed(2); })`);
			t.expect(seen.length === 4 && seen.every((o) => o === 1), `every subtask shows its circle: ${JSON.stringify(seen)}`);
			await pressAt(".tc-full-list .tc-pick", 0);
			await t.sleep(300);
			const ticked = await sheet();
			t.expect(ticked?.rows[0].done && ticked.rows[0].struck && ticked.rows[0].title === "Выбрать даты", `the circle fills, the title struck, the row in its place: ${JSON.stringify(ticked?.rows[0])}`);
			t.expect((await t.file()).includes("- [x] Выбрать даты"), "written done");
			await t.shot("full-screen-ticked");
			await pressAt(".tc-full-list .tc-pick", 2);
			await t.sleep(300);
			const parent = (await sheet())?.rows[1];
			t.expect(parent?.count === "1/1", `the counter of the subtask with subtasks follows at once: ${JSON.stringify(parent)}`);
		}
		if (item === "levels and close") {
			await pressAt(".tc-full-list > .tc-card", 1);
			t.expect((await menuNow(t)) !== null, "a tap on a subtask opens its menu");
			await press("Open full screen");
			const inner = await sheet();
			t.expect(inner?.title === "Купить билеты" && inner.parent === "Спланировать отпуск", `a level in, its task over its title: ${JSON.stringify(inner)}`);
			await pressAt(".tc-full-parent");
			t.expect((await sheet())?.title === "Спланировать отпуск", "the task over the title leads a level up");
			if (t.platform === "desktop") await key("Escape", "Escape", 27);
			else await pressAt(".tc-sheet-bar > button");
			await t.sleep(400);
			t.expect((await sheet()) === null && !(await t.cdp.eval(`!!document.querySelector(".tc-full")`)), `${t.platform === "desktop" ? "Escape" : "Close"} returns to the main screen`);
		}
		if (item === "done and moved") {
			/** A subtask done from its own full screen gives way to its task; that one moved, to the main screen (F248, #197). */
			await pressAt(".tc-full-list > .tc-card", 1);
			await press("Open full screen");
			t.expect((await sheet())?.title === "Купить билеты", "a level in");
			await pressAt(".tc-full .tc-more-open");
			await press("Done");
			await t.sleep(500);
			const under = await sheet();
			t.expect(under?.title === "Спланировать отпуск" && under.rows[1].done, `Done falls back to the task over it, the subtask struck there: ${JSON.stringify(under)}`);
			await pressAt(".tc-full .tc-more-open");
			await press("Tomorrow");
			await t.sleep(500);
			t.expect((await sheet()) === null && (await menuNow(t)) === null, `Tomorrow closes the screen: ${JSON.stringify(await sheet())}`);
		}
		if (item === "a done subtask's menu") {
			/** A done subtask stays under its task: its menu offers no day to put it off to (#205). */
			const offered = async () => {
				await pressAt(".tc-full-list > .tc-card", 0);
				const words = (await menuNow(t))?.words ?? [];
				return { menu: words, days: ["Today", "Tomorrow", "Pick a date"].filter((day) => words.some((word) => word.includes(day))) };
			};
			const open = await offered();
			t.expect(open.days.length === 3, `an open subtask's menu offers its days: ${JSON.stringify(open)}`);
			await press("Done");
			await t.sleep(300);
			t.expect((await sheet())?.rows[0].done, "the subtask struck in its place");
			const done = await offered();
			await t.shot("full-screen-done-menu");
			t.expect(done.menu.some((word) => word.includes("Rename")) && done.days.length === 0, `a done subtask's menu offers no day: ${JSON.stringify(done)}`);
		}
		if (item === "keys") {
			if (t.platform !== "desktop") return;
			/** A frame between the presses, as a hand's: Floating UI's focus guard hands the focus round on the next frame, and a Tab within the same frame went past it to the page. */
			for (let i = 0; i < 12; i++) {
				await key("Tab", "Tab", 9);
				await t.sleep(40);
			}
			t.expect(await t.cdp.eval(`!!document.activeElement?.closest(".tc-full")`), "Tab goes round the sheet's own controls");
			/** Tabbed into the notes, the bottom row gives way to Done: Done puts the typing away. */
			if (await t.cdp.eval(`!!document.querySelector(".tc-full.is-typing")`)) await pressAt(".tc-sheet-bar > button:last-child");
			await pressAt(".tc-full .tc-more-open");
			await press("Delete");
			const asked = await menuNow(t);
			t.expect(asked?.question?.startsWith("Delete"), `Delete asks: ${JSON.stringify(asked?.question)} focus ${asked?.focused}`);
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
			await t.sleep(600);
			t.expect(!(await t.file()).includes("Спланировать отпуск"), "the menu over the sheet takes the keys: Enter confirms Delete");
			t.expect((await sheet()) === null, "the task gone, the sheet closes");
		}
		if (item === "typing ends") {
			/** A field ended by a key goes without a blur: the bottom row comes back, the focus stays on the sheet, Escape closes it. */
			if (t.platform !== "desktop") return;
			const now = () => t.cdp.eval(`({ field: !!document.querySelector(".tc-full .tc-entry"), typing: !!document.querySelector(".tc-full.is-typing"), under: !!document.activeElement?.closest(".task-calendar .tc-card, .tc-drag-source") && !document.activeElement.closest(".tc-full") })`);
			const ended = (state) => !state.field && !state.typing && !state.under;
			const enter = async () => {
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
				await t.sleep(500);
			};
			for (const by of ["Enter", "Escape"]) {
				await pressAt(".tc-full .tc-more-open");
				await press("Rename");
				t.expect((await now()).field, "Rename makes the title a field");
				await t.cdp.send("Input.insertText", { text: "!" });
				if (by === "Enter") await enter();
				else await key("Escape", "Escape", 27);
				await t.sleep(500);
				const state = await now();
				t.expect(ended(state), `${by} ends the typing: ${JSON.stringify(state)}`);
			}
			await pressAt(".tc-full button.tc-plus");
			await enter();
			const blank = await now();
			t.expect(ended(blank), `Enter on a blank new subtask ends the typing: ${JSON.stringify(blank)}`);
			await key("Escape", "Escape", 27);
			await t.sleep(400);
			t.expect((await sheet()) === null, "Escape then closes the screen");
		}
		if (item === "plus") {
			await pressAt(".tc-full button.tc-plus");
			t.expect(await t.cdp.eval(`document.activeElement?.closest(".tc-full-list") !== null`), "the plus opens a field last among the subtasks");
			await t.cdp.send("Input.insertText", { text: "Взять зарядку" });
			await key("Enter", "Enter", 13);
			await t.sleep(500);
			const rows = (await sheet())?.rows.map((r) => r.title) ?? [];
			t.expect(rows[rows.length - 1] === "Взять зарядку", `written as the last subtask: ${JSON.stringify(rows)}`);
			t.expect(/Забронировать отель\n\t- \[ \] Взять зарядку/.test(await t.file()), "in the file under the task");
			await t.shot("full-screen-plus");
		}
	},
};
