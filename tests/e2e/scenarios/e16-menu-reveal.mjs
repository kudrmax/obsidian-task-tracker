import { menuNow, standsOver } from "../lib/menu.mjs";

/**
 * E4, the menu over what shows (the design's «Полная карточка», the plugin's `menuRoom`): a card or a block partly out of
 * its column's sight, tapped, is scrolled into it first, and the copy stands over the whole of it; on the phone the menu
 * keeps out of the safe areas (the status bar, the home indicator), set here as an iPhone's by the browser's override, and out
 * of Obsidian's floating view header and navigation (#104), whose heights Obsidian publishes as --view-top-spacing and
 * --view-bottom-spacing. On the desktop it keeps under the strip at the window's top that drags the window: a press on the
 * copy there moved the window instead of selecting the title (Max, 2026-12-23, #69 again).
 */
export default {
	name: "e16-menu-reveal",
	features: ["E4: the menu over a card partly out of sight, and inside the phone's safe areas"],
	cases: ["list", "calendar", "safe areas", "window strip"],
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		if (item === "list") {
			await t.setStop("inbox");
			/** The list scrolled so its bottom edge runs through the middle of the first card below it, as a person leaves it; the card tapped in its middle, clear of the capsule over the list's corner. */
			await t.cdp.eval(`(() => { const s = document.querySelector('[data-list="inbox"]'); const box = s.getBoundingClientRect(); const c = [...s.querySelectorAll(".tc-card[data-id]")].map((e) => e.getBoundingClientRect()).find((r) => r.top + r.height / 2 > box.bottom); if (c) s.scrollTop += c.top + c.height / 2 - box.bottom; return 1; })()`);
			await t.sleep(300);
			const cut = await t.cdp.eval(`(() => { const s = document.querySelector('[data-list="inbox"]'); const box = s.getBoundingClientRect(); const hit = [...s.querySelectorAll(".tc-card[data-id]")].map((c) => ({ c, r: c.getBoundingClientRect() })).find(({ r }) => r.top < box.bottom - 8 && r.bottom > box.bottom + 4); if (!hit) return null; return { id: hit.c.dataset.id, title: hit.c.querySelector(".tc-card-title").textContent, x: hit.r.left + hit.r.width / 2, y: (hit.r.top + box.bottom) / 2, bottom: box.bottom, top: box.top }; })()`);
			if (!t.expect(cut !== null, "a card cut by the list's bottom edge")) return;
			await tap(cut);
			await t.sleep(t.platform === "phone" ? 600 : 850);
			const menu = await menuNow(t);
			const card = await t.cdp.eval(`(() => { const r = document.querySelector('[data-list="inbox"] .tc-card[data-id="${cut.id}"]').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left }; })()`);
			t.expect(card.bottom <= cut.bottom + 1, `the list scrolled the card into its sight: ${JSON.stringify(card)} edge ${cut.bottom}`);
			/** The block stands over its card, or higher where the room under the card can't take the panel (Decision 120): the copy on the card's left, never under it. */
			t.expect(menu && Math.abs(menu.copy.left - card.left) <= 1 && menu.copy.top <= card.top + 1 && menu.copyText.includes(cut.title), `the copy stands over the card or above it: ${JSON.stringify(menu?.copy)} card ${JSON.stringify(card)}`);
		}
		if (item === "calendar") {
			await t.setClock("12:00");
			await t.cdp.eval(`(async () => { window.__tcStand.step("step-calendar"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
			const room = await t.oracle.rect(".tc-timeline");
			/** «Обед» half under the calendar's top: the calendar scrolled so its top edge runs through the block. */
			await t.cdp.eval(`(() => { const t = document.querySelector(".tc-timeline"); const b = [...document.querySelectorAll("[data-block]")].find((e) => e.textContent.includes("Обед")); const r = b.getBoundingClientRect(); t.scrollTop += r.top - t.getBoundingClientRect().top + r.height / 2; return 1; })()`);
			await t.sleep(300);
			const half = await t.cdp.eval(`(() => { const b = [...document.querySelectorAll("[data-block]")].find((e) => e.textContent.includes("Обед")); const r = b.getBoundingClientRect(); return { x: r.left + 30, y: r.bottom - 6, top: r.top }; })()`);
			t.expect(half.top < room.top, `the block starts above the calendar's sight: ${half.top} < ${room.top}`);
			await tap(half);
			await t.sleep(450);
			const block = await t.cdp.eval(`(() => { const b = [...document.querySelectorAll("[data-block]")].find((e) => e.textContent.includes("Обед")); const r = b.getBoundingClientRect(); return { top: r.top, height: r.height }; })()`);
			const menu = await menuNow(t);
			t.expect(block.top >= room.top - 1, `the calendar scrolled the block into its sight: ${JSON.stringify(block)} room ${room.top}`);
			const stands = menu ? await standsOver(t, menu, block) : null;
			t.expect(menu && stands.ok && Math.abs(menu.copy.height - block.height) <= 1, `the copy is the whole block, over it or higher by what the panel needs: ${JSON.stringify(menu?.copy)} block ${JSON.stringify(block)} room ${JSON.stringify(stands?.room)}`);
		}
		if (item === "safe areas") {
			const set = await t.cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34, left: 0, right: 0 } }).then(() => true, () => false);
			if (!t.expect(set, "the browser takes a safe area override")) return;
			const header = 120;
			await t.cdp.eval(`(() => { document.body.style.setProperty("--view-top-spacing", "${header}px"); return 1; })()`);
			await t.sleep(200);
			await t.setStop("soon");
			const title = (await t.oracle.cards("day"))[0];
			const card = await t.cdp.eval(`(() => { const c = [...document.querySelectorAll('[data-list="day"] .tc-card[data-id]')].find((e) => e.textContent.includes(${JSON.stringify(title)})); const r = c.getBoundingClientRect(); return { x: r.left + 30, y: r.top + r.height / 2 }; })()`);
			await tap(card);
			await t.sleep(450);
			const menu = await menuNow(t);
			const h = await t.cdp.eval("innerHeight");
			const top = Math.max(59, header);
			const bottom = Math.max(34, await t.cdp.eval(`parseFloat(getComputedStyle(document.body).getPropertyValue("--tc-nav-room")) || 0`));
			t.expect(menu && menu.panels.every((p) => p.top >= top + 10 - 1 && p.bottom <= h - bottom - 10 + 1), `every part of the menu inside the safe areas and below Obsidian's header, above its navigation, 10 px in (top ${top}, bottom ${bottom}): ${JSON.stringify(menu?.panels)}`);
			await t.shot("safe-areas");
			await t.cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 0, left: 0, right: 0 } }).catch(() => undefined);
			await t.cdp.eval(`(() => { document.body.style.removeProperty("--view-top-spacing"); return 1; })()`);
		}
		if (item === "window strip" && t.platform !== "phone") {
			const strip = 40;
			/** A window lower than the menu is tall, so the block reaches its top. */
			await t.cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 560, deviceScaleFactor: 1, mobile: false });
			await t.cdp.eval(`(() => { document.body.classList.add("is-frameless", "is-hidden-frameless"); document.body.style.setProperty("--header-height", "${strip}px"); return 1; })()`);
			await t.setStop("inbox");
			/** The lowest card wholly in sight: its menu has the least room under it, so the block goes as high as it may. */
			const low = await t.cdp.eval(`(() => { const s = document.querySelector('[data-list="inbox"]'); const box = s.getBoundingClientRect(); const r = [...s.querySelectorAll(".tc-card[data-id]")].map((c) => c.getBoundingClientRect()).filter((r) => r.bottom < Math.min(box.bottom, innerHeight)).at(-1); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			await tap(low);
			await t.sleep(850);
			const menu = await menuNow(t);
			t.expect(menu && Math.abs(menu.copy.top - (strip + 10)) <= 1, `a tall menu's copy stands right under the strip that drags the window (${strip} px), 10 px in: ${JSON.stringify(menu?.copy)}`);
			const text = await t.cdp.eval(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector(".tc-lifted .tc-card-title")); const b = r.getBoundingClientRect(); return { left: b.left, right: b.right, y: b.top + b.height / 2 }; })()`);
			await t.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: text.left + 1, y: text.y, button: "left", clickCount: 1 });
			await t.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: text.right + 4, y: text.y, button: "left", buttons: 1 });
			await t.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: text.right + 4, y: text.y, button: "left", clickCount: 1 });
			const picked = await t.cdp.eval("getSelection().toString()");
			t.expect(picked.length > 0 && menu.copyText.includes(picked), `the mouse selects the title there: «${picked}»`);
			await t.cdp.eval(`(() => { document.body.classList.remove("is-frameless", "is-hidden-frameless"); document.body.style.removeProperty("--header-height"); return 1; })()`);
			await t.cdp.send("Emulation.clearDeviceMetricsOverride");
		}
	},
};
