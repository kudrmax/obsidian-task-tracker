import { cardBy, carry } from "../lib/carry.mjs";

/** The first card of the day with a subtask right under it and no deeper row after: the rows' titles, as drawn. */
const NESTED = `(() => {
	const list = document.querySelector('[data-list="day"]');
	const cards = [...list.querySelectorAll(".tc-card[data-id]")].map((card) => ({ title: card.querySelector(".tc-card-title").textContent, left: card.getBoundingClientRect().left, top: card.getBoundingClientRect().top })).sort((a, b) => a.top - b.top);
	const i = cards.findIndex((card, at) => at > 3 && cards[at + 1]?.left > card.left + 5 && cards[at + 2] && cards[at + 2].left <= card.left + 1);
	return i < 0 ? null : { child: cards[i + 1].title };
})()`;

/**
 * The place under the carried card changes without a move of the hand (#180), as the cards part under it and as the list
 * scrolls, among a task's subtasks where one place's level is not the next one's. The gap takes each place's level at once,
 * and let go, the card flies to where it was drawn and lies there: its copy and it never part.
 */
export default {
	name: "e48-level-under-scroll",
	features: ["The carried card's level where a list scrolls under a still hand"],
	async run(t) {
		await t.setStop("soon");
		const scroll = (by) => t.cdp.eval(`(() => { document.querySelector('[data-list="day"]').scrollTop += ${by}; return 1; })()`);
		const list = await t.oracle.rect('[data-list="day"]');
		let nested = null;
		for (let i = 0; i < 12 && !nested; i++) {
			nested = await t.cdp.eval(NESTED);
			if (!nested) await scroll(200);
			await t.sleep(150);
		}
		if (!t.expect(nested !== null, "the day has a task with a subtask")) return;
		await scroll((await cardBy(t, nested.child, "day")).y - (list.top + list.height * 0.5));
		await t.sleep(300);
		const child = await cardBy(t, nested.child, "day");
		const card = await cardBy(t, (await t.oracle.cards("soon"))[1], "soon");
		const drawn = () => t.cdp.eval(`document.querySelector('[data-list="day"] .tc-card[data-id="${card.id}"]')?.getBoundingClientRect().left ?? null`);
		let after = null;
		const faults = await t.frames(
			() =>
				carry(t, card, async () => ({ x: child.x, y: child.bottom + 4 }), {
					during: async () => {
						await scroll(-child.height);
						await t.sleep(500);
						after = await drawn();
					},
				}),
			{ cast: "scrolled-under-the-hand", carried: { id: card.id, from: 0, until: Infinity } },
		);
		t.expect(Math.abs((await drawn()) - after) < 1, `let go, the card lies where it was drawn: ${await drawn()} for ${after}`);
		t.expect(faults.length === 0, `frames of the carry and the flight: ${JSON.stringify(faults.slice(0, 3))}`);
	},
};
