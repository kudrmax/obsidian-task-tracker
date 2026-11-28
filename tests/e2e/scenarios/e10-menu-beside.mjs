import { cardBy } from "../lib/carry.mjs";
import { menuNow } from "../lib/menu.mjs";

/**
 * Max, 2026-11-28: with a task's menu open on the desktop, a click on the dimmed room right of the panel and under the
 * task's copy (the copy as wide as the list, the panel narrower) left the menu open. The menu's block, the frame of the
 * copy and the panel, took the press itself, so Floating UI counted it inside. Only what a menu draws (its copy, its
 * panel) holds a press; anywhere else on the dimmed screen a press reaches the backdrop and closes the menu. Every kind
 * of menu is probed over the whole window, and the very spot of Max's click is clicked.
 */
export default {
	name: "e10-menu-beside",
	features: ["E4: a press beside the menu closes it (F110, Decision 120; Max, 2026-11-28)"],
	cases: ["list", "calendar", "view", "more"],
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		/** Points of the dimmed window, outside the boxes of the menu's copy and panel, where a press lands on the menu's own layer. */
		const holes = () =>
			t.cdp.eval(`(() => {
				const found = [];
				const drawn = [...document.querySelectorAll(".tc-menu-over, .tc-panel, .tc-control-copy")].map((e) => e.getBoundingClientRect());
				const onDrawn = (x, y) => drawn.some((r) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1);
				for (let y = 4; y < innerHeight; y += 12)
					for (let x = 4; x < innerWidth; x += 12) {
						const el = document.elementFromPoint(x, y);
						if (!el || !el.closest(".tc-level, .tc-menu-block, .tc-popover, [role=menu]")) continue;
						if (onDrawn(x, y)) continue;
						found.push({ x, y, on: el.className });
					}
				return found;
			})()`);
		const probe = async (what) => {
			await t.sleep(450);
			const open = await t.cdp.eval(`!!document.querySelector(".tc-menu-layer.is-shown, .tc-panel.is-shown")`);
			t.expect(open, `${what}: the menu opened`);
			const found = await holes();
			t.expect(found.length === 0, `${what}: no press beside the menu's copy and panel lands on the menu (${found.length}): ${JSON.stringify(found.slice(0, 6))}`);
		};
		const gone = async (what) => {
			await t.sleep(450);
			t.expect(!(await t.cdp.eval(`!!document.querySelector(".tc-menu-layer .tc-panel")`)), `${what} closes the menu`);
		};

		if (item === "list") {
			await t.setStop("soon");
			const card = await cardBy(t, (await t.oracle.cards("day"))[2], "day");
			await tap(card);
			await probe("a list's task");
			const open = await menuNow(t);
			const panel = open.panels[0];
			/** The block's room the copy or the panel leaves: right of a narrower panel under the copy (Max's spot, the desktop), or beside a narrower copy over the panel (the phone's half-width list). */
			if (open.copy.right > panel.right + 30) {
				await tap({ x: Math.min(panel.right + 24, open.copy.right - 6), y: panel.top + 40 });
				await gone("a press right of the panel, under the copy (Max's spot)");
			} else {
				t.expect(open.copy.left > panel.left + 30, `the copy is narrower than the panel and stands right of its edge: copy ${JSON.stringify(open.copy)} panel ${JSON.stringify(panel)}`);
				await tap({ x: open.copy.left - 20, y: open.copy.top + open.copy.height / 2 });
				await gone("a press left of the copy, over the panel");
			}
			/** The 12 px gap between the copy and the panel, by the mouse: a finger's tap there is the copy's or the panel's (the touch's own reach). */
			if (t.platform === "desktop") {
				await tap(card);
				await t.sleep(450);
				const again = await menuNow(t);
				await tap({ x: again.panels[0].left + 40, y: again.copy.bottom + 6 });
				await gone("a click in the gap between the copy and the panel");
			}
		}
		if (item === "calendar") {
			await t.setClock("12:00");
			await t.cdp.eval(`(async () => { window.__tcStand.step("step-calendar"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
			await t.cdp.eval(`(() => { const el = [...document.querySelectorAll("[data-block]")].find((b) => b.textContent.includes("Обед")); el.scrollIntoView({ block: "start" }); return 1; })()`);
			await t.sleep(300);
			const block = await t.cdp.eval(`(() => { const el = [...document.querySelectorAll("[data-block]")].find((b) => b.textContent.includes("Обед")); const r = el.getBoundingClientRect(); return { x: r.left + 20, y: r.top + 12 }; })()`);
			await tap(block);
			await probe("a calendar's task");
			await tap({ x: 8, y: 8 });
			await gone("a press in the window's corner");
			const event = await t.cdp.eval(`(() => { const el = [...document.querySelectorAll("[data-event] .tc-event-label")].find((b) => b.closest("[data-event]").textContent.includes("Встреча с дизайнером")); const r = el.getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 }; })()`);
			await tap(event);
			await probe("an event");
			const open = await menuNow(t);
			const panel = open.panels[0];
			const room = await t.cdp.eval("innerWidth");
			const right = panel.right > open.copy.right + 30 ? { x: open.copy.right + 16, y: open.copy.top + open.copy.height / 2 } : { x: Math.min(room - 6, panel.right + 24), y: panel.top + panel.height / 2 };
			await tap(right);
			await gone("a press beside the event's copy and panel");
		}
		if (item === "view") {
			await t.setStop("soon");
			await tap(await t.oracle.rect(".tc-view-btn"));
			await probe("the view menu");
			await tap({ x: 8, y: 8 });
			await t.sleep(450);
			t.expect(!(await t.cdp.eval(`!!document.querySelector(".tc-panel.is-view")`)), "a press beside the view menu closes it");
		}
		if (item === "more") {
			await t.setStop("soon");
			await tap(await t.oracle.rect(".task-calendar > .tc-capsule:not(.tc-select-capsule) .tc-more-open"));
			await probe("the ⋯ menu");
			await tap({ x: 8, y: 8 });
			await t.sleep(450);
			t.expect(!(await t.cdp.eval(`!!document.querySelector(".tc-panel.is-more")`)), "a press beside the ⋯ menu closes it");
		}
	},
};
