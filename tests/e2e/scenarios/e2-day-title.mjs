import { blocksInView, dayNav, dayTitle, idOf, openColumns, press, trackOf } from "../lib/columns.mjs";

/**
 * E2, the day's title and the day's slide (F41–F48; docs/plugin/screen.md, «Свайп по экрану и дни»): the arrows turn the
 * day one back or on, a tap on the title goes back to today; each time the day slides in its column, the day going out on
 * one side as the next comes in from the other, in 0.3 s, the title and the hours standing still; the chosen day sets
 * both the list and the calendar. Back to today from a far day is one slide, never a run through the days between; quick
 * taps go day by day, each slide landing before the next.
 */
export default {
	name: "e2-day-title",
	features: ["E2: the day's title and the day's slide (F41–F48)"],
	async run(t) {
		await openColumns(t);
		t.expect((await dayTitle(t)) === "Today", `opens on today: ${await dayTitle(t)}`);
		const nav = await dayNav(t);
		const first = (await t.oracle.cards("day"))[0];
		const today = await idOf(t, first);

		const frames = await t.record(() => press(t, nav.on), { cast: "next-day", settleMs: 700 });
		t.expect((await dayTitle(t)) === "Tomorrow", `the arrow on turns to tomorrow: ${await dayTitle(t)}`);
		const cards = await t.oracle.cards("day");
		t.expect(cards.length > 0 && cards.every((title) => title.startsWith("Завтра")), `the day's list shows tomorrow's tasks: ${JSON.stringify(cards)}`);
		const blocks = await blocksInView(t);
		t.expect(JSON.stringify(blocks) === JSON.stringify(["Завтра: тренировка", "Завтра: ревью дизайна"]), `and the calendar tomorrow's: ${JSON.stringify(blocks)}`);

		/** The day going out slides left, whole, in the plugin's time; the title and the hours stand. */
		const track = trackOf(frames, today).filter(Boolean);
		const moving = track.filter((item, i) => i > 0 && Math.abs(item.x - track[i - 1].x) > 0.5);
		const left = track.every((item, i) => i === 0 || item.x <= track[i - 1].x + 0.5) && track.every((item) => Math.abs(item.y - track[0].y) < 0.5);
		t.expect(moving.length >= 3 && left, `today's card slides out to the left, straight, frame by frame: ${JSON.stringify(track.map((i) => i.x))}`);
		const span = moving.length ? moving.at(-1).t - (track[track.indexOf(moving[0]) - 1]?.t ?? moving[0].t) : 0;
		t.expect(span >= 180 && span <= 450, `the slide takes about 0.3 s: ${span} ms`);
		const titles = frames.map((f) => f.titleAt).filter(Boolean);
		const hours = frames.map((f) => f.hourAt).filter(Boolean);
		t.expect(titles.every((at) => Math.abs(at.x - titles[0].x) < 0.5 && Math.abs(at.y - titles[0].y) < 0.5), `the title stands while the day slides: ${JSON.stringify(titles.slice(0, 3))}`);
		t.expect(hours.every((at) => Math.abs(at.x - hours[0].x) < 0.5 && Math.abs(at.y - hours[0].y) < 0.5), `the hours stand while the day slides: ${JSON.stringify(hours.slice(0, 3))}`);
		const faults = (await import("../lib/frames.mjs")).frameFaults(frames, { maxStep: 400 });
		t.expect(faults.length === 0, `frames of the slide: ${JSON.stringify(faults.slice(0, 4))}`);
		await t.shot("tomorrow");

		await press(t, (await dayNav(t)).back);
		await t.sleep(500);
		await press(t, (await dayNav(t)).back);
		await t.sleep(500);
		t.expect((await dayTitle(t)) === "Yesterday", `two arrows back from tomorrow: yesterday: ${await dayTitle(t)}`);

		for (let i = 0; i < 4; i++) {
			await press(t, (await dayNav(t)).on);
			await t.sleep(500);
		}
		const farDay = await dayTitle(t);
		t.expect(!["Yesterday", "Today", "Tomorrow"].includes(farDay), `four arrows on from yesterday: three days on: ${farDay}`);
		const far = (await t.oracle.cards("day"))[0];
		t.expect(far === "Через три дня: сдать отчёт", `three days on, its own list: ${far}`);

		/** Back to today from four days on: one slide in from the left, no day between ever named or drawn. */
		const back = await t.record(async () => press(t, (await dayNav(t)).title), { cast: "back-to-today", settleMs: 700 });
		t.expect((await dayTitle(t)) === "Today", `a tap on the title goes back to today: ${await dayTitle(t)}`);
		const named = [...new Set(back.map((f) => f.day).filter(Boolean))];
		t.expect(named.every((title) => title === farDay || title === "Today"), `only the day it left and today are named: ${JSON.stringify(named)}`);
		const firstToday = await idOf(t, (await t.oracle.cards("day"))[0]);
		const comes = trackOf(back, firstToday).filter(Boolean);
		t.expect(comes.length >= 3 && comes.every((item, i) => i === 0 || item.x >= comes[i - 1].x - 0.5) && comes[0].x < comes.at(-1).x - 50, `today comes in from the left in one slide: ${JSON.stringify(comes.map((i) => i.x))}`);
		const backFaults = (await import("../lib/frames.mjs")).frameFaults(back, { maxStep: 400 });
		t.expect(backFaults.length === 0, `frames of the way back: ${JSON.stringify(backFaults.slice(0, 4))}`);
		await t.sleep(300);

		/** Quick taps: each slide lands before the next turns, day by day (the back arrow stands first, where the taps aim). */
		const quick = await t.record(async () => {
			for (let i = 0; i < 4; i++) {
				await press(t, nav.back);
				await t.sleep(70);
			}
		}, { cast: "quick-taps", settleMs: 1600 });
		const days = quick.map((f) => f.day).filter((title, i, all) => title && title !== all[i - 1]);
		t.expect(days.length === 5 && days[0] === "Today" && days[1] === "Yesterday", `four quick taps back go day by day, four days: ${JSON.stringify(days)}`);
		const quickFaults = (await import("../lib/frames.mjs")).frameFaults(quick, { maxStep: 400 });
		t.expect(quickFaults.length === 0, `frames of the quick taps: ${JSON.stringify(quickFaults.slice(0, 4))}`);
	},
};
