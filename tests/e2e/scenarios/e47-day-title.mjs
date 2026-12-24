/**
 * What a day's calendar and its title show whole: the day's title between its arrows, whichever day (#172), over the list
 * and over the calendar (By project), the arrows standing still; an event of no length, at the day's very start too (#149).
 */
export default {
	name: "e47-day-title",
	features: ["F41: a day's title whole between its arrows (#172)", "F90: an event of no length is seen (#149)"],
	cases: ["two columns", "by project", "moments"],
	async run(t, item) {
		if (item === "moments") {
			await t.cdp.eval(`(async () => { await window.__tcStand.step("step-crowded-day"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
			const seen = await t.cdp.eval(`(() => [...document.querySelectorAll(".tc-timeline .tc-event")].filter((e) => ["Подъём", "Билеты", "Такси"].includes(e.textContent)).map((e) => { const block = e.querySelector(".tc-event-block").getBoundingClientRect(); const title = e.querySelector(".tc-item-title").getBoundingClientRect(); return { title: e.textContent, height: block.height, top: title.top, whole: title.height >= 10 && title.top >= block.top && title.bottom <= block.bottom + 0.5 }; }))()`);
			t.expect(seen.length === 3 && seen.every((e) => e.height >= 12 && e.whole), `each event of no length shows its title: ${JSON.stringify(seen)}`);
			const [, one, other] = seen;
			t.expect(Math.abs(one?.top - other?.top) >= 15, `two at one minute stand apart: ${JSON.stringify(seen)}`);
			await t.shot("moments");
			return;
		}
		if (item === "by project") {
			await t.cdp.eval(`(() => { document.querySelector(".tc-view-btn").click(); return 1; })()`);
			await t.sleep(400);
			await t.cdp.eval(`(() => { [...document.querySelectorAll(".tc-panel.is-view button")].find((b) => b.textContent.includes("By project")).click(); return 1; })()`);
			await t.sleep(700);
		}
		const arrows = () => t.cdp.eval(`[...document.querySelectorAll(".tc-day-nav .tc-arrow")].map((a) => Math.round(a.getBoundingClientRect().left))`);
		const stood = await arrows();
		for (let day = 1; day <= 8; day++) {
			await t.cdp.eval(`(() => { document.querySelector('.tc-day-nav [aria-label="${day <= 2 ? "Previous" : "Next"} day"]').click(); return 1; })()`);
			await t.sleep(600);
			const titles = await t.cdp.eval(`[...document.querySelectorAll("button.tc-day-title")].map((b) => { const head = b.parentElement; return { title: b.textContent, cut: Math.max(b.scrollWidth - b.clientWidth, b.getBoundingClientRect().right - head.getBoundingClientRect().right) }; })`);
			t.expect(titles.length > 0 && titles.every((each) => each.cut <= 0.5), `every day's title whole: ${JSON.stringify(titles)}`);
			const now = await arrows();
			t.expect(JSON.stringify(now) === JSON.stringify(stood), `the arrows stand still: ${JSON.stringify(stood)}, ${JSON.stringify(now)}`);
		}
		await t.shot("title");
		const year = await t.cdp.eval(`(() => [...document.querySelectorAll("button.tc-day-title")].map((b) => { b.textContent = "Wed, 30 May 2028"; b.closest(".tc-stage-head, .tc-day-nav").style.setProperty("--tc-title-chars", b.textContent.length); return b.scrollWidth - b.clientWidth; }))()`);
		t.expect(year.length > 0 && year.every((cut) => cut <= 0.5), `the widest date of another year whole: ${JSON.stringify(year)}`);
	},
};
