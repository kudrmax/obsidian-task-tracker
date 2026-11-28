/**
 * The folder button's room in the titles' row (docs/plugin/screen.md, «Проекты: панель и фильтр»; F208): the button
 * stands before the first column's title, and the column coming to the window's left edge makes that room as it comes,
 * with the strip. Found in acceptance (2026-11-28): the room followed the stop the store was told, by a stylesheet's
 * glide, so a column swiped to the left edge slid its title under the folder button and moved it out a moment later
 * (8 to 15 frames a swipe). A title the strip carries past the button crosses it for a frame or two, as anything the strip
 * carries does; it never stays there.
 */

/** The most frames in a row a title may stand under the button: the strip carrying it across. */
const CROSSING = 3;

/** Every frame: how far any title in the titles' row runs under the folder button. */
const RECORD = `(() => {
	window.__tcUnder = [];
	let run = true;
	window.__tcUnderStop = () => { run = false; return window.__tcUnder; };
	const tick = () => {
		if (!run) return;
		const button = document.querySelector(".task-calendar .tc-folder-btn").getBoundingClientRect();
		let most = 0;
		const view = document.querySelector(".task-calendar").getBoundingClientRect();
		const marks = [...document.querySelectorAll(".task-calendar .tc-stage-head .tc-head-title")].map((title) => { const range = document.createRange(); range.selectNodeContents(title); return range.getBoundingClientRect(); });
		const arrows = [...document.querySelectorAll(".task-calendar .tc-day-nav > .tc-arrow:first-child")].map((arrow) => arrow.getBoundingClientRect());
		for (const r of [...marks, ...arrows]) {
			if (r.width === 0 || r.left < view.left || r.right <= button.left || r.left >= button.right || r.bottom <= button.top || r.top >= button.bottom) continue;
			most = Math.max(most, Math.round(button.right - r.left));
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
		const columns = (await t.oracle.columns()).filter((title) => title !== "");
		t.expect(columns[0] === "Inbox", `two swipes back from the calendar: Inbox, ${JSON.stringify(columns)}`);
		let run = 0;
		let longest = 0;
		for (const px of under) {
			run = px > 1 ? run + 1 : 0;
			longest = Math.max(longest, run);
		}
		t.expect(longest <= CROSSING, `a title only crosses the folder button with the strip, never stays under it: ${longest} frames in a row, ${under.filter((px) => px > 1).length} of ${under.length} in all`);
	},
};
