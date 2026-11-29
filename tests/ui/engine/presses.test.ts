// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pressedOn, pressMark } from "../../../obsidian/ui/engine/layers/press";

const marked = (part: Parameters<typeof pressMark>[0]): HTMLElement => {
	const el = document.createElement("div");
	for (const [name, value] of Object.entries(pressMark(part))) el.setAttribute(name, value);
	return el;
};

describe("what a press lands on is read in one place, by the parts' own marks (issue #50)", () => {
	it("a press inside a marked part counts as that part, and as every marked part around it", () => {
		const layer = marked("layer");
		const card = marked("task");
		const title = document.createElement("span");
		card.appendChild(title);
		layer.appendChild(card);
		expect([pressedOn(title, "task"), pressedOn(title, "layer"), pressedOn(title, "block"), pressedOn(title, "field")]).toEqual([true, true, false, false]);
		expect(pressedOn(document.createElement("div"), "layer", "task", "block", "field")).toBe(false);
		expect(pressedOn(null, "layer")).toBe(false);
	});

	it("the screen classifies no press by a part's CSS classes", () => {
		const screen = readFileSync("obsidian/ui/engine/view/TaskScreen.tsx", "utf8");
		const field = readFileSync("obsidian/ui/engine/view/QuickAdd.tsx", "utf8");
		const layers = readFileSync("obsidian/ui/engine/layers/Layers.tsx", "utf8");
		for (const source of [screen, field, layers]) expect(source).not.toMatch(/closest\??\.?\(\s*["'`][^"'`]*\.tc-(block|pinned|backdrop|panel|card|carried|quick)/);
	});
});
