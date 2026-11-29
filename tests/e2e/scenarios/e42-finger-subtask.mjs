import { sleep } from "../lib/cdp.mjs";
import { cardBy } from "../lib/carry.mjs";

/** A finger's touch on glass never stands dead still: each move trembles up to this far either way. */
const TREMOR_PX = 1.5;
/** The touches' pace, as iOS sends them while the finger moves or holds. */
const TOUCH_MS = 33;

/** Each task's level in a list of the file, as «title:level». */
const levels = (text, list) => {
	const out = [];
	let on = false;
	for (const line of text.split("\n")) {
		if (line.startsWith("## ")) on = line === `## ${list}`;
		else if (on) {
			const m = /^(\t*)- \[.\] (.*)$/.exec(line);
			if (m) out.push(`${m[2]}:${m[1].length}`);
		}
	}
	return out;
};

/**
 * Max, 2026-11-29 (0.4.218 on the iPhone, «не создаются при перетаскивании»): a card carried under a task by a finger and
 * swiped right stayed a task, however he swiped. A finger's touch trembles a pixel or two the whole time it is down, so
 * the hand never stood dead still and its swipes never counted (`SwipeLevel`'s rest); the mouse on the desktop does stand
 * still, so there it worked. Here the finger trembles on every touch, as a real one does: long press, up under the task,
 * a moment held there, a swipe right, let go: a subtask.
 */
export default {
	name: "e42-finger-subtask",
	features: ["A finger's trembling touch carries a card under a task and swipes it into a subtask"],
	platforms: ["phone"],
	async run(t) {
		await t.cdp.eval(`(async () => { window.__tcStand.step("step-subtasks"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
		const file = () => t.cdp.eval(`window.__tcStand.fileText()`);
		let seed = 7;
		const tremor = () => {
			seed = (seed * 16807) % 2147483647;
			return ((seed / 2147483647) * 2 - 1) * TREMOR_PX;
		};
		const touch = (type, p) => t.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x + tremor(), y: p.y + tremor(), id: 0 }] : [] });
		const go = async (from, to, ms) => {
			const n = Math.max(1, Math.round(ms / TOUCH_MS));
			for (let i = 1; i <= n; i++) {
				await touch("touchMove", { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
				await sleep(TOUCH_MS);
			}
			return to;
		};

		const milk = await cardBy(t, "Купить молоко", "inbox");
		const mom = await cardBy(t, "Позвонить маме", "inbox");
		t.expect(milk !== null && mom !== null, "both cards on the screen");
		await t.cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
		const start = { x: milk.left + 40, y: milk.y };
		await touch("touchStart", start);
		await go(start, start, 400);
		let at = await go(start, { x: start.x, y: mom.y + mom.height * 0.2 }, 400);
		at = await go(at, at, 300);
		at = await go(at, { x: at.x + 45, y: at.y }, 300);
		await go(at, at, 300);
		await touch("touchEnd", null);
		await sleep(600);
		const inbox = levels(await file(), "Inbox");
		t.expect(inbox[0] === "Позвонить маме:0" && inbox[1] === "Купить молоко:1", `under a task, held a moment, swiped right by a trembling finger: its subtask: ${JSON.stringify(inbox.slice(0, 3))}`);
		await t.cdp.eval(`(async () => { window.__tcStand.step("whole-screen"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
	},
};
