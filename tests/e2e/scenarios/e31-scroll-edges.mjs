import { menuButton } from "../lib/menu.mjs";

/** A scroller's fades as the browser draws them now (its mask's two depths), and how far it is scrolled. */
const edges = (t, selector) =>
	t.cdp.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const s = getComputedStyle(el); return { top: parseFloat(s.getPropertyValue("--tc-fade-top")), bottom: parseFloat(s.getPropertyValue("--tc-fade-bottom")), scroll: el.scrollTop, more: el.scrollHeight - el.clientHeight - el.scrollTop }; })()`);
const scrollTo = async (t, selector, to) => {
	await t.cdp.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.scrollTop = ${to === "end" ? "el.scrollHeight" : to}; return 1; })()`);
	await t.sleep(250);
};
/** The cards of a list in its sight, with where each stands. */
const cardsInSight = (t, selector) =>
	t.cdp.eval(`(() => { const l = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [...document.querySelectorAll(${JSON.stringify(selector)} + " .tc-card[data-id]")].map((e) => ({ id: e.dataset.id, title: e.querySelector(".tc-card-title")?.textContent, left: e.getBoundingClientRect().left, top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom })).filter((c) => c.bottom > l.top + 1 && c.top < l.bottom - 80); })()`);

/**
 * The scroll's edges (F65, F66; `docs/plugin/screen.md` «Край прокрутки»): content scrolled under a list's or the
 * calendar's edge fades there, over about half a card, growing in with the first pixels of scroll; a list at its very top
 * shows no fade at the top, one with more below fades at the bottom until its end. A list scrolled stays where it stood
 * when a write changes it.
 */
export default {
	name: "e31-scroll-edges",
	features: ["F65: the scroll's edges fade", "F66: a scrolled list stays where it stood", "#181: never an empty screen over a list with cards", "#182: notes closed, the list stands as before them", "#191: a field with long notes pasted stays, its caret in sight", "#192: a field low on a phone stays over the keyboard"],
	cases: ["list", "calendar", "write", "rows leave at the end", "most rows leave", "notes close", "long notes pasted", "the keyboard comes"],
	async run(t, item) {
		if (item === "list") {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			const rest = await edges(t, list);
			t.expect(rest.top === 0 && rest.bottom > 10, `at its top: no fade over the first card, one at the bottom while more is below: ${JSON.stringify(rest)}`);
			await scrollTo(t, list, 4);
			const little = await edges(t, list);
			t.expect(little.top > 2 && little.top < 8, `the top fade grows in with the first pixels: ${JSON.stringify(little)}`);
			await scrollTo(t, list, 300);
			const far = await edges(t, list);
			t.expect(far.top >= 17 && far.top <= 18, `scrolled on, the fade is half a card deep: ${JSON.stringify(far)}`);
			await scrollTo(t, list, "end");
			const end = await edges(t, list);
			t.expect(end.bottom <= 1.5 && end.more <= 1.5, `at its end, none at the bottom: ${JSON.stringify(end)}`);
			await t.shot("list-edges");
		}
		if (item === "calendar") {
			await t.setStop("calendar");
			const room = ".tc-slide .tc-timeline, .tc-timeline";
			await scrollTo(t, room, 0);
			t.expect((await edges(t, room)).top === 0, "the calendar at its top: no fade there");
			await scrollTo(t, room, 200);
			t.expect((await edges(t, room)).top >= 17, `scrolled, its hours fade under the top: ${JSON.stringify(await edges(t, room))}`);
		}
		if (item === "write") {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			await scrollTo(t, list, 400);
			const before = await t.cdp.eval(`(() => { const l = document.querySelector('[data-list="soon"]').getBoundingClientRect(); const c = [...document.querySelectorAll('[data-list="soon"] .tc-card[data-id]')].find((e) => e.getBoundingClientRect().top > l.top + 100); return { id: c.dataset.id, top: c.getBoundingClientRect().top }; })()`);
			const first = (await t.oracle.tasks("Soon"))[0].title;
			await t.stand(`moveFromOutside(${JSON.stringify(first)}, "backlog", null)`);
			await t.sleep(900);
			const after = await t.cdp.eval(`(() => { const c = document.querySelector('[data-list="soon"] .tc-card[data-id="${before.id}"]'); return c ? c.getBoundingClientRect().top : null; })()`);
			t.expect(after !== null && Math.abs(after - before.top) <= 2, `a task above it moved away from outside, the card under the finger stays where it stood: ${before.top} → ${after}`);
		}
		if (item === "rows leave at the end") {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			await scrollTo(t, list, "end");
			const soon = await t.oracle.tasks("Soon");
			const watched = soon.at(-4).title;
			const top = () => t.cdp.eval(`(() => { const c = [...document.querySelectorAll('[data-list="soon"] .tc-card[data-id]')].find((e) => e.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(watched)}); return c ? c.getBoundingClientRect().top : null; })()`);
			const before = await top();
			for (const task of soon.slice(-2)) await t.stand(`moveFromOutside(${JSON.stringify(task.title)}, "backlog", null)`);
			await t.sleep(900);
			const after = await top();
			t.expect(after !== null && Math.abs(after - before) <= 2, `the last rows gone, the cards above stay where they stood, empty room under them: ${before} → ${after}`);
		}
		if (item === "most rows leave") {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			await scrollTo(t, list, "end");
			for (const task of (await t.oracle.tasks("Soon")).slice(6).reverse()) await t.stand(`moveFromOutside(${JSON.stringify(task.title)}, "backlog", null)`);
			await t.sleep(900);
			const seen = await cardsInSight(t, list);
			const { more } = await edges(t, list);
			t.expect(seen.length > 0 && more >= -1, `most of a scrolled list gone, what is left is in sight: ${seen.length} cards, ${more} under them`);
		}
		if (item === "long notes pasted" || (item === "the keyboard comes" && t.platform === "phone")) {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			await scrollTo(t, list, 300);
			const sight = await cardsInSight(t, list);
			/** The lowest card a finger reaches: on the phone the bar floats over the list's foot. */
			const free = await t.cdp.eval(`(() => ${JSON.stringify(sight.map((one) => one.id))}.filter((id) => { const c = document.querySelector('[data-list="soon"] .tc-card[data-id="' + id + '"]'); const r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.left + 120, (r.top + r.bottom) / 2)); }))()`);
			const card = sight.filter((one) => one.title && free.includes(one.id) && one.bottom < sight.at(-1).bottom).at(-1);
			const press = (at) => (t.platform === "phone" ? t.input.tap(at.x, at.y) : t.input.click(at.x, at.y));
			await press({ x: card.left + 120, y: (card.top + card.bottom) / 2 });
			/** The menu may bring a card low in the list up into sight: the place to come back to is where the list stood as the field opened. */
			await t.sleep(300);
			const before = await cardsInSight(t, list);
			await press(await menuButton(t, "Notes"));
			await t.sleep(500);
			const metrics = (height) => t.cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height, deviceScaleFactor: 3, mobile: true });
			if (item === "the keyboard comes") await metrics(500);
			await t.sleep(500);
			await t.cdp.send("Input.insertText", { text: item === "the keyboard comes" ? "one line" : Array.from({ length: 45 }, (_, i) => `line ${i}`).join("\n") });
			await t.sleep(700);
			const field = await t.cdp.eval(`(() => { const e = document.activeElement?.closest(".tc-quick-row"); if (!e) return null; const l = document.querySelector('[data-list="soon"]').getBoundingClientRect(); return { bottom: e.getBoundingClientRect().bottom, from: l.top, to: l.bottom }; })()`);
			t.expect(field !== null && field.bottom > field.from && field.bottom <= field.to, `the field is there, typed in, its end in sight: ${JSON.stringify(field)}`);
			if (item === "the keyboard comes") await metrics(844);
			await t.sleep(300);
			await press(await t.cdp.eval(`(() => { const h = document.querySelector('[data-list="soon"]').getBoundingClientRect(); return { x: h.left + h.width / 2, y: h.top - 20 }; })()`));
			await t.sleep(1200);
			const after = new Map((await cardsInSight(t, list)).map((one) => [one.id, one.top]));
			const moved = before.filter((one) => !after.has(one.id) || Math.abs(after.get(one.id) - one.top) > 1);
			t.expect(moved.length === 0, `closed, every card stands where it stood: ${JSON.stringify(moved)}`);
		}
		if (item === "notes close") {
			await t.setStop("soon");
			const list = '[data-list="soon"]';
			await scrollTo(t, list, 300);
			const before = await cardsInSight(t, list);
			const titles = new Set((await t.oracle.tasks("Soon")).map((task) => task.title));
			const { title } = before.slice(Math.floor(before.length * 0.6)).find((card) => titles.has(card.title));
			const press = (at) => (t.platform === "phone" ? t.input.tap(at.x, at.y) : t.input.click(at.x, at.y));
			const box = before.find((card) => card.title === title);
			await press({ x: box.left + 120, y: (box.top + box.bottom) / 2 });
			await press(await menuButton(t, "Notes"));
			await t.sleep(500);
			await t.cdp.send("Input.insertText", { text: Array.from({ length: 12 }, (_, i) => `line ${i}`).join("\n") });
			await t.sleep(300);
			const typing = (await cardsInSight(t, list)).filter((card) => before.some((one) => one.id === card.id && Math.abs(one.top - card.top) > 1));
			t.expect(typing.length > 0, "the notes' lines move the list while they are typed");
			await press(await t.cdp.eval(`(() => { const h = document.querySelector('[data-list="soon"]').getBoundingClientRect(); return { x: h.left + h.width / 2, y: h.top - 20 }; })()`));
			await t.sleep(1200);
			const after = new Map((await cardsInSight(t, list)).map((card) => [card.id, card.top]));
			const moved = before.filter((card) => !after.has(card.id) || Math.abs(after.get(card.id) - card.top) > 1);
			t.expect(moved.length === 0, `twelve lines of notes typed and closed, every card stands where it stood: ${JSON.stringify(moved)}`);
		}
	},
};
