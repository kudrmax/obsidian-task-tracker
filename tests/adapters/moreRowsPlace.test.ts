import { describe, expect, it } from "vitest";
import { AssistantAnswers } from "../../obsidian/host/AssistantAnswers";
import { keptDevice, MemoryModel } from "../../obsidian/memoryCore";
import { standSource } from "../../obsidian/stand/standSource";
import { NOW } from "./standCore";

describe("«⋯»'s assistant rows by where the screen stands (issue #68, Decision 8 of the topic filter)", () => {
	it("the main screen offers Best task and Find by topic; a project note's block, Best task alone, its tap asked at the note's place", async () => {
		let kept: unknown = null;
		const model = new MemoryModel();
		const taps: { id: string; place: string }[] = [];
		const source = await standSource(
			keptDevice(() => kept, (value) => (kept = value)),
			(error) => {
				throw error;
			},
			() => NOW,
			undefined,
			{
				model,
				more: (service) => {
					const answers = new AssistantAnswers(service, () => new Promise(() => undefined));
					const tap = answers.tap.bind(answers);
					answers.tap = (id, target, input) => (taps.push({ id, place: target.place }), tap(id, target, input));
					return answers;
				},
			},
		);
		expect(source.port.moreRows().map((row) => [row.label, row.asks])).toEqual([["Best task", null], ["Find by topic", "Topic"]]);
		const block = source.port.within({ node: null, project: null }, { wide: true, note: "Проект.md" });
		expect(block.moreRows().map((row) => row.label)).toEqual(["Best task"]);
		block.pressMore("bestTask");
		expect(taps).toEqual([{ id: "bestTask", place: "note" }]);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(model.asked).toBe(true);
	});
});
