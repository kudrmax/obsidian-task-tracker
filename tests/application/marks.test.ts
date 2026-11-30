import { describe, expect, it } from "vitest";
import { draftMarksOf, markColors, MOST_CARD_COLORS } from "../../core/application/marks";
import { CLEAR_COLOR, type LabelLevel } from "../../core/domain/Label";

const label = (name: string, color: string): LabelLevel => ({ name, color: color as LabelLevel["color"], titlePrefix: "" });

describe("markColors", () => {
	it("paints a card of several labels in its first four labels' colours, in the settings' order", () => {
		const labels = ["red", "orange", "yellow", "green", "blue"].map((color, i) => label(`l${i}`, color));
		expect(MOST_CARD_COLORS).toBe(4);
		expect(markColors(labels)).toEqual(["red", "orange", "yellow", "green"]);
	});

	it("leaves a clear label out: Focus and a clear label paint Focus alone, only clear labels none", () => {
		const focus = label("Focus", "blue");
		const skip = label("Skip", CLEAR_COLOR);
		expect(markColors([skip, focus])).toEqual(["blue"]);
		expect(markColors([skip])).toEqual([]);
	});

	it("counts only coloured labels towards MOST_CARD_COLORS", () => {
		const labels = [label("c", CLEAR_COLOR), ...["red", "orange", "yellow", "green", "blue"].map((color, i) => label(`l${i}`, color))];
		expect(markColors(labels)).toEqual(["red", "orange", "yellow", "green"]);
	});

	it("paints nothing without labels", () => {
		expect(markColors([])).toEqual([]);
	});
});

describe("markColors over colours that can't be drawn", () => {
	it("leaves out a label of a broken code as it does a clear one", () => {
		expect(markColors([label("a", "#12345"), label("b", "purple"), label("c", "green")])).toEqual(["green"]);
	});
});

describe("draftMarksOf", () => {
	it("tints nothing for a clear label alone, and its tile carries clear", () => {
		const skip = label("Skip", CLEAR_COLOR);
		const draft = draftMarksOf(["Skip"], [skip]);
		expect(draft.tint).toBeNull();
		expect(draft.tiles.labels).toEqual([{ mark: skip, on: true }]);
	});

	it("offers every label as a tile, on for the ones chosen, and tints by the first coloured one", () => {
		const red = label("Hot", "red");
		const blue = label("Work", "blue");
		expect(draftMarksOf(["Work"], [red, blue])).toEqual({ labels: [blue], tint: "blue", colors: ["blue"], tiles: { labels: [{ mark: red, on: false }, { mark: blue, on: true }] } });
		expect(draftMarksOf([], [red])).toEqual({ labels: [], tint: null, colors: [], tiles: { labels: [{ mark: red, on: false }] } });
	});
});
