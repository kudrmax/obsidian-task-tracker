import { cardBy } from "../lib/carry.mjs";
import { idOf, key, openColumns, press, trackOf } from "../lib/columns.mjs";
import { frameFaults } from "../lib/frames.mjs";

/**
 * E2, cards entering, leaving, moving and returning (F21's motion in the columns, F23, F267, F268; docs/plugin/tasks.md,
 * «Отмена»): a task done fades where it stands, then folds away as the cards under it close up; Undo brings it back, and it
 * grows in at its place as the cards under it make room; a task that came from outside grows in the same way; a task sent to
 * another list glides there, and Undo glides it back. Undo is dim while there is nothing to take back; ⌘Z on the Mac does
 * what it does. The tasks file says what happened.
 */
const GONE = 0.1;

export default {
	name: "e2-cards",
	features: ["E2: cards entering, leaving, moving, returning by Undo (F267, F268)"],
	async run(t) {
		await openColumns(t);
		const undo = async () => t.oracle.rect(".tc-capsule .tc-undo");
		const dim = () => t.cdp.eval(`document.querySelector(".tc-capsule .tc-undo").classList.contains("is-off")`);
		const menuItem = async (label) => t.cdp.eval(`(() => { const b = [...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent === ${JSON.stringify(label)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		const act = async (title, list, label) => {
			await press(t, await cardBy(t, title, list));
			await t.sleep(350);
			await press(t, await menuItem(label));
		};
		t.expect(await dim(), "Undo is dim while there is nothing to take back");

		const [, leaving, under] = await t.oracle.cards("day");
		const leavingId = await idOf(t, leaving);
		const underId = await idOf(t, under);
		const before = await cardBy(t, under, "day");
		const left = await t.record(() => act(leaving, "day", "Done"), { cast: "done-leaves", settleMs: 900 });
		t.expect(!(await t.oracle.cards("day")).includes(leaving), `a task done leaves its list: ${JSON.stringify(await t.oracle.cards("day"))}`);
		t.expect((await t.file()).includes(`- [x] ${leaving}`), "the file has it done");
		const fading = trackOf(left, leavingId);
		const below = trackOf(left, underId);
		const firstMove = below.findIndex((item) => item && item.y < before.top - 0.5);
		t.expect(firstMove > 0 && (fading[firstMove] === null || fading[firstMove].o < 0.5), `it fades where it stands before the card under it moves up: at the first move its opacity is ${fading[firstMove]?.o ?? "gone"}`);
		t.expect(fading.some((item) => item && item.o > GONE && item.o < 0.9), `it fades, never vanishing in a frame: ${JSON.stringify(fading.filter(Boolean).map((i) => i.o))}`);
		const rose = below.filter(Boolean).map((item) => item.y);
		t.expect(rose.filter((y, i) => i > 0 && y < rose[i - 1] - 0.5).length >= 3 && rose.at(-1) < before.top - 20, `the card under it closes up gliding: ${JSON.stringify(rose)}`);
		const leftFaults = frameFaults(left, { maxStep: 260 });
		t.expect(leftFaults.length === 0, `frames of a task leaving: ${JSON.stringify(leftFaults.slice(0, 3))}`);
		t.expect(!(await dim()), "Undo has a step to take back");

		const back = await t.record(async () => press(t, await undo()), { cast: "undo-returns", settleMs: 900 });
		t.expect((await t.oracle.cards("day"))[1] === leaving, `Undo brings it back where it stood: ${JSON.stringify(await t.oracle.cards("day"))}`);
		t.expect((await t.file()).includes(`- [ ] ${leaving}`), "the file has it open again");
		const down = trackOf(back, underId).filter(Boolean).map((item) => item.y);
		t.expect(down.filter((y, i) => i > 0 && y > down[i - 1] + 0.5).length >= 3 && Math.abs(down.at(-1) - before.top) < 1, `the card under it makes room gliding as it grows in: ${JSON.stringify(down)}`);
		const backFaults = frameFaults(back, { maxStep: 260 });
		t.expect(backFaults.length === 0, `frames of Undo: ${JSON.stringify(backFaults.slice(0, 3))}`);
		t.expect(await dim(), "nothing left to take back: Undo is dim again");

		const first = (await t.oracle.cards("day"))[0];
		const firstId = await idOf(t, first);
		const firstAt = await cardBy(t, first, "day");
		const came = await t.record(() => t.stand(`addFromOutside("now", "Пришла со стороны")`), { cast: "comes-in", settleMs: 900 });
		t.expect((await t.oracle.cards("day"))[0] === "Пришла со стороны", `a task from outside comes in at its place: ${(await t.oracle.cards("day"))[0]}`);
		const pushed = trackOf(came, firstId).filter(Boolean).map((item) => item.y);
		t.expect(pushed.filter((y, i) => i > 0 && y > pushed[i - 1] + 0.5).length >= 3 && pushed.at(-1) > firstAt.top + 20, `the cards under it make room gliding: ${JSON.stringify(pushed)}`);
		t.expect(await dim(), "an edit from outside is not the screen's to take back");

		await t.setStop("soon");
		const moving = (await t.oracle.cards("day"))[2];
		const movingId = await idOf(t, moving);
		const sent = await t.record(() => act(moving, "day", "Soon"), { cast: "moves", settleMs: 900 });
		t.expect((await t.oracle.cards("soon"))[0] === moving, `sent to Soon, it stands at Soon's top: ${(await t.oracle.cards("soon"))[0]}`);
		const xs = trackOf(sent, movingId).filter(Boolean).map((item) => item.x);
		t.expect(xs.filter((x, i) => i > 0 && x < xs[i - 1] - 0.5).length >= 3, `it glides from the day's list to Soon: ${JSON.stringify(xs)}`);
		const sentFaults = frameFaults(sent, { maxStep: 400 });
		t.expect(sentFaults.length === 0, `frames of a task moving: ${JSON.stringify(sentFaults.slice(0, 3))}`);

		const glidesBack = await t.record(async () => (t.platform === "desktop" ? key(t, "z", "KeyZ", 90, true) : press(t, await undo())), { cast: "undo-glides-back", settleMs: 900 });
		t.expect((await t.oracle.cards("day"))[2] === moving, `${t.platform === "desktop" ? "⌘Z" : "Undo"} glides it back to its place: ${JSON.stringify(await t.oracle.cards("day"))}`);
		const home = trackOf(glidesBack, movingId).filter(Boolean).map((item) => item.x);
		t.expect(home.filter((x, i) => i > 0 && x > home[i - 1] + 0.5).length >= 3, `it glides back: ${JSON.stringify(home)}`);
		await t.shot("returned");
	},
};
