/**
 * The folder button's room in the titles' row (docs/plugin/screen.md, «Проекты: панель и фильтр»; F208): the button
 * stands before the first column's title, and the column coming to the window's left edge makes that room as it comes,
 * with the strip. Found in acceptance (2026-11-28): the room followed the stop the store was told, by a stylesheet's
 * glide, so a column swiped to the left edge slid its title under the folder button and moved it out a moment later
 * (8 to 15 frames a swipe). Then a title the strip carried past the button still crossed under it for a frame or two
 * (#47): the titles' row is now cut at the button's right edge (`--tc-head-room`), so no title is ever drawn under it.
 */

/** Every frame: how far any title in the titles' row runs under the folder button. */
const RECORD = `(() => {
	window.__tcUnder = [];
	let run = true;
	window.__tcUnderStop = () => { run = false; return window.__tcUnder; };
	const tick = () => {
		if (!run) return;
		const button = document.querySelector(".task-calendar .tc-folder-btn").getBoundingClientRect();
		let most = 0;
		const root = document.querySelector(".task-calendar");
		const view = root.getBoundingClientRect();
		const room = view.left + parseFloat(getComputedStyle(root).getPropertyValue("--tc-head-room"));
		const marks = [...document.querySelectorAll(".task-calendar .tc-stage-head .tc-head-title")].map((title) => { const range = document.createRange(); range.selectNodeContents(title); return range.getBoundingClientRect(); });
		const arrows = [...document.querySelectorAll(".task-calendar .tc-day-nav > .tc-arrow:first-child")].map((arrow) => arrow.getBoundingClientRect());
		for (const r of [...marks, ...arrows]) {
			if (r.width === 0 || r.left < view.left || r.right <= button.left || r.left >= button.right || r.bottom <= button.top || r.top >= button.bottom) continue;
			most = Math.max(most, Math.round(button.right - Math.max(r.left, room)));
		}
		window.__tcUnder.push(most);
		requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
	return 1;
})()`;

export default {
	name: "e40-folder-room",
	features: ["F208"],
	async run(t) {
		await t.cdp.eval(`(async () => { window.__tcStand.step("whole-screen"); await new Promise((r) => setTimeout(r, 500)); return 1; })()`);
		await t.setStop("calendar");
		const view = await t.oracle.rect(".task-calendar");
		const y = view.top + view.height * 0.4;
		const back = async () => {
			if (t.platform === "phone") await t.input.swipe({ x: view.left + view.width * 0.3, y }, { x: view.left + view.width * 0.85, y: y + 2 }, { steps: 8, stepMs: 16 });
			else await t.input.stroke(view.left + view.width * 0.6, y, -1);
			await t.sleep(900);
		};
		await t.cdp.eval(RECORD);
		await back();
		await back();
		const under = await t.cdp.eval("window.__tcUnderStop()");
		const columns = (await t.oracle.columns()).filter((title) => title !== "" && title !== "Backlog");
		t.expect(columns[0] === "Inbox", `two swipes back from the calendar: Inbox, ${JSON.stringify(columns)}`);
		const crossed = under.filter((px) => px > 1).length;
		t.expect(crossed === 0, `no title is drawn under the folder button, not even while the strip carries it: ${crossed} of ${under.length} frames`);
	},
};
