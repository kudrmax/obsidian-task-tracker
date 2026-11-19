import { cardBy, carry } from "../lib/carry.mjs";
import { dayTitle, idOf, openColumns, shows, trackOf } from "../lib/columns.mjs";
import { frameFaults } from "../lib/frames.mjs";

/**
 * E2, the ribbon under a finger on the phone (F34–F39, F44, F47; docs/plugin/screen.md, «Свайп по экрану и дни»; CLAUDE.md,
 * «Behaviours Max had to ask for twice»): the screen follows the finger, never past the next screen; let go it goes on
 * past half-way or when flicked, else comes back; one swipe is one place, from the very first; past Inbox it gives and
 * springs back; past the calendar the days come in under the finger, the next day drawn beside the shown one, the title and
 * the hours standing; a finger catches a day still sliding where it is seen; a vertical drag scrolls a list; a card
 * carried sideways after a long press moves the card, never the ribbon.
 */
/**
 * How far the screen may trail the finger: Motion draws a value set on an event at its next frame, and the frame sampler
 * may read the pointer of an event that frame has not drawn yet: two of a slow drag's steps.
 */
const FOLLOW_PX = 6;

export default {
	name: "e2-ribbon-touch",
	features: ["E2: the ribbon under a finger (F34–F39), the day under a finger (F44, F47), one swipe one place (Max)"],
	platforms: ["phone"],
	async run(t) {
		await openColumns(t);
		const view = await t.oracle.rect(".task-calendar");
		const y = view.top + view.height * 0.45;
		const flick = (dir) => t.input.swipe({ x: view.left + view.width * (dir > 0 ? 0.7 : 0.3), y }, { x: view.left + view.width * (dir > 0 ? 0.3 : 0.7), y: y + 4 }, { steps: 6, stepMs: 12 });

		const first = await t.frames(() => flick(-1), { cast: "first-flick", maxStep: 260 });
		await t.sleep(500);
		await shows(t, ["Soon", "Today"], "the first flick after opening moves exactly one stop");
		t.expect(first.length === 0, `frames of the first flick: ${JSON.stringify(first.slice(0, 3))}`);
		await flick(-1);
		await t.sleep(600);
		await shows(t, ["Inbox", "Backlog", "Soon"], "a second flick, one more");
		const rubber = await t.record(() => flick(-1), { cast: "rubber" });
		await t.sleep(300);
		await shows(t, ["Inbox", "Backlog", "Soon"], "past Inbox the screen gives and springs back");
		const gave = Math.max(...rubber.map((f) => f.track ?? 0));
		t.expect(gave > 4 && gave < view.width / 2, `past Inbox it gives a little, never a whole column: ${gave}`);
		t.expect(frameFaults(rubber, { maxStep: 260 }).length === 0, `frames of the rubber band: ${JSON.stringify(frameFaults(rubber, { maxStep: 260 }).slice(0, 3))}`);

		/**
		 * The slow drags start on a column's title: Chromium (this phone view) holds back a finger's touch moves until it has
		 * gone ~15 px, so on a card a finger slower than that per 250 ms reads as dnd-kit's long press. iOS sends every move
		 * (spec, Decision 18).
		 */
		const head = await t.oracle.rect(".tc-stage-col.is-inbox .tc-stage-head");
		const short = await t.frames(() => t.input.swipe({ x: view.left + view.width * 0.6, y: head.y }, { x: view.left + view.width * 0.45, y: head.y }, { steps: 30, stepMs: 25, restMs: 150 }), { cast: "slow-short", follow: { tolerance: FOLLOW_PX, until: 60 } });
		await t.sleep(500);
		await shows(t, ["Inbox", "Backlog", "Soon"], "a slow drag short of half-way comes back");
		t.expect(short.length === 0, `the screen follows the finger: ${JSON.stringify(short.slice(0, 3))}`);
		await t.input.swipe({ x: view.left + view.width * 0.85, y: head.y }, { x: view.left + view.width * 0.1, y: head.y }, { steps: 40, stepMs: 25, restMs: 150 });
		await t.sleep(600);
		await shows(t, ["Soon", "Today"], "a slow drag past half-way moves one stop, never two");
		await flick(1);
		await t.sleep(600);
		await shows(t, ["Today"], "on to the day and its calendar");

		/** The next day under the finger: drawn beside today's, following the finger; the title and the hours stand. */
		const calendarHead = await t.oracle.rect(".tc-stage-col.is-timeline .tc-stage-head");
		const todayCard = await idOf(t, (await t.oracle.cards("day"))[0]);
		const from = { x: view.left + view.width * 0.8, y: calendarHead.y };
		const reach = view.width * 0.2;
		let midway = null;
		const held = await t.record(async () => {
			await t.input.touch("touchStart", [from]);
			for (let i = 1; i <= 30; i++) {
				await t.input.touch("touchMove", [{ x: from.x - (reach * i) / 30, y: from.y }]);
				await t.sleep(25);
			}
			await t.sleep(150);
			midway = { cards: await t.cdp.eval(`[...document.querySelectorAll('.tc-stage-col.is-day [data-list="day"] .tc-card-title')].filter((el) => { const r = el.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }).map((el) => el.textContent)`), title: await dayTitle(t) };
			await t.input.touch("touchEnd", []);
		}, { cast: "day-under-finger", settleMs: 700 });
		t.expect(midway.cards.some((title) => title.startsWith("Сегодня")) && midway.cards.some((title) => title.startsWith("Завтра")), `while the finger holds it, tomorrow's list is drawn beside today's: ${JSON.stringify(midway.cards)}`);
		t.expect(midway.title === "Today", `short of half-way the title still names today: ${midway.title}`);
		const followed = trackOf(held, todayCard).filter((item) => item && held.find((f) => f.t === item.t)?.pointer?.down);
		const drawn = followed.length > 1 ? followed.at(-1).x - followed[0].x : 0;
		t.expect(drawn < -reach * 0.6, `today's card follows the finger: ${drawn.toFixed(1)} of ${-reach}`);
		const titles = held.map((f) => f.titleAt).filter(Boolean);
		const hours = held.map((f) => f.hourAt).filter(Boolean);
		t.expect(titles.every((at) => Math.abs(at.x - titles[0].x) < 0.5) && hours.every((at) => Math.abs(at.x - hours[0].x) < 0.5 && Math.abs(at.y - hours[0].y) < 0.5), "the title and the hours stand while the day is drawn");
		t.expect((await dayTitle(t)) === "Today", `let go short of half-way, today comes back: ${await dayTitle(t)}`);
		const heldFaults = frameFaults(held, { maxStep: 260 });
		t.expect(heldFaults.length === 0, `frames of the day under the finger: ${JSON.stringify(heldFaults.slice(0, 3))}`);

		const past = await t.record(() => t.input.swipe(from, { x: from.x - view.width * 0.6, y: from.y }, { steps: 30, stepMs: 20, restMs: 100 }), { cast: "day-past-half", settleMs: 700 });
		t.expect((await dayTitle(t)) === "Tomorrow", `let go past half-way, tomorrow comes in: ${await dayTitle(t)}`);
		t.expect(past.some((f) => f.day === "Tomorrow" && f.pointer?.down), "past half-way, while the finger still holds it, the title names tomorrow");
		t.expect((await t.oracle.cards("day")).every((title) => title.startsWith("Завтра")), `tomorrow's list: ${JSON.stringify(await t.oracle.cards("day"))}`);

		/** One swipe, one place, from the calendar's days too: two quick flicks, the second during the first's landing, two days. */
		await flick(1);
		await t.sleep(60);
		const two = await t.frames(() => flick(1), { cast: "two-flicks", maxStep: 260, settleMs: 700 });
		t.expect(!["Today", "Tomorrow"].includes(await dayTitle(t)) && (await t.oracle.cards("day"))[0]?.startsWith("Через три дня"), `two quick flicks on from tomorrow: two days: ${await dayTitle(t)}`);
		t.expect(two.length === 0, `frames of the days sliding: ${JSON.stringify(two.slice(0, 3))}`);

		/** A finger caught the day still sliding: it draws it on from where it is seen, and let go back past half-way, back it goes. */
		await flick(-1);
		await t.sleep(70);
		const caught = await t.record(() => t.input.swipe({ x: view.left + view.width * 0.15, y: from.y }, { x: view.left + view.width * 0.9, y: from.y }, { steps: 20, stepMs: 20, restMs: 60 }), { cast: "catch", settleMs: 700 });
		const days = caught.map((f) => f.day).filter((title, i, all) => title && title !== all[i - 1]);
		t.expect((await dayTitle(t)) === "Tomorrow" && (await t.oracle.cards("day")).every((title) => title.startsWith("Завтра")), `caught on its way back to two days on and drawn on back past half-way, it lands on tomorrow: ${await dayTitle(t)} ${JSON.stringify(days)}`);
		const caughtFaults = frameFaults(caught, { maxStep: 260 });
		t.expect(caughtFaults.length === 0, `frames of the catch: ${JSON.stringify(caughtFaults.slice(0, 3))}`);
		await t.cdp.eval(`(() => { window.__tcStand.setStop("calendar"); return 1; })()`);
		while ((await dayTitle(t)) !== "Today") {
			const nav = await t.oracle.rect(".tc-day-title");
			await t.input.tap(nav.x, nav.y);
			await t.sleep(600);
		}

		const list = await t.oracle.rect('[data-list="day"]');
		const before = await t.cdp.eval(`document.querySelector('[data-list="day"]').scrollTop`);
		const scroll = await t.frames(() => t.input.swipe({ x: list.x, y: list.top + list.height * 0.6 }, { x: list.x + 6, y: list.top + list.height * 0.1 }, { steps: 12, stepMs: 16 }), { cast: "vertical" });
		await t.sleep(400);
		const after = await t.cdp.eval(`document.querySelector('[data-list="day"]').scrollTop`);
		t.expect(after > before + 20 || (await t.cdp.eval(`(() => { const l = document.querySelector('[data-list="day"]'); return l.scrollHeight <= l.clientHeight + 1; })()`)), `a vertical drag scrolls the list: ${before} → ${after}`);
		await shows(t, ["Today"], "and moves no stop");
		t.expect((await dayTitle(t)) === "Today", "nor turns the day");
		t.expect(scroll.length === 0, `frames of a scroll: ${JSON.stringify(scroll.slice(0, 3))}`);

		/** The gesture slot: held past the long press, a card carried sideways moves the card, not the ribbon. */
		await t.setStop("soon");
		const soon = (await t.oracle.cards("soon"))[1];
		const card = await cardBy(t, soon, "soon");
		const sideways = await t.frames(() => carry(t, card, async () => ({ x: card.x + view.width * 0.35, y: card.y + 3 })), { cast: "long-press-sideways", maxStep: 260, carried: { id: card.id, from: 0, until: 1200 } });
		await t.sleep(500);
		await shows(t, ["Soon", "Today"], "a card carried sideways after a long press leaves the ribbon where it stood");
		t.expect(sideways.length === 0, `frames of a card carried sideways: ${JSON.stringify(sideways.slice(0, 3))}`);
	},
};
