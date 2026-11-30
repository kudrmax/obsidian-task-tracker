import { describe, expect, it } from "vitest";
import { funnelModel } from "../../../core/application/funnelModel";
import { funnelPlaceShowing } from "../../../core/application/screenPlaces";
import { DEFAULT_SETTINGS } from "../../../core/settings";
import { DayLine, Strip, WHOLE } from "../../../obsidian/ui/engine/layout/columns";

const whole = funnelModel(DEFAULT_SETTINGS);
const split = funnelModel({ ...DEFAULT_SETTINGS, soonSplit: true });

describe("the ribbon's strip is the core's funnel (spec 2026-11-30, Decisions 15, 16)", () => {
	it("keeps Soon whole's strip for the guarded tests exactly as the core gives it with Split Soon off", () => {
		expect(WHOLE.columns).toEqual(whole.strip);
		expect(WHOLE.stops).toEqual(whole.places);
		for (const stop of whole.stops) expect(WHOLE.shownAt(stop.place)).toEqual(stop.columns);
	});

	it("stands at four places with Soon split, one a step, each list's place in halves", () => {
		const strip = new Strip(split);
		expect(strip.stops).toEqual(["inbox", "soonFar", "soonNear", "calendar"]);
		expect(strip.stops.map((stop) => strip.offsetOf(stop))).toEqual([0, 1, 2, 3]);
		expect(strip.calendar).toBe(3);
		expect((strip.width * strip.share) / 100).toBe(50);
		expect(strip.stepped("calendar", 0, -1)).toEqual({ stop: "soonNear", day: 0 });
		expect(strip.stepped("soonNear", 0, -1)).toEqual({ stop: "soonFar", day: 0 });
		expect(strip.stepped("inbox", 0, 1)).toEqual({ stop: "soonFar", day: 0 });
		expect(strip.dayColumnWidth(2)).toContain(" 0 * ");
		expect(strip.dayColumnWidth(3)).toContain(" 1 * ");
		expect(DayLine.plain(0, strip).placeOf("soonFar", 0)).toBe(1);
	});

	it("stands a place of the other Soon where the core shows its list now", () => {
		const showing = (on: boolean) => (list: Parameters<typeof funnelPlaceShowing>[0], at: Parameters<typeof funnelPlaceShowing>[1]) => funnelPlaceShowing(list, at, on);
		expect(new Strip(split).stopFor("soon", showing(true))).toBe("soonNear");
		expect(new Strip(whole).stopFor("soonFar", showing(false))).toBe("soon");
		expect(new Strip(whole).stopFor("soonNear", showing(false))).toBe("soon");
		expect(new Strip(split).stopFor("done", showing(true))).toBe("done");
		expect(new Strip(split).stopFor("inbox", showing(true))).toBe("inbox");
	});
});
