import { calendarTools } from "../lib/calendar.mjs";

/**
 * A crowded day (the stand's `step-crowded-day`): an event's menu stands right under its copy, the copy the whole of what
 * the calendar shows of the event, however long it is (#152); a task over many overlapping events keeps the width its
 * title is read in (#153); an event's title holding to the calendar's top shows nothing beside a card lying on it (#159).
 */
export default {
	name: "e46-crowded-day",
	features: ["F90: an event's menu under its whole copy (#152)", "F87: a card over many events keeps its least width (#153)", "E3: no sliver of a title beside a card (#159)"],
	async run(t) {
		await t.setClock("06:00");
		const cal = calendarTools(t);
		const open = async (zoom) => {
			await t.cdp.eval(`(() => { localStorage.setItem("task-calendar-stand:device", JSON.stringify({ zoom: ${zoom} })); return 1; })()`);
			await t.open();
			await t.cdp.eval(`(async () => { await window.__tcStand.step("step-crowded-day"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		};
		for (const zoom of [56, 160]) {
			await open(zoom);
			for (const title of ["Конференция", "Завтрак", "Ночной поезд"]) {
				const at = await t.cdp.eval(`(() => { const e = [...document.querySelectorAll(".tc-timeline .tc-event")].find((e) => e.textContent === ${JSON.stringify(title)}); e.querySelector(".tc-item-title").scrollIntoView({ block: "center" }); const r = e.querySelector(".tc-item-title").getBoundingClientRect(); return { x: r.left + 12, y: r.top + r.height / 2 }; })()`);
				await t.sleep(150);
				await cal.tap(at);
				await t.sleep(500);
				const menu = await t.cdp.eval(`(() => {
					const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
					const e = [...document.querySelectorAll(".tc-timeline .tc-event")].find((e) => e.textContent === ${JSON.stringify(title)});
					const room = box(document.querySelector(".tc-timeline"));
					const block = box(e.querySelector(".tc-event-block"));
					return { copy: box(document.querySelector(".tc-menu-over .tc-event")), panel: box(document.querySelector(".tc-panel.is-event")), shown: Math.min(block.bottom, room.bottom) - Math.max(block.top, room.top), window: innerHeight };
				})()`);
				const label = `${title} at ${zoom} px an hour: ${JSON.stringify(menu)}`;
				t.expect(menu.copy && menu.panel && Math.abs(menu.panel.top - menu.copy.bottom - 12) <= 1, `the menu right under the copy: ${label}`);
				t.expect(menu.panel?.height >= 44 && menu.panel.bottom <= menu.window, `the menu whole in the window: ${label}`);
				t.expect(Math.abs(menu.copy?.height - menu.shown) <= 1 || menu.copy?.height >= menu.window - 44 - 12 - 120, `the copy what the calendar shows of the event: ${label}`);
				await t.shot(`menu-${zoom}-${title}`);
				await t.cdp.eval(`(() => { document.querySelector(".tc-backdrop").click(); return 1; })()`);
				await t.sleep(400);
			}
		}

		await open(56);
		await cal.scrollTo(8 * 60 - 5 * 60, 60);
		await t.sleep(200);
		const deep = await cal.blockBy("Забрать посылку");
		t.expect(deep && deep.right - deep.left >= 96, `a card over six events keeps its least width: ${JSON.stringify(deep)}`);
		await t.shot("deep");

		await open(160);
		const card = await cal.blockBy("Собрать чемодан");
		await t.cdp.eval(`(() => { const room = document.querySelector(".tc-timeline"); room.scrollTop += ${card.top} + 60 - room.getBoundingClientRect().top; return 1; })()`);
		await t.sleep(300);
		const under = await t.cdp.eval(`(() => {
			const e = [...document.querySelectorAll(".tc-timeline .tc-event")].find((e) => e.textContent === "Ночной поезд");
			const label = e.querySelector(".tc-event-label").getBoundingClientRect();
			const title = e.querySelector(".tc-item-title").getBoundingClientRect();
			return { top: title.top - label.top, bottom: title.bottom - label.top, mask: getComputedStyle(e.querySelector(".tc-event-label")).maskImage };
		})()`);
		const stretch = /([\d.]+)px, rgba\(0, 0, 0, 0\) \1px, rgba\(0, 0, 0, 0\) ([\d.]+)px/.exec(under.mask);
		t.expect(stretch && Number(stretch[1]) <= under.top && under.bottom <= Number(stretch[2]), `the title held beside the card doesn't show: ${JSON.stringify(under)}`);
		await t.shot("night");
	},
};
