import { calendarTools } from "../lib/calendar.mjs";
import { carry, cardBy } from "../lib/carry.mjs";
import { frameFaults, stepsOf, trackOf } from "../lib/frames.mjs";
import { menuButton } from "../lib/menu.mjs";

/**
 * E2, Undo (F267, F268, F269; docs/plugin/tasks.md «Отмена»; the design's «Отмена»; Decision 132): the capsule opposite
 * the plus takes the screen's last action back, its icon dim while there is none. A task done comes back where it stood,
 * fading in as the cards under it glide aside; a task sent to another list glides back to its place; a task done on the
 * calendar fades back in where it stood; a block carried to another hour glides back to its own, as any move glides. On the Mac ⌘Z does what the button does and ⌘⇧Z does the step again. An edit
 * from outside is not the screen's to take back, and a step the file changed under is refused with the notice. The
 * capsule is two cells, Undo and «⋯». The tasks file says what happened.
 */
const SEEN = 0.1;
const WHOLE = 0.9;

export default {
	name: "e22-undo",
	features: ["E2: cards returning by Undo (F267, F268, F269)"],
	cases: ["done", "moved", "calendar", "calendar-moved", "outside"],
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const press = async (words) => {
			const at = await menuButton(t, words);
			if (t.expect(at !== null, `the menu shows «${words}»`)) await tap(at);
			await t.sleep(300);
		};
		const dim = () => t.cdp.eval(`document.querySelector(".task-calendar > .tc-capsule .tc-undo").classList.contains("is-off")`);
		/** Undo as a person reaches it: ⌘Z on the Mac, the button on the phone. */
		const undo = async () => {
			if (t.platform === "desktop") {
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 4 });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 4 });
			} else await tap(await t.oracle.rect(".task-calendar > .tc-capsule .tc-undo"));
		};
		t.expect(await dim(), "Undo is dim while there is nothing to take back");
		const capsule = await t.cdp.eval(`(() => { const c = document.querySelector(".task-calendar > .tc-capsule"); const r = c.getBoundingClientRect(); return { width: r.width, height: r.height, cells: [...c.children].map((b) => b.getAttribute("aria-label") + (b.getAttribute("aria-disabled") === "true" ? " off" : "")) }; })()`);
		t.expect(capsule.width === 80 && capsule.height === 44 && JSON.stringify(capsule.cells) === JSON.stringify(["Undo off", "More"]), `the capsule is two cells, Undo (off with nothing to take back) and «⋯»: ${JSON.stringify(capsule)}`);

		if (item === "outside") {
			await t.stand(`addFromOutside("now", "Пришла со стороны")`);
			await t.sleep(400);
			t.expect(await dim(), "an edit from outside is not the screen's to take back");
			const button = await t.oracle.rect(".task-calendar > .tc-capsule .tc-undo");
			await tap(button);
			await t.sleep(500);
			t.expect((await t.oracle.cards("day"))[0] === "Пришла со стороны", "a tap on the dim Undo changes nothing");
			const [first] = await t.oracle.cards("day");
			await tap(await cardBy(t, first, "day"));
			await t.sleep(400);
			await press("Done");
			await t.sleep(700);
			await t.stand(`addFromOutside("now", "Ещё одна со стороны")`);
			await t.sleep(400);
			await undo();
			await t.sleep(700);
			t.expect(JSON.stringify(await t.stand("notices()")) === JSON.stringify(["Can’t undo: the tasks file changed"]), `a step the file changed under is refused, and says so: ${JSON.stringify(await t.stand("notices()"))}`);
			t.expect(!(await t.oracle.cards("day")).includes(first) && (await t.file()).includes("Ещё одна со стороны"), "the file is left as it is");
			await tap(await t.oracle.rect(".task-calendar > button.tc-plus"));
			await t.sleep(500);
			t.expect(await t.cdp.eval(`!document.querySelector(".task-calendar > .tc-capsule").checkVisibility({ visibilityProperty: true })`), "the capsule hides with the plus while a task is typed");
			return;
		}

		if (item === "calendar") {
			const title = await t.cdp.eval(`[...document.querySelectorAll(".tc-block-card .tc-card-title")].map((e) => e.textContent).find((text) => text)`);
			const block = async () => t.cdp.eval(`(() => { const el = [...document.querySelectorAll(".tc-block-card")].find((b) => b.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(title)}); if (!el) return null; const r = el.getBoundingClientRect(); return { id: el.dataset.block, x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 14), top: r.top, left: r.left }; })()`);
			const at = await block();
			await tap(at);
			await t.sleep(400);
			await press("Done");
			await t.sleep(600);
			t.expect((await block()) === null, "a task done leaves the calendar");
			const frames = await t.record(undo, { cast: "calendar-undo", settleMs: 900 });
			const back = await block();
			t.expect(back !== null && Math.abs(back.top - at.top) < 1 && Math.abs(back.left - at.left) < 1, `Undo puts it back where it stood: ${JSON.stringify(back)} for ${JSON.stringify(at)}`);
			const fades = trackOf(frames, at.id).filter(Boolean).map((b) => b.o);
			t.expect(fades.some((o) => o > SEEN && o < WHOLE), `it fades back in, never appearing in a frame: ${JSON.stringify(fades.slice(0, 12))}`);
			const faults = frameFaults(frames, { maxStep: 40 });
			t.expect(faults.length === 0, `frames of Undo on the calendar: ${JSON.stringify(faults.slice(0, 3))}`);
			return;
		}

		if (item === "calendar-moved") {
			await t.setClock("12:00");
			await t.stand(`step("step-calendar")`);
			await t.sleep(700);
			const cal = calendarTools(t);
			const base = (await cal.timeOf("Созвон с командой")).start - 60;
			await cal.scrollTo(base + 60);
			await t.sleep(300);
			const lunch = await cal.blockBy("Обед");
			const before = await cal.timeOf("Обед");
			const target = await cal.onHour(base + 5 * 60, lunch);
			await carry(t, lunch, async () => target);
			await t.sleep(700);
			const moved = await cal.blockBy("Обед");
			t.expect(moved !== null && Math.abs(moved.top - lunch.top) > 40, `carried to another hour, it stands there: ${JSON.stringify(moved)} from ${JSON.stringify(lunch)}`);
			const frames = await t.record(undo, { cast: "calendar-move-undo", settleMs: 900 });
			t.expect(JSON.stringify(await cal.timeOf("Обед")) === JSON.stringify(before), `Undo writes its old time back: ${JSON.stringify(await cal.timeOf("Обед"))} for ${JSON.stringify(before)}`);
			const ys = trackOf(frames, lunch.id).filter(Boolean).map((b) => b.y);
			const way = Math.sign(lunch.top - moved.top);
			t.expect(stepsOf(ys, way) >= 3 && Math.abs(ys.at(-1) - lunch.top) < 1, `it glides back to its hour, never jumping there: ${JSON.stringify(ys)}`);
			const faults = frameFaults(frames, { maxStep: 40 });
			t.expect(faults.length === 0, `frames of Undo of a block's move: ${JSON.stringify(faults.slice(0, 3))}`);
			return;
		}

		if (item === "done") {
			const [, leaving, under] = await t.oracle.cards("day");
			const leavingAt = await cardBy(t, leaving, "day");
			const underAt = await cardBy(t, under, "day");
			await tap(leavingAt);
			await t.sleep(400);
			await press("Done");
			await t.sleep(700);
			t.expect(!(await dim()), "Undo has a step to take back");
			const frames = await t.record(undo, { cast: "done-undo", settleMs: 900 });
			t.expect((await t.oracle.cards("day"))[1] === leaving, `Undo brings it back where it stood: ${JSON.stringify((await t.oracle.cards("day")).slice(0, 3))}`);
			t.expect((await t.file()).split("\n").some((l) => l.startsWith(`- [ ] ${leaving}`)), "the file has it open again");
			const fades = trackOf(frames, leavingAt.id).filter(Boolean).map((c) => c.o);
			t.expect(fades.some((o) => o > SEEN && o < WHOLE), `it fades back in, never appearing in a frame: ${JSON.stringify(fades.slice(0, 12))}`);
			const down = trackOf(frames, underAt.id).filter(Boolean).map((c) => c.y);
			t.expect(stepsOf(down, 1) >= 3 && Math.abs(down.at(-1) - underAt.top) < 1, `the card under it glides aside to its old place: ${JSON.stringify(down)}`);
			const faults = frameFaults(frames, { maxStep: 40 });
			t.expect(faults.length === 0, `frames of Undo: ${JSON.stringify(faults.slice(0, 3))}`);
			t.expect(await dim(), "nothing left to take back: Undo is dim again");
			if (t.platform === "desktop") {
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 12 });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Z", code: "KeyZ", windowsVirtualKeyCode: 90, modifiers: 12 });
				await t.sleep(800);
				t.expect(!(await t.oracle.cards("day")).includes(leaving) && (await t.file()).includes(`- [x] ${leaving}`), `⌘⇧Z does it again: ${JSON.stringify((await t.oracle.cards("day")).slice(0, 3))}`);
			}
			return;
		}

		await t.stand(`step("step-two-columns")`);
		await t.sleep(600);
		const moving = (await t.oracle.cards("inbox"))[2];
		const movingAt = await cardBy(t, moving, "inbox");
		await tap(movingAt);
		await t.sleep(400);
		await press("Pick a date");
		await press("Soon");
		await t.sleep(700);
		t.expect((await t.oracle.cards("soon")).at(-1) === moving, `sent to Soon, it stands at Soon's end: ${JSON.stringify(await t.oracle.cards("soon"))}`);
		const frames = await t.record(undo, { cast: "moved-undo", settleMs: 900 });
		t.expect((await t.oracle.cards("inbox"))[2] === moving && !(await t.oracle.cards("soon")).includes(moving), `Undo takes it back to its place: ${JSON.stringify((await t.oracle.cards("inbox")).slice(0, 4))}`);
		const xs = trackOf(frames, movingAt.id).filter(Boolean).map((c) => c.x);
		t.expect(stepsOf(xs, -1) >= 3 && Math.abs(xs.at(-1) - movingAt.left) < 1, `it glides back from Soon, never vanishing: ${JSON.stringify(xs)}`);
		const faults = frameFaults(frames, { maxStep: 400 });
		t.expect(faults.length === 0, `frames of Undo of a move: ${JSON.stringify(faults.slice(0, 3))}`);
	},
};
