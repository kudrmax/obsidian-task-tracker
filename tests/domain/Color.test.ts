import { describe, expect, it } from "vitest";
import { hexColor, isPresetColor, usableColor } from "../../core/domain/Color";

describe("a colour a label may be drawn in", () => {
	it("is a preset or a code as the settings write it", () => {
		expect(["red", "#FF6A00"].map(usableColor)).toEqual([true, true]);
		expect(["#ff6a00", "FF6A00", " #FF6A00", "purple", "#FFF", "red; x", "clear"].map(usableColor)).toEqual([false, false, false, false, false, false, false]);
	});
});

describe("a colour's code", () => {
	it("reads six hex digits with or without the #, in any case", () => {
		expect(hexColor("ff6a00")).toBe("#FF6A00");
		expect(hexColor("#Ff6A00")).toBe("#FF6A00");
		expect(hexColor("  #ff6a00 ")).toBe("#FF6A00");
	});

	it("reads nothing else", () => {
		for (const text of ["", "#", "ff6a0", "ff6a000", "#gg6a00", "##ff6a00", "red"]) expect(hexColor(text), text).toBeNull();
	});

	it("tells a preset from a code", () => {
		expect(isPresetColor("teal")).toBe(true);
		expect(isPresetColor("#FF6A00")).toBe(false);
	});
});
