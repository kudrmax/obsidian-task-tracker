/**
 * The all-day band inside the ribbon's day window (found when the columns met the calendar, 2026-11-19): the window clips
 * the day sliding sideways, never the band's divider hanging a hairline below its rows, and its rows keep to the column's
 * width (on the phone the band ran 182 px wide in a 130 px column and its events off the screen). On step 6 and step 7.
 */
const LOOK = `(() => {
	const win = document.querySelector(".tc-allday-window");
	const backing = document.querySelector(".tc-allday-window .tc-day-allday:not([aria-hidden]) .tc-allday-backing");
	const hour = document.querySelector(".tc-timeline .tc-hour-line:not(.is-minor)");
	if (!win || !backing || !hour) return null;
	const w = win.getBoundingClientRect();
	const b = backing.getBoundingClientRect();
	const after = getComputedStyle(backing, "::after");
	const line = getComputedStyle(hour);
	const divider = { top: b.bottom - parseFloat(after.height), left: b.left + parseFloat(after.left), right: b.right - parseFloat(after.right) };
	const clips = [];
	for (let el = backing.parentElement; el && el !== document.body; el = el.parentElement) {
		const s = getComputedStyle(el);
		if (s.overflowY !== "visible" && el.getBoundingClientRect().bottom < b.bottom - 0.01) clips.push(el.className);
	}
	const rows = [...document.querySelectorAll(".tc-allday-window .tc-day-allday:not([aria-hidden]) .tc-allday")].map((r) => { const x = r.getBoundingClientRect(); return { left: x.left, right: x.right }; });
	return {
		window: { left: w.left, right: w.right },
		slides: [...win.children].map((c) => c.getBoundingClientRect().width),
		rows,
		clips,
		divider: { left: divider.left, right: divider.right, height: after.height, colour: after.backgroundColor, content: after.content },
		hour: { left: hour.getBoundingClientRect().left, right: hour.getBoundingClientRect().right, height: line.height, colour: line.backgroundColor },
	};
})()`;

export default {
	name: "e2-allday-window",
	features: ["E2 with E3: the all-day band in the ribbon's day window"],
	cases: ["step-calendar", "step-columns"],
	async run(t, step) {
		await t.setClock("12:00");
		await t.cdp.eval(`(async () => { window.__tcStand.step(${JSON.stringify(step)}); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		const look = await t.cdp.eval(LOOK);
		if (!t.expect(look !== null, "the all-day band is on the screen")) return;
		const { window: w, divider, hour } = look;
		t.expect(look.clips.length === 0, `no box clips the all-day divider: ${JSON.stringify(look.clips)}`);
		t.expect(divider.content !== "none" && divider.height === hour.height && divider.colour === hour.colour, `the divider is drawn as an hour line: ${JSON.stringify(divider)} against ${JSON.stringify(hour)}`);
		t.expect(Math.abs(divider.left - hour.left) <= 0.5 && Math.abs(divider.right - hour.right) <= 0.5, `the divider runs where an hour line runs: ${divider.left}–${divider.right} against ${hour.left}–${hour.right}`);
		t.expect(look.slides.every((width) => width <= w.right - w.left + 0.5), `the day's all-day band keeps to its column: ${JSON.stringify(look.slides)} in ${w.right - w.left}`);
		t.expect(look.rows.length > 0 && look.rows.every((r) => r.left >= w.left - 0.5 && r.right <= w.right + 0.5), `the all-day rows lie within the column ${w.left}–${w.right}: ${JSON.stringify(look.rows)}`);
		await t.shot(`allday-${step}`);
	},
};
