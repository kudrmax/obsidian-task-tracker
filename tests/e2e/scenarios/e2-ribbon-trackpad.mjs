import { dayTitle, key, openColumns, shows } from "../lib/columns.mjs";
import { frameFaults } from "../lib/frames.mjs";

/**
 * E2, the ribbon on the Mac trackpad (F35, F292; docs/plugin/screen.md, «Свайп по экрану и дни»; stage 0 round six): each
 * stroke of two fingers turns the screen one place its way at once, the momentum tail nothing, a vertical scroll nothing;
 * a stroke while the screen still lands adds one more place; past the calendar the days turn, the day sliding in its
 * columns, the title and the hours standing. The keys ← and → do what a stroke does. What is checked is what a person reads.
 */
export default {
	name: "e2-ribbon-trackpad",
	features: ["E2: the ribbon on the trackpad (F35, F292), the keys"],
	platforms: ["desktop"],
	async run(t) {
		await openColumns(t);
		const view = await t.oracle.rect(".task-calendar");
		const at = { x: view.left + view.width * 0.3, y: view.top + view.height * 0.5 };
		const strokes = async (dir, n, opts) => {
			for (let i = 0; i < n; i++) {
				await t.input.stroke(at.x, at.y, dir, opts);
				await t.sleep(350);
			}
			await t.sleep(400);
		};

		await shows(t, ["Today"], "opens at the day and its calendar");
		const back = await t.frames(() => strokes(-1, 1), { cast: "stroke-back", maxStep: 400, monotonic: "x" });
		await shows(t, ["Soon", "Today"], "one stroke back: Soon beside the day");
		t.expect(back.length === 0, `frames of a stroke back: ${JSON.stringify(back.slice(0, 5))}`);
		await strokes(-1, 1);
		await shows(t, ["Inbox", "Backlog", "Soon"], "another stroke back: Inbox over Backlog beside Soon");
		await strokes(-1, 1);
		await shows(t, ["Inbox", "Backlog", "Soon"], "a stroke back at Inbox moves nothing");

		const tail = await t.frames(() => strokes(1, 1, { tail: 2.5, decay: 0.02 }), { cast: "long-tail", maxStep: 400, monotonic: "x" });
		await shows(t, ["Soon", "Today"], "a stroke with a long momentum tail turns one stop only");
		t.expect(tail.length === 0, `frames of a long tail: ${JSON.stringify(tail.slice(0, 5))}`);
		await strokes(1, 1);
		await shows(t, ["Today"], "on to the day's calendar");

		const day = await t.record(() => strokes(1, 1), { cast: "day-slide" });
		t.expect((await dayTitle(t)) === "Tomorrow", `a stroke on at the calendar turns to tomorrow: ${await dayTitle(t)}`);
		t.expect((await t.oracle.cards("day")).every((title) => title.startsWith("Завтра")), `tomorrow's list: ${JSON.stringify(await t.oracle.cards("day"))}`);
		const dayFaults = frameFaults(day, { maxStep: 400, monotonic: "x" });
		t.expect(dayFaults.length === 0, `frames of the day sliding: ${JSON.stringify(dayFaults.slice(0, 5))}`);
		const titles = day.map((f) => f.titleAt).filter(Boolean);
		t.expect(titles.every((p) => Math.abs(p.x - titles[0].x) < 0.5), "the title stands while the day slides");

		/** Two strokes, the second while the first still lands: two days, each slide whole. */
		const two = await t.record(async () => {
			await t.input.stroke(at.x, at.y, 1);
			await t.sleep(120);
			await t.input.stroke(at.x, at.y, 1);
			await t.sleep(900);
		}, { cast: "two-strokes" });
		t.expect((await t.oracle.cards("day"))[0]?.startsWith("Через три дня"), `a second stroke during the landing adds one more day: ${await dayTitle(t)}`);
		const twoFaults = frameFaults(two, { maxStep: 400 });
		t.expect(twoFaults.length === 0, `frames of two strokes: ${JSON.stringify(twoFaults.slice(0, 5))}`);
		await strokes(-1, 3);
		await shows(t, ["Today"], "three strokes back: today");
		t.expect((await dayTitle(t)) === "Today", `today: ${await dayTitle(t)}`);

		await key(t, "ArrowLeft", "ArrowLeft", 37);
		await t.sleep(500);
		await shows(t, ["Soon", "Today"], "← turns one stop back, as a stroke does");
		await key(t, "ArrowRight", "ArrowRight", 39);
		await t.sleep(500);
		await key(t, "ArrowRight", "ArrowRight", 39);
		await t.sleep(600);
		t.expect((await dayTitle(t)) === "Tomorrow", `→ twice: the calendar, then tomorrow: ${await dayTitle(t)}`);
		await key(t, "ArrowLeft", "ArrowLeft", 37);
		await t.sleep(600);

		const vertical = await t.frames(async () => {
			for (let i = 0; i < 20; i++) {
				await t.input.wheel(at.x, at.y, 1, 30);
				await t.sleep(16);
			}
		});
		await shows(t, ["Today"], "a vertical scroll never turns the ribbon");
		t.expect(vertical.length === 0, `frames of a vertical scroll: ${JSON.stringify(vertical.slice(0, 5))}`);
	},
};
