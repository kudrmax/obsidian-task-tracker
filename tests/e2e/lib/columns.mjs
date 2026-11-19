import { sleep } from "./cdp.mjs";

/**
 * What E2's scenarios share (spec, «E2, the columns»): the stand's step «the columns» opened, a press as a person makes it
 * (a tap on the phone, a click on the Mac), and what a person reads on the ribbon: the titles over the columns in sight,
 * the day's title, the cards of a list.
 */

/** The stand's step 7: the whole ribbon over the columns' made-up tasks, on several days. */
export async function openColumns(t) {
	await t.cdp.eval(`(async () => { window.__tcStand.step("step-columns"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
}

/** A tap on the phone, a click on the Mac, at the middle of `rect`. */
export function press(t, rect) {
	return t.platform === "phone" ? t.input.tap(rect.x, rect.y) : t.input.click(rect.x, rect.y);
}

/** The titles over the columns a person sees, left to right. */
export async function columns(t) {
	return (await t.oracle.columns()).filter((title) => title !== "");
}

/** Whether the titles in sight are `want`; a failure named `what` when not. */
export async function shows(t, want, what) {
	const seen = await columns(t);
	return t.expect(JSON.stringify(seen) === JSON.stringify(want), `${what}: ${JSON.stringify(seen)}`);
}

/** The day's title as a person reads it. */
export function dayTitle(t) {
	return t.cdp.eval(`document.querySelector(".tc-day-title")?.textContent ?? null`);
}

/** The day's arrows and its title, where they stand. */
export async function dayNav(t) {
	return {
		back: await t.oracle.rect('.tc-day-nav [aria-label="Previous day"]'),
		on: await t.oracle.rect('.tc-day-nav [aria-label="Next day"]'),
		title: await t.oracle.rect(".tc-day-title"),
	};
}

/** The titles of the blocks on the calendar a person sees, top to bottom. */
export function blocksInView(t) {
	return t.cdp.eval(`(() => {
		const view = document.querySelector(".tc-stage-col.is-timeline").getBoundingClientRect();
		return [...document.querySelectorAll(".tc-stage-col.is-timeline [data-block]")]
			.map((el) => ({ el, r: el.getBoundingClientRect() }))
			.filter(({ r }) => r.right > view.left + 1 && r.left < view.right - 1 && r.width > 2)
			.sort((a, b) => a.r.top - b.r.top)
			.map(({ el }) => el.querySelector(".tc-card-title").textContent);
	})()`);
}

/** A width a person sees, rounded to a pixel: a column's, by its class. */
export async function widthOf(t, selector) {
	return Math.round((await t.oracle.rect(selector)).width);
}

/** A finger dragged on the phone, the mouse on the Mac, from `from` to `to` in `steps` moves `stepMs` apart. */
export async function drag(t, from, to, { steps = 20, stepMs = 16, restMs = 0 } = {}) {
	if (t.platform === "phone") return t.input.swipe(from, to, { steps, stepMs, restMs });
	await t.input.move(from.x, from.y);
	await t.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: from.x, y: from.y, button: "left", buttons: 1, clickCount: 1 });
	for (let i = 1; i <= steps; i++) {
		await t.input.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps, 1);
		await sleep(stepMs);
	}
	if (restMs) await sleep(restMs);
	await t.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: to.x, y: to.y, button: "left", buttons: 0, clickCount: 1 });
}

/** A key pressed on the Mac (with ⌘ when `meta`). */
export async function key(t, name, code, keyCode, meta = false) {
	const modifiers = meta ? 4 : 0;
	await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: keyCode, modifiers });
	await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: keyCode, modifiers });
}

/** The task id of the card a person reads as `title` (the frames name cards by it). */
export function idOf(t, title) {
	return t.cdp.eval(`(() => { const el = [...document.querySelectorAll(".task-calendar [data-id], .task-calendar [data-block]")].find((e) => e.querySelector(".tc-card-title")?.textContent === ${JSON.stringify(title)}); return el ? (el.dataset.id ?? el.dataset.block) : null; })()`);
}

/** Where the card `id` stood in each frame (null where it was not seen). */
export function trackOf(frames, id) {
	return frames.map((frame) => {
		const item = frame.items.find((it) => it.id === id && it.kind !== "copy");
		return item ? { ...item, t: frame.t } : null;
	});
}
