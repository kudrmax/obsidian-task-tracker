import { cardBy } from "../lib/carry.mjs";
import { LAYER_MS } from "../../../obsidian/ui/engine/layers/motion.ts";
import { easedOut, frameFaults, glided, tooFast, trackOf } from "../lib/frames.mjs";
import { menuButton } from "../lib/menu.mjs";

/**
 * E2, a card leaving (F21, F295, F296; spec, principle 3; Decision 132): a task done, deleted or sent where the screen
 * doesn't show it fades where it stands, and the cards under it glide up into its place. Nothing jumps, flickers or
 * doubles; the tasks file says what happened.
 */
const WHOLE = 0.9;

/** The first frame a card under the leaving one moved up, and the leaving card's opacity then: it was already fading. */
const fadingWhenTheyMove = (leaving, under, top) => {
	const first = under.findIndex((item) => item && item.y < top - 0.5);
	return first < 0 ? null : (leaving[first]?.o ?? 0);
};

export default {
	name: "e21-cards-leave",
	features: ["E2: a card leaving (F21, F295, F296)"],
	cases: ["done", "deleted", "sent away"],
	async run(t, item) {
		const tap = (p) => (t.platform === "phone" ? t.input.tap(p.x, p.y) : t.input.click(p.x, p.y));
		const press = async (words) => {
			const at = await menuButton(t, words);
			if (t.expect(at !== null, `the menu shows «${words}»`)) await tap(at);
			await t.sleep(300);
		};
		await t.cdp.eval(`(() => { window.__warned = []; const warn = console.warn; console.warn = (...args) => { window.__warned.push(String(args[0])); warn(...args); }; return 1; })()`);
		const [, leaving, under] = await t.oracle.cards("day");
		const leavingAt = await cardBy(t, leaving, "day");
		const underAt = await cardBy(t, under, "day");
		const frames = await t.record(
			async () => {
				await tap(leavingAt);
				await t.sleep(400);
				if (item === "done") await press("Done");
				if (item === "deleted") {
					await press("Delete");
					await press("Delete");
				}
				if (item === "sent away") await press("Tomorrow");
			},
			{ cast: item.replace(" ", "-"), settleMs: 900 },
		);
		t.expect(!(await t.oracle.cards("day")).includes(leaving), `the task leaves its list: ${JSON.stringify(await t.oracle.cards("day"))}`);
		const line = (await t.file()).split("\n").find((l) => l.includes(leaving)) ?? null;
		if (item === "done") t.expect(line?.startsWith("- [x]"), `the file has it done: ${line}`);
		if (item === "deleted") t.expect(line === null, `the file has it no more: ${line}`);
		if (item === "sent away") t.expect(line?.startsWith("- [ ]") && line.includes("📅"), `the file has it on another day: ${line}`);
		const fading = trackOf(frames, leavingAt.id);
		const below = trackOf(frames, underAt.id);
		const opacity = fadingWhenTheyMove(fading, below, underAt.top);
		const vanished = tooFast(frames, fading.map((card) => card?.o ?? null), { from: 1, to: 0, pace: (ms) => easedOut(ms, LAYER_MS.close), slack: 0.05 });
		t.expect(vanished.length === 0, `it fades where it stands at the design's pace, never vanishing in a frame: ${JSON.stringify(vanished)}`);
		t.expect(fading.filter(Boolean).every((card) => Math.abs(card.y - leavingAt.top) < 1), "it fades where it stood, without moving");
		t.expect(opacity !== null && opacity < WHOLE, `it is fading by the time the card under it moves up: ${opacity}`);
		const jumped = tooFast(frames, below.map((card) => card?.y ?? underAt.top), { from: underAt.top, to: leavingAt.top, pace: glided, slack: 1, drawnAfter: true });
		t.expect(jumped.length === 0 && Math.abs(below.at(-1).y - leavingAt.top) < 1, `the card under it glides up into its place: ${JSON.stringify(jumped)}, at the end ${below.at(-1)?.y}`);
		const faults = frameFaults(frames, { maxStep: 40 });
		t.expect(faults.length === 0, `frames of a task leaving: ${JSON.stringify(faults.slice(0, 3))}`);
		await t.cdp.eval(`(() => { const s = document.querySelector('[data-list="day"]'); s.scrollTop = s.scrollHeight; return 1; })()`);
		await t.sleep(300);
		const warned = await t.cdp.eval("window.__warned");
		t.expect(warned.length === 0, `no warning in the console, the list scrolled after (a leaving row is no row of the virtualizer): ${JSON.stringify(warned)}`);
	},
};
