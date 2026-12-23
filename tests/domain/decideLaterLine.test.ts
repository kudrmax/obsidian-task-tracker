import { describe, expect, it } from "vitest";
import { formatTaskLine, type Markers, parseTaskLine } from "../../core/domain/TaskLine";
import { TaskDocument } from "../../core/domain/TaskDocument";

const M: Markers = { dueDate: "📅", slot: "⏰", repeat: "🔁", collapsed: "📁", decideLater: "🤔", labelTag: "label", labels: ["Важное"] };

const read = (line: string, markers = M) => parseTaskLine(line, markers)!.task;

describe("the Decide later marker on a line", () => {
	it("reads the last interval among the fields, in any order, and leaves it out of the text", () => {
		expect(read("- [ ] Итоги года 🤔 7 🗂️ Жизнь 📅 2027-01-03")).toMatchObject({ text: "Итоги года", decideLater: 7, projects: ["Жизнь"], dueDate: "2027-01-03" });
		expect(read("- [ ] Итоги года 📅 2027-01-03 🗂️ Жизнь 🤔 14")).toMatchObject({ text: "Итоги года", decideLater: 14, projects: ["Жизнь"], dueDate: "2027-01-03" });
		expect(read("- [ ] Trip 🔁 every day 🤔 3 📅 2027-01-03")).toMatchObject({ text: "Trip", decideLater: 3, dueDate: "2027-01-03" });
		expect(read("- [ ] Trip 📅 2027-01-03").decideLater).toBeNull();
	});

	it.each(["🤔", "🤔 0", "🤔 -3", "🤔 7.5", "🤔 soon", "🤔 007", "🤔 99999999999999999999"])("leaves «%s» as text", (field) => {
		expect(read(`- [ ] Trip ${field} 📅 2027-01-03`)).toMatchObject({ text: `Trip ${field}`, decideLater: null, dueDate: "2027-01-03" });
	});

	it("keeps the marker inside the text, or without the setting, as text", () => {
		expect(read("- [ ] Думать 🤔 7 раз")).toMatchObject({ text: "Думать 🤔 7 раз", decideLater: null });
		expect(read("- [ ] Trip 🤔 7", { dueDate: "📅", slot: "⏰" })).toMatchObject({ text: "Trip 🤔 7", decideLater: null });
	});

	it("is written right after the text, before the projects, and round-trips", () => {
		const line = "- [ ] Trip 🤔 7 🗂️ Жизнь #label/Важное 📁 📅 2027-01-03";
		expect(formatTaskLine(parseTaskLine(line, M)!, M)).toBe(line);
		expect(formatTaskLine(parseTaskLine("- [ ] Trip 📅 2027-01-03 🤔 7 #label/Важное 📁 🗂️ Жизнь", M)!, M)).toBe(line);
	});

	it("follows a custom marker", () => {
		const custom = { ...M, decideLater: "later" };
		const line = "- [ ] Trip later 7 📅 2027-01-03";
		expect(read(line, custom)).toMatchObject({ text: "Trip", decideLater: 7 });
		expect(formatTaskLine(parseTaskLine(line, custom)!, custom)).toBe(line);
	});

	it("a change of the marker alone is a change of the line", () => {
		const doc = TaskDocument.parse("## Soon\n- [ ] Trip 🤔 7 📅 2027-01-03\n", { now: "Now", soon: "Soon", done: "Done" }, M);
		const [entry] = doc.tasks("soon");
		expect(doc.replace(entry, { ...entry.task, decideLater: 14 }).serialize()).toContain("- [ ] Trip 🤔 14 📅 2027-01-03");
		expect(doc.replaceAll([[entry, { ...entry.task, decideLater: null }]]).serialize()).toContain("- [ ] Trip 📅 2027-01-03");
	});
});
