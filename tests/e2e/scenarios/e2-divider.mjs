import { drag, openColumns, shows, widthOf } from "../lib/columns.mjs";
import { frameFaults } from "../lib/frames.mjs";

/**
 * E2, the divider (F25, F51–F53; docs/plugin/screen.md, «Лента колонок»; CLAUDE.md, «Behaviours Max had to ask for
 * twice»): at the day and its calendar the divider sets the list's width, dragged by its line or its handle; brought
 * slowly to the middle it holds there, a fast drag passes by; the width is kept on the device. At Inbox and at Soon the
 * two columns split the window in half whatever the divider was set to, and nothing there swipes under a finger on it.
 */
export default {
	name: "e2-divider",
	features: ["E2: the divider (F51–F53), halves at Inbox and Soon (Max)"],
	async run(t) {
		await openColumns(t);
		const view = await t.oracle.rect(".task-calendar");
		const half = Math.round((view.width - 16) / 2);
		const list = () => widthOf(t, ".tc-stage-col.is-day");
		const calendar = () => widthOf(t, ".tc-stage-col.is-timeline");
		t.expect(Math.abs((await list()) - half) <= 1, `the list opens in the middle: ${await list()} of ${view.width}`);

		const handle = async () => t.oracle.rect(".tc-divider.is-ribbon .tc-divider-handle");
		const at = await handle();
		const narrower = Math.min(60, half - 110);
		const fast = await t.frames(() => drag(t, at, { x: at.x - narrower, y: at.y }, { steps: 6, stepMs: 12 }), { cast: "divider-fast", maxStep: 260 });
		await t.sleep(400);
		t.expect(Math.abs((await list()) - (half - narrower)) <= 2, `dragged by its handle, the list follows it: ${await list()} for ${half - narrower}`);
		t.expect(Math.abs((await list()) + 16 + (await calendar()) - view.width) <= 2, `the calendar takes the rest: ${await list()} + ${await calendar()} of ${view.width}`);
		await shows(t, ["Today"], "a drag of the divider never swipes the ribbon");
		t.expect(fast.length === 0, `frames of the divider dragged: ${JSON.stringify(fast.slice(0, 3))}`);

		const line = await t.oracle.rect(".tc-divider.is-ribbon");
		const lower = { x: line.x, y: line.top + line.height * 0.7 };
		await drag(t, lower, { x: lower.x + narrower - 4, y: lower.y }, { steps: 40, stepMs: 40, restMs: 200 });
		await t.sleep(400);
		t.expect(Math.abs((await list()) - half) <= 1, `brought slowly near the middle by its line, it holds to the middle: ${await list()} for ${half}`);

		const past = await handle();
		await drag(t, past, { x: past.x + 40, y: past.y }, { steps: 4, stepMs: 10 });
		await t.sleep(400);
		t.expect(Math.abs((await list()) - (half + 40)) <= 2, `a fast drag passes the middle by: ${await list()} for ${half + 40}`);
		const set = await list();

		await t.setStop("soon");
		const soon = await widthOf(t, ".tc-stage-col.is-soon");
		t.expect(Math.abs(soon - half) <= 1 && Math.abs((await list()) - half) <= 1, `at Soon the two columns split the window in half whatever the divider says: ${soon}, ${await list()} of ${view.width}`);
		await t.setStop("inbox");
		t.expect(Math.abs((await widthOf(t, ".tc-stage-col.is-inbox")) - half) <= 1 && Math.abs((await widthOf(t, ".tc-stage-col.is-soon")) - half) <= 1, `and at Inbox: ${await widthOf(t, ".tc-stage-col.is-inbox")}`);
		await t.shot("inbox-halves");

		/** Between Soon and the calendar the list goes from a half to the divider's width with the strip, never jumping. */
		await t.setStop("soon");
		const widths = await t.record(() => t.setStop("calendar"), { cast: "soon-to-calendar", settleMs: 200 });
		t.expect(Math.abs((await list()) - set) <= 1, `back beside the calendar the list is the divider's again: ${await list()} for ${set}`);
		const faults = frameFaults(widths, { maxStep: 400, monotonic: "x" });
		t.expect(faults.length === 0, `frames of the strip carrying the widths: ${JSON.stringify(faults.slice(0, 3))}`);

		/** Kept on the device: the screen opened again stands where it was left, the divider where it was let go. */
		await t.setStop("soon");
		await t.open();
		await openColumns(t);
		await shows(t, ["Soon", "Today"], "opened again, the screen stands where it was left");
		await t.setStop("calendar");
		t.expect(Math.abs((await list()) - set) <= 1, `and the divider where it was let go: ${await list()} for ${set}`);
		await t.shot("kept");
	},
};
