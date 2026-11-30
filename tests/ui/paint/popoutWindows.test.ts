// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { clearPriorityColors, showLabelPaint, showPriorityColors } from "../../../obsidian/ui/paint/priorityColors";
import { addWindowDocument } from "../../../obsidian/ui/paint/windowDocuments";

const popout = () => document.implementation.createHTMLDocument("popout");

describe("a popout window draws as the main one", () => {
	afterEach(() => {
		clearPriorityColors();
	});

	it("gets the colours already shown when it opens, and every later change until it closes", () => {
		showPriorityColors([{ name: "Важно", color: "red", titlePrefix: "" }]);
		showLabelPaint("blend");
		const doc = popout();
		const close = addWindowDocument(doc);
		expect(doc.head.querySelector("style")?.textContent).toBe(document.head.querySelector("style")?.textContent);
		expect(doc.body.classList.contains("tc-labels-blend")).toBe(true);
		showLabelPaint("stripes");
		expect(doc.body.classList.contains("tc-labels-blend")).toBe(false);
		close();
		showLabelPaint("blend");
		expect(doc.body.classList.contains("tc-labels-blend")).toBe(false);
	});
});

/** A listener on the main window's `document` or `window` never hears a popout window: the host's leaf and a note's block listen to their own (the engine's own guard keeps it from listening by hand at all). */
describe("the host listens to its own window", () => {
	const files = ["ScreenLeaf.ts", "ScreenBlock.ts", "NoteBlocks.ts", "ViewWatch.ts"];
	it.each(files)("%s", (file) => {
		const source = readFileSync(join(process.cwd(), "obsidian/host", file), "utf8");
		expect(source).not.toMatch(/registerDomEvent\((document|window),|\b(document|window)\.(add|remove)EventListener|\bdocument\.(hidden|activeElement|body)/);
	});
});
