import { describe, expect, it } from "vitest";
import { type LabelLevel, labelNameOf, labelsOfText, labelTitle, prefixedTitle, renamedLabelTags, sameLabels, toggledLabel, usableLabels } from "../../core/domain/Label";
import { formatTaskLine, parseTaskLine, type Markers } from "../../core/domain/TaskLine";

const M: Markers = { dueDate: "📅", slot: "⏰", priorities: ["p1"], labelTag: "label", labels: ["Важное", "Срочное", "Приоритет_1"] };

describe("labelsOfText", () => {
	it("takes the tags of known labels out of the text, anywhere in it, in its order", () => {
		expect(labelsOfText("Позвонить #label/Срочное в банк #label/Важное", "label", ["Важное", "Срочное"])).toEqual({ labels: ["Срочное", "Важное"], text: "Позвонить в банк" });
	});

	it("leaves a tag of another name, another folder and a word that only starts like a tag", () => {
		const text = "A #label/Другое #tag/Важное x#label/Важное";
		expect(labelsOfText(text, "label", ["Важное"])).toEqual({ labels: [], text });
	});

	it("reads a label tagged twice once", () => {
		expect(labelsOfText("A #label/Важное #label/Важное", "label", ["Важное"])).toEqual({ labels: ["Важное"], text: "A" });
	});
});

describe("a task line with labels", () => {
	it("reads the labels anywhere on the line, the date's end too, and writes them back after the text, before the date", () => {
		const p = parseTaskLine("- [ ] Позвонить #label/Важное в банк 📅 2026-11-03 #label/Срочное", M)!;
		expect(p.task).toMatchObject({ text: "Позвонить в банк", labels: ["Важное", "Срочное"], dueDate: "2026-11-03" });
		const q = parseTaskLine("- [ ] Позвонить #label/Важное в банк #label/Срочное 📅 2026-11-03", M)!;
		expect(q.task).toMatchObject({ text: "Позвонить в банк", labels: ["Важное", "Срочное"], dueDate: "2026-11-03" });
		expect(formatTaskLine(q, M)).toBe("- [ ] Позвонить в банк #label/Важное #label/Срочное 📅 2026-11-03");
	});

	it("reads a slot the tags come after", () => {
		const p = parseTaskLine("- [ ] Созвон ⏰ 2026-11-03 10:00-10:45 #label/Важное #label/Срочное", M)!;
		expect(p.task).toMatchObject({ text: "Созвон", labels: ["Важное", "Срочное"], slot: { date: "2026-11-03", start: 600, end: 645 } });
	});

	it("reads the priority and the labels of a line that has both", () => {
		expect(parseTaskLine("- [ ] p1 A #label/Важное", M)!.task).toMatchObject({ priority: "p1", text: "A", labels: ["Важное"] });
	});

	it("keeps a line without labels as it is", () => {
		const p = parseTaskLine("- [ ] A #label/Другое", M)!;
		expect(p.task.labels).toEqual([]);
		expect(formatTaskLine(p, M)).toBe("- [ ] A #label/Другое");
	});
});

describe("names", () => {
	it("shows underscores as spaces and writes spaces as underscores", () => {
		expect(labelTitle("Приоритет_1")).toBe("Приоритет 1");
		expect(labelNameOf("  Важное и  срочное ")).toBe("Важное_и_срочное");
	});

	it("uses a one-word name without #, the first of two alike", () => {
		const labels = [{ name: "A", color: "red", titlePrefix: "" }, { name: "", color: "red", titlePrefix: "" }, { name: "#B", color: "red", titlePrefix: "" }, { name: "A", color: "blue", titlePrefix: "" }] as const;
		expect(usableLabels(labels)).toEqual([{ name: "A", color: "red", titlePrefix: "" }]);
	});

	it("toggles a label on at the end, off where it is", () => {
		expect(toggledLabel(["A"], "B")).toEqual(["A", "B"]);
		expect(toggledLabel(["A", "B"], "A")).toEqual(["B"]);
	});
});


describe("a title with its labels' prefixes", () => {
	const label = (titlePrefix: string): LabelLevel => ({ name: `L${titlePrefix}`, color: "red", titlePrefix });

	it("joins two emoji with no space, then one space before the title", () => {
		expect(prefixedTitle([label("🔥"), label("⏰")], "Задача")).toBe("🔥⏰ Задача");
	});

	it("puts one space between an emoji and a word, either way round", () => {
		expect(prefixedTitle([label("🔥"), label("СРОЧНО")], "Задача")).toBe("🔥 СРОЧНО Задача");
		expect(prefixedTitle([label("СРОЧНО"), label("🔥")], "Задача")).toBe("СРОЧНО 🔥 Задача");
	});

	it("puts one space between two words", () => {
		expect(prefixedTitle([label("СРОЧНО"), label("ВАЖНО")], "Задача")).toBe("СРОЧНО ВАЖНО Задача");
	});

	it("leaves the title alone without a prefix, and never starts with a space", () => {
		expect(prefixedTitle([], "Задача")).toBe("Задача");
		expect(prefixedTitle([label("")], "Задача")).toBe("Задача");
		expect(prefixedTitle([label("  "), label("🔥")], "Задача")).toBe("🔥 Задача");
	});

	it("takes each prefix trimmed, whatever spaces were typed around it", () => {
		expect(prefixedTitle([label(" 🔥 "), label("⏰  ")], "Задача")).toBe("🔥⏰ Задача");
		expect(prefixedTitle([label("СРОЧНО "), label(" ВАЖНО")], "Задача")).toBe("СРОЧНО ВАЖНО Задача");
	});

	it("reads emoji of joined, varied, toned, keycap and flag kinds as emoji", () => {
		for (const emoji of ["👨‍👩‍👧", "❤️", "👍🏽", "1️⃣", "🇷🇺", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "🔥⏰"]) {
			expect(prefixedTitle([label(emoji), label("🔥")], "A")).toBe(`${emoji}🔥 A`);
		}
	});

	it("reads digits, signs and a word with an emoji as words", () => {
		for (const word of ["1", "#", "!!", "🔥x"]) {
			expect(prefixedTitle([label(word), label("🔥")], "A")).toBe(`${word} 🔥 A`);
		}
	});
});

describe("sameLabels", () => {
	it("tells labels apart by their prefix", () => {
		expect(sameLabels([{ name: "A", color: "red", titlePrefix: "🔥" }], [{ name: "A", color: "red", titlePrefix: "" }])).toBe(false);
		expect(sameLabels([{ name: "A", color: "red", titlePrefix: "🔥" }], [{ name: "A", color: "red", titlePrefix: "🔥" }])).toBe(true);
	});
});

describe("renamedLabelTags", () => {
	it("renames the label's tags only, leaving another name, another folder and a longer name", () => {
		const text = "A #label/Work #label/Workout #tag/Work x#label/Work #label/Work";
		expect(renamedLabelTags(text, "label", "Work", "Deep_work")).toBe("A #label/Deep_work #label/Workout #tag/Work x#label/Work #label/Deep_work");
	});
});
