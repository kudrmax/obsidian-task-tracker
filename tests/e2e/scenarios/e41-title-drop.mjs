import { carry, cardBy } from "../lib/carry.mjs";

/** The tasks of a list of the file, as «title» lines, its part without a section first and each section's after its «#### name». */
const partsOf = (text, list) => {
	const parts = [[]];
	let on = false;
	for (const line of text.split("\n")) {
		if (line.startsWith("## ")) on = line === `## ${list}`;
		else if (on && line.startsWith("#### ")) parts.push([line.slice(5)]);
		else if (on) {
			const m = /^- \[.\] (.*)$/.exec(line);
			if (m) parts[parts.length - 1].push(m[1]);
		}
	}
	return parts;
};

/** The middle of a column's title, as a person aims at the word. */
const titleOf = (t, list) =>
	t.cdp.eval(`(() => {
		const head = document.querySelector('[data-list="${list}"]')?.closest(".tc-stage-col, .tc-backlog");
		const title = ${list === "backlog" ? `document.querySelector(".tc-backlog > .tc-stage-head .tc-head-title")` : `document.querySelector('.tc-stage-col.is-${list} > .tc-stage-head .tc-head-title')`};
		if (!head || !title) return null;
		const r = title.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	})()`);

const lit = (t, list) => t.cdp.eval(`!!document.querySelector(${JSON.stringify(list === "backlog" ? ".tc-backlog > .tc-stage-head .tc-head-title.is-hot" : `.tc-stage-col.is-${list} > .tc-stage-head .tc-head-title.is-hot`)})`);

/**
 * F159 (`docs/plugin/tasks.md`, «Перетаскивание»): a card let go on a column's title goes into that list at the end of its
 * part without a section, its projects kept; the title lights while the card is over it. Inbox's own title takes a card
 * from its section «Идеи» out of the section; Backlog's title, the half under Inbox, takes an Inbox card to its end.
 */
export default {
	name: "e41-title-drop",
	features: ["F159: a drop on a column's title"],
	cases: ["own title", "backlog title", "day title"],
	async run(t, item) {
		if (item === "day title") {
			await t.cdp.eval(`(async () => { window.__tcStand.step("step-calendar"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
			await t.setStop("soon");
			await t.sleep(600);
			const title = "Купить подарок";
			const card = await cardBy(t, title, "soon");
			const dayTitle = () => t.cdp.eval(`(() => { const r = [...document.querySelectorAll(".tc-stage-col.is-day .tc-slide > .tc-stage-head .tc-head-title")].map((e) => e.getBoundingClientRect()).find((r) => r.left >= 0 && r.right <= innerWidth && r.width > 0); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`);
			let hot = null;
			await carry(t, card, dayTitle, { during: async () => { hot = await t.cdp.eval(`!!document.querySelector(".tc-stage-col.is-day .tc-head-title.is-hot")`); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = "0.3"`); await t.shot("day-title-lit"); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = ""`); } });
			await t.sleep(600);
			t.expect(hot === true, `the day's title lights while the card is over it: ${hot}`);
			t.expect((await cardBy(t, title, "day")) !== null && (await cardBy(t, title, "soon")) === null, `let go on the day's title, «${title}» stands in the day's list`);
			return;
		}
		await t.cdp.eval(`(async () => { window.__tcStand.step("step-sections"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
		const file = () => t.cdp.eval(`window.__tcStand.fileText()`);
		const [, ideas] = partsOf(await file(), "Inbox");
		if (item === "own title") {
			const title = ideas[ideas.length - 1];
			await t.cdp.eval(`(async () => { document.querySelector('[data-list="inbox"]').scrollTop = 1e6; await new Promise((r) => setTimeout(r, 300)); return 1; })()`);
			const card = await cardBy(t, title, "inbox");
			let hot = null;
			await carry(t, card, async () => titleOf(t, "inbox"), { during: async () => { hot = await lit(t, "inbox"); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = "0.3"`); await t.shot("inbox-title-lit"); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = ""`); } });
			await t.sleep(600);
			const [own, after] = partsOf(await file(), "Inbox");
			t.expect(hot === true, `Inbox's title lights while the card is over it: ${hot}`);
			t.expect(own[own.length - 1] === title && !after.slice(1).includes(title), `let go on Inbox's title, «${title}» stands last of the part without a section: ${JSON.stringify({ own, after })}`);
			t.expect((await lit(t, "inbox")) === false, "the title goes out once the card is let go");
			await t.shot("own-title");
		}
		if (item === "backlog title") {
			const [plain] = partsOf(await file(), "Inbox");
			const title = plain[0];
			const card = await cardBy(t, title, "inbox");
			let hot = null;
			await carry(t, card, async () => titleOf(t, "backlog"), { during: async () => { hot = await lit(t, "backlog"); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = "0.3"`); await t.shot("backlog-title-lit"); await t.cdp.eval(`document.querySelector(".tc-overlay").style.opacity = ""`); } });
			await t.sleep(600);
			const backlog = partsOf(await file(), "Backlog").flat();
			t.expect(hot === true, `Backlog's title lights while the card is over it: ${hot}`);
			t.expect(backlog[backlog.length - 1] === title && !partsOf(await file(), "Inbox").flat().includes(title), `let go on Backlog's title, «${title}» stands at Backlog's end: ${JSON.stringify(backlog)}`);
		}
	},
};
