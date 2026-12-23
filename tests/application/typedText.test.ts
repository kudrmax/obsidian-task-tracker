import { describe, expect, it } from "vitest";
import { typedStructure } from "../../core/application/typedText";
import { DEFAULT_SETTINGS } from "../../core/settings";

/** Typed text never becomes structure (Jarvis spec, Decision 32): a field's marker in an agent's title or step is refused. */
describe("typedStructure", () => {
	const title = (text: string) => typedStructure(text, DEFAULT_SETTINGS, "title");
	const description = (text: string) => typedStructure(text, DEFAULT_SETTINGS, "description");

	it("names the structure a title's text would make", () => {
		expect(title("Fix the sink 🗂️ Дом")).toBe("project");
		expect(title("Fix the sink 🗂 Дом")).toBe("project");
		expect(title("Fix the sink #label/Focus")).toBe("label");
		expect(title("Fix the sink #Label/Unknown")).toBe("label");
		expect(title("Fix the sink 📅 2026-12-10")).toBe("date");
		expect(title("Fix the sink 📅 tomorrow")).toBe("date");
		for (const marker of ["⏰", "🚨", "📌", "🔕"]) expect(title(`Fix the sink ${marker} 2026-12-10 10:00`)).toBe("time");
		expect(title("Water plants 🔁 every day")).toBe("repeat");
		expect(title("Plan the trip 📁")).toBe("fold");
		expect(title("Plan the trip 🤔 7")).toBe("decideLater");
		expect(title("[x] Fix the sink")).toBe("status");
		expect(title("  [/] Fix the sink")).toBe("status");
	});

	it("leaves plain text, links, wikilinks, URLs and ordinary #tags alone", () => {
		for (const text of ["Fix the sink", "Read [[Course notes|the notes]]", "See [the docs](https://example.com/a?b=1#c)", "Buy milk #shopping", "Call at 10:00 on 2026-12-10", "Labels/ok", "[[Note]] first"]) expect(title(text)).toBeNull();
	});

	it("in a description only a checkbox line is structure: it would be a subtask", () => {
		expect(description("- [ ] a step")).toBe("checkbox");
		expect(description("plain\n\t- [x] done step")).toBe("checkbox");
		expect(description("[ ] a step")).toBe("checkbox");
		expect(description("- a point 📅 2026-12-10 🗂️ Дом #label/Focus")).toBeNull();
		expect(description("- [link](https://example.com)\n- [[Note]]")).toBeNull();
	});

	it("reads the settings' own markers", () => {
		const settings = { ...DEFAULT_SETTINGS, dueDateMarker: "@due", labelTag: "tag" };
		expect(typedStructure("Fix @due 2026-12-10", settings, "title")).toBe("date");
		expect(typedStructure("Fix 📅 2026-12-10", settings, "title")).toBeNull();
		expect(typedStructure("Fix #tag/Focus", settings, "title")).toBe("label");
		expect(typedStructure("Fix #label/Focus", settings, "title")).toBeNull();
	});
});
