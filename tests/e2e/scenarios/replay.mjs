/**
 * Max's real trackpad input and the synthetic chains (tests/e2e/recordings), replayed with their own timing: every stroke
 * turns the ribbon exactly one place its way (past Now–calendar, a day), the momentum tail nothing, and the ribbon never
 * stalls between places. Wherever the hand rests the screen stands exactly where the strokes so far lead (the pager's rule
 * over the same events); a recording's `.expect.json` holds the rule to the strokes the person meant. The same run every
 * time, however loaded the machine (spec, Decision 76).
 */
import { readdirSync } from "node:fs";
import { WheelStrokes } from "../../../obsidian/ui/engine/gestures/wheelStrokes.ts";

const RECORDINGS = new URL("../recordings/", import.meta.url).pathname;

export default {
	name: "replay",
	features: ["F35", "F292"],
	platforms: ["desktop"],
	/** Each recording is a case of its own, on a freshly opened screen. */
	cases: readdirSync(RECORDINGS).filter((f) => f.endsWith(".json") && !f.endsWith(".expect.json")).sort(),
	async run(t, file) {
		await t.setStop("soon");
		const result = await t.replay(file, { startPlace: 1, pager: () => new WheelStrokes() });
		t.expect(result.ok, `${file}: ${result.strokes} strokes, ${result.rests} rests, the rule as meant ${result.ruleAgrees}, rests astray ${JSON.stringify(result.astray)}, stalls ${result.stalls}, frame faults ${JSON.stringify(result.faults.slice(0, 3))}`);
	},
};
