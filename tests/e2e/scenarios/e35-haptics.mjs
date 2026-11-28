import { carry, cardBy } from "../lib/carry.mjs";

/**
 * The ticks a hand feels (F171, F288; docs/plugin/tasks.md «Перетаскивание»): one as a card lifts and one as it lands in a
 * new place; a card let go where it was lifted ticks only for the lift. A tap on a subtask counter ticks as it folds (F196).
 */
export default {
	name: "e35-haptics",
	features: ["F171", "F196", "F288"],
	async run(t) {
		await t.setStop("inbox");
		const ticks = () => t.stand("ticks()");
		const inbox = async () => (await t.oracle.tasks("Inbox")).map((task) => task.title);
		const [, b, , d] = await inbox();

		const before = await ticks();
		const lifted = await cardBy(t, b, "inbox");
		await carry(t, lifted, async () => {
			const below = await cardBy(t, d, "inbox");
			return { x: lifted.x, y: below.bottom - 4 };
		});
		await t.sleep(500);
		t.expect((await ticks()) - before === 2, `a card carried to a new place ticks as it lifts and as it lands: ${(await ticks()) - before}`);

		const home = await ticks();
		const again = await cardBy(t, b, "inbox");
		await carry(t, again, async () => ({ x: again.x, y: again.y }));
		await t.sleep(500);
		t.expect((await ticks()) - home === 1, `let go where it was lifted, only the lift ticks: ${(await ticks()) - home}`);

		await t.cdp.eval(`(async () => { window.__tcStand.step("step-subtasks"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
		const counter = await t.cdp.eval(`(() => { const c = [...document.querySelectorAll('[data-list] .tc-card .tc-count')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top > 0 && r.bottom < innerHeight - 80; }); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		if (!t.expect(counter !== null, "a card in sight has a subtask counter")) return;
		const fold = await ticks();
		if (t.platform === "phone") await t.input.tap(counter.x, counter.y);
		else await t.input.click(counter.x, counter.y);
		await t.sleep(400);
		t.expect((await ticks()) - fold === 1, `a tap on the counter ticks as it folds: ${(await ticks()) - fold}`);
	},
};
