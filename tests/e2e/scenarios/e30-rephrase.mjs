import { cardBy } from "../lib/carry.mjs";
import { menuButton, menuNow } from "../lib/menu.mjs";

/**
 * Rephrase (issue #84; docs/plugin/assistant.md «Переформулировать»): a task's menu offers Rephrase last before Delete; a
 * tap closes the menu and the question waits for the model, the menu's task alone sent with its subtasks. The answer renames
 * the task and opens the popup «Rephrase» with the new title and the old one; one Undo takes it back. The model is the
 * page's own in memory, answered by the check.
 */
export default {
	name: "e30-rephrase",
	features: ["Rephrase (issue #84)"],
	platforms: ["desktop"],
	async run(t) {
		const click = async (p) => {
			await t.input.click(p.x, p.y);
			await t.sleep(400);
		};
		await t.setStop("soon");
		const title = (await t.oracle.cards("day"))[3];
		await click(await cardBy(t, title, "day"));
		const words = (await menuNow(t))?.words ?? [];
		t.expect(words.includes("Rephrase") && words.indexOf("Rephrase") < words.lastIndexOf("Delete"), `the menu offers Rephrase before Delete: ${JSON.stringify(words)}`);
		await t.shot("menu");
		const row = await menuButton(t, "Rephrase");
		if (!t.expect(row !== null, "Rephrase can be pressed")) return;
		await click(row);
		t.expect((await menuNow(t)) === null || !(await menuNow(t)).words.includes("Rephrase"), "the menu closes");
		t.expect(await t.stand("assistantAsked()"), "the question waits for the model");
		const sent = await t.stand("assistantCandidates()");
		t.expect(sent[0] === title, `the menu's task is sent first: ${JSON.stringify(sent)}`);
		const renamed = "Позвонить в банк → знаю срок";
		await t.stand(`answerRephrase(${JSON.stringify({ [title]: renamed })})`);
		await t.sleep(900);
		const popup = await t.cdp.eval(`(() => { const p = document.querySelector(".tc-panel.is-answer"); return p ? { title: p.querySelector(".tc-answer-title")?.textContent, note: p.querySelector(".tc-answer-note")?.textContent ?? "" } : null; })()`);
		t.expect(popup?.title === "Rephrase" && popup.note.includes(renamed) && popup.note.includes(title), `the popup names the new title and the old: ${JSON.stringify(popup)}`);
		await t.shot("answer");
		t.expect((await t.file()).includes(renamed), "the task is renamed in the file");
	},
};
