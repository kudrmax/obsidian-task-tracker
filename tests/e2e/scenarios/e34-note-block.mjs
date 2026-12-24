import { menuButton } from "../lib/menu.mjs";

/** The block a person sees in the note's reading view. */
const BLOCK = ".markdown-reading-view .tc-note-block";

/** The block as it stands: its height, what its list holds and shows, its last card's bottom, its foot's top. */
const blockNow = (t) =>
	t.cdp.eval(`(() => {
		const block = document.querySelector('${BLOCK}');
		if (!block) return null;
		const rows = block.querySelector(".tc-note-rows");
		const cards = [...block.querySelectorAll(".tc-note-rows .tc-card[data-id]")];
		const last = cards.length ? Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)) : null;
		const foot = block.querySelector("button.tc-plus").getBoundingClientRect();
		return { height: block.getBoundingClientRect().height, top: block.getBoundingClientRect().top, scrolls: rows.scrollHeight > rows.clientHeight + 1, cards: cards.length, byProject: !!block.querySelector(".tc-note-rows [data-list=projects]"), last, footTop: foot.top, view: !!block.querySelector("button.tc-view-btn"), tallest: parseFloat(getComputedStyle(block).maxHeight) };
	})()`);

/**
 * A project note's block (F278–F282; `docs/plugin/screen.md` «Блок в заметке проекта»; Decision 176): its project's
 * tasks by project, no calendar; the frame as tall as its tasks, growing with a new one, the note scrolling past it; a very
 * long one scrolls inside the frame, which stops at the tallest a block may be. Its bottom row: Undo, the view button with
 * the note's own modes, the plus.
 */
export default {
	name: "e34-note-block",
	features: ["F278–F282: a project note's block, as tall as its tasks"],
	cases: ["as tall as its tasks", "a long one scrolls inside", "by project and the view button", "a new section's name in a long block"],
	async run(t, item) {
		if (item === "as tall as its tasks") {
			/** A project's block as the plugin mounts it: «Отпуск», with one task of its own. */
			await t.stand('step("step-one-column")');
			await t.stand('openNote("Отпуск")');
			await t.stand('addFromOutside("inbox", "Взять палатку 🗂️ Отпуск")');
			await t.sleep(1200);
			const before = await blockNow(t);
			t.expect(before && before.cards > 0 && !before.scrolls && before.height < before.tallest, `a short block is as tall as its tasks, nothing scrolls in it: ${JSON.stringify(before)}`);
			t.expect(before.last !== null && before.last <= before.footTop, `its last card stands over its bottom row: ${JSON.stringify(before)}`);
			await t.stand('addFromOutside("inbox", "Купить карту 🗂️ Отпуск")');
			const after = await t.waitFor(async () => {
				const now = await blockNow(t);
				return now && now.cards > before.cards ? now : null;
			});
			t.expect(!!after && after.height > before.height + 20 && after.height < before.height + 60, `a new task makes the block a card taller: ${before.height} → ${after?.height}`);
			await t.shot("note-short");
		}

		if (item === "a long one scrolls inside") {
			await t.stand("openNote()");
			await t.sleep(1500);
			const now = await blockNow(t);
			t.expect(now && Math.abs(now.height - now.tallest) <= 1 && now.scrolls, `a long block stops at the tallest a block may be and scrolls inside: ${JSON.stringify(now)}`);
			await t.shot("note-long");
		}

		if (item === "a new section's name in a long block") {
			/** The name's field stands at the list's end, out of the frame: the block scrolls to it (#199). */
			await t.stand("openNote()");
			await t.sleep(1500);
			const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
			const card = await t.cdp.eval(`(() => { const r = document.querySelector('${BLOCK} .tc-card[data-id]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			await tap(card);
			await t.sleep(500);
			await tap(await menuButton(t, "Section"));
			await t.sleep(400);
			await tap(await menuButton(t, "New section"));
			await t.sleep(700);
			const seen = await t.cdp.eval(`(() => {
				const field = document.querySelector('${BLOCK} .tc-new-section');
				if (!field) return null;
				const box = field.getBoundingClientRect();
				const block = document.querySelector('${BLOCK}').getBoundingClientRect();
				const foot = document.querySelector('${BLOCK} button.tc-plus').getBoundingClientRect();
				return { caret: field.contains(document.activeElement), top: box.top, bottom: box.bottom, from: Math.max(0, block.top), to: Math.min(innerHeight, foot.top) };
			})()`);
			t.expect(seen?.caret && seen.top >= seen.from && seen.bottom <= seen.to, `the new section's name is typed in sight: ${JSON.stringify(seen)}`);
			await t.shot("note-new-section");
			/** The plus's field stands at the end of the list too, and each one after Enter. */
			await t.stand("openNote()");
			await t.sleep(1500);
			await tap(await t.oracle.rect(`${BLOCK} button.tc-plus`).then((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })));
			for (const text of ["Первая", "Вторая"]) {
				await t.sleep(700);
				const field = await t.cdp.eval(`(() => { const e = document.querySelector('${BLOCK} .tc-quick-row'); if (!e) return null; const r = e.getBoundingClientRect(); const rows = document.querySelector('${BLOCK} .tc-note-rows').getBoundingClientRect(); return { caret: e.contains(document.activeElement), top: r.top, bottom: r.bottom, from: rows.top, to: Math.min(innerHeight, rows.bottom) }; })()`);
				t.expect(field?.caret && field.top >= field.from - 1 && field.bottom <= field.to + 1, `the new task's field is typed in sight: ${JSON.stringify(field)}`);
				await t.cdp.send("Input.insertText", { text });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
			}
		}

		if (item === "by project and the view button") {
			await t.stand('step("step-one-column")');
			await t.stand("openNote()");
			await t.sleep(1200);
			const now = await blockNow(t);
			t.expect(now.byProject, `the block shows its project's tasks by project: ${JSON.stringify(now)}`);
			t.expect(now.view, "the view button stands in the block's bottom row");
			t.expect((await t.oracle.rect(`${BLOCK} .tc-timeline`)) === null, "no calendar in the block");
			const button = await t.oracle.rect(`${BLOCK} button.tc-view-btn`);
			if (t.platform === "phone") await t.input.tap(button.left + button.width / 2, button.top + button.height / 2);
			else await t.input.click(button.left + button.width / 2, button.top + button.height / 2);
			const menu = await t.waitFor(() => t.cdp.eval(`(() => { const p = document.querySelector(".tc-panel.is-view"); return p ? [...p.querySelectorAll(".tc-menu-row")].map((r) => r.textContent) : null; })()`));
			t.expect(JSON.stringify(menu) === JSON.stringify(["By project"]), `the block's View offers the note's one mode, By project (Decisions 165, 176): ${JSON.stringify(menu)}`);
			await t.shot("note-view");
		}
	},
};
