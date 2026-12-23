import { sleep } from "../lib/cdp.mjs";

/** Each task of a list in the file as «title:level». */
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
 * The plus (the old plugin's F174, F178–F181): a tap opens the new task's field in its list, at the end of Inbox; Enter
 * writes the task and opens an empty field right under it; Tab makes the field a subtask of the task above; Enter on an
 * empty subtask's field steps it out, on an empty field closes it; a tap elsewhere and Escape write what was
 * typed and close it (#90). The words typed are the field's editor's (Input.insertText), the keys real key events.
 */
export default {
	name: "e6-plus",
	features: ["The plus and the new task's field"],
	async run(t) {
		await t.cdp.eval(`(async () => { window.__tcStand.step("step-two-columns"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		const file = async () => levels(await t.cdp.eval(`window.__tcStand.fileText()`), "Inbox");
		const plus = await t.cdp.eval(`(() => { const r = document.querySelector(".task-calendar button.tc-plus").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		const tap = async (p) => {
			if (t.platform === "phone") {
				await t.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 0 }] });
				await t.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
			} else {
				await t.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", buttons: 1, clickCount: 1 });
				await t.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", buttons: 0, clickCount: 1 });
			}
		};
		const key = async (key, code, vk, modifiers = 0) => {
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, modifiers });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, modifiers });
		};
		const field = () => t.cdp.eval(`!!document.querySelector(".tc-entry")`);

		await tap(plus);
		await sleep(500);
		t.expect(await t.cdp.eval(`!!document.activeElement?.closest(".tc-entry")`), "a tap on the plus opens the field, typing into it at once");
		await t.cdp.send("Input.insertText", { text: "Новая задача" });
		await key("Enter", "Enter", 13);
		await sleep(400);
		await t.cdp.send("Input.insertText", { text: "Вторая" });
		await key("Tab", "Tab", 9);
		await sleep(150);
		await key("Enter", "Enter", 13);
		await sleep(400);
		let inbox = await file();
		t.expect(JSON.stringify(inbox.slice(-2)) === JSON.stringify(["Новая задача:0", "Вторая:1"]), `Enter writes and opens the next field; Tab: a subtask: ${JSON.stringify(inbox.slice(-3))}`);
		await key("Enter", "Enter", 13);
		await sleep(300);
		t.expect(await field(), "Enter on an empty subtask's field steps it out, the field stays");
		await key("Enter", "Enter", 13);
		await sleep(300);
		t.expect(!(await field()), "Enter on an empty field closes it");

		await tap(plus);
		await sleep(400);
		await t.cdp.send("Input.insertText", { text: "Третья" });
		await tap({ x: plus.x - 300, y: plus.y - 400 });
		await sleep(500);
		inbox = await file();
		t.expect(inbox.at(-1) === "Третья:0" && !(await field()), `a tap elsewhere writes what was typed and closes: ${JSON.stringify(inbox.slice(-2))}`);
		/** A mouse's click on a card opens its menu too (only a finger's tap does nothing but end typing, Decision 93): it closes before the plus is pressed again. */
		if (t.platform === "desktop") {
			await key("Escape", "Escape", 27);
			await sleep(400);
		}

		await tap(plus);
		await sleep(400);
		await t.cdp.send("Input.insertText", { text: "Четвёртая" });
		await key("Escape", "Escape", 27);
		await sleep(400);
		inbox = await file();
		t.expect(inbox.at(-1) === "Четвёртая:0" && !(await field()), `Escape writes what was typed and closes (#90): ${JSON.stringify(inbox.slice(-2))}`);

		/** Carried (the old plugin's F175–F176): the plus moves at once; the rows part where it is; let go there, the field opens there. */
		/** Aimed at a card in the middle of the list's room, away from the edges where a held card scrolls the list. */
		const target = await t.cdp.eval(`(() => { const list = document.querySelector('[data-list="inbox"]').getBoundingClientRect(); const mid = list.top + list.height / 2; const cards = [...document.querySelectorAll('[data-list="inbox"] .tc-card[data-id]')]; const e = cards.find((c) => c.getBoundingClientRect().top >= mid); const r = e.getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + 4, title: e.querySelector(".tc-card-title").textContent }; })()`);
		const press = async (type, p) =>
			t.platform === "phone"
				? t.cdp.send("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd" }[type], touchPoints: type === "up" ? [] : [{ x: p.x, y: p.y, id: 0 }] })
				: t.cdp.send("Input.dispatchMouseEvent", { type: { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[type], x: p.x, y: p.y, button: "left", buttons: type === "up" ? 0 : 1, clickCount: 1 });
		await press("down", plus);
		let at = plus;
		for (let i = 1; i <= 30; i++) {
			at = { x: plus.x + ((target.x - plus.x) * i) / 30, y: plus.y + ((target.y - plus.y) * i) / 30 };
			await press("move", at);
			await sleep(16);
		}
		await sleep(400);
		const held = await t.cdp.eval(`(() => ({ ring: !!document.querySelector(".tc-plus-ring"), gap: !!document.querySelector('[data-list="inbox"] .tc-drag-source.is-lifted') }))()`);
		await press("up", at);
		await sleep(500);
		t.expect(held.ring && held.gap, `the plus carried: a ring at its place, the rows parted for it: ${JSON.stringify(held)}`);
		t.expect(await field(), "let go among the rows, the field opens there");
		t.expect(await t.cdp.eval(`(() => { const s = getSelection(); return !!document.activeElement?.closest(".tc-entry") && s.rangeCount > 0 && !!s.anchorNode?.parentElement?.closest(".tc-entry"); })()`), "the field the carried plus opened takes the typing at once, its caret in it, as after a tap (issue #58)");
		await t.cdp.send("Input.insertText", { text: "Через плюс" });
		await key("Enter", "Enter", 13);
		await sleep(400);
		await key("Escape", "Escape", 27);
		await sleep(300);
		inbox = await file();
		/** Before the card it was let go on, at that card's level: a sibling of a subtask is a subtask too. */
		const before = inbox.findIndex((x) => x.startsWith(`${target.title}:`));
		t.expect(before > 0 && inbox[before - 1] === `Через плюс:${inbox[before].split(":").at(-1)}`, `the task written where the plus was let go, before «${target.title}», at its level: ${JSON.stringify(inbox)}`);

		await press("down", plus);
		for (let i = 1; i <= 8; i++) {
			await press("move", { x: plus.x - i * 20, y: plus.y - i * 15 });
			await sleep(16);
		}
		for (let i = 7; i >= 0; i--) {
			await press("move", { x: plus.x - i * 20, y: plus.y - i * 15 });
			await sleep(16);
		}
		await sleep(200);
		const back = await t.cdp.eval(`!!document.querySelector(".tc-plus-ring.is-cross.is-hot")`);
		await press("up", plus);
		await sleep(400);
		t.expect(back, "back over its ring, the ring shows the cross of cancel (issue #59)");
		t.expect(!(await field()), "let go back on its ring, nothing opens");

		/** Over the calendar too (issue #59): the plus taken out over the calendar and back over its ring cancels, it opens no field at a minute. */
		await t.cdp.eval(`(async () => { window.__tcStand.step("step-calendar"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		const onCal = await t.cdp.eval(`(() => { const r = document.querySelector(".task-calendar button.tc-plus").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		await press("down", onCal);
		for (let i = 1; i <= 8; i++) {
			await press("move", { x: onCal.x - i * 20, y: onCal.y - i * 30 });
			await sleep(16);
		}
		const wasOverCalendar = await t.cdp.eval(`document.elementsFromPoint(${onCal.x}, ${onCal.y}).some((e) => e.matches(".tc-timeline, .tc-canvas"))`);
		for (let i = 7; i >= 0; i--) {
			await press("move", { x: onCal.x - i * 20, y: onCal.y - i * 30 });
			await sleep(16);
		}
		await sleep(200);
		const backOnCal = await t.cdp.eval(`!!document.querySelector(".tc-plus-ring.is-cross.is-hot")`);
		await press("up", onCal);
		await sleep(400);
		t.expect(wasOverCalendar, "the plus stands over the calendar");
		t.expect(backOnCal, "back over its ring from the calendar, the ring shows the cross of cancel (issue #59)");
		t.expect(!(await field()), "let go back on its ring from the calendar, nothing opens (issue #59)");
		await t.cdp.eval(`(async () => { window.__tcStand.step("whole-screen"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
	},
};
