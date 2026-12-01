import { cardBy } from "../lib/carry.mjs";
import { menuButton, menuNow } from "../lib/menu.mjs";

/**
 * Rephrase (issue #84; docs/plugin/assistant.md «Переформулировать»): a task's menu offers Rephrase last before Delete; a
 * tap closes the menu and the question waits for the model, the menu's task alone sent with its subtasks. The answer renames
 * the task and opens the popup «Rephrase» with the new title and the old one; one Undo takes it back. The model is the
 * page's own in memory, answered by the check.
 */
export default {
	name: "e43-ai-task-actions",
	features: ["Rephrase (issue #84)", "Split into subtasks (issue #83)"],
	platforms: ["desktop"],
	cases: ["rephrase", "split", "folded"],
	async run(t, item) {
		const click = async (p) => {
			await t.input.click(p.x, p.y);
			await t.sleep(400);
		};
		if (item === "folded") return foldedCard(t, click);
		await t.setStop("soon");
		const title = (await t.oracle.cards("day"))[3];
		await click(await cardBy(t, title, "day"));
		const words = (await menuNow(t))?.words ?? [];
		t.expect(words.includes("Rephrase") && words.includes("Split into subtasks") && words.indexOf("Split into subtasks") < words.lastIndexOf("Delete"), `the menu offers Rephrase and Split into subtasks before Delete: ${JSON.stringify(words)}`);
		await t.shot("menu");
		const row = await menuButton(t, item === "split" ? "Split into subtasks" : "Rephrase");
		if (!t.expect(row !== null, "Rephrase can be pressed")) return;
		await click(row);
		t.expect((await menuNow(t)) === null || !(await menuNow(t)).words.includes("Rephrase"), "the menu closes");
		t.expect(await t.stand("assistantAsked()"), "the question waits for the model");
		const sent = await t.stand("assistantCandidates()");
		t.expect(sent[0] === title, `the menu's task is sent first: ${JSON.stringify(sent)}`);
		if (item === "split") {
			const steps = ["Найти квитанцию", "Оплатить в приложении банка"];
			await t.stand(`answerSplit(${JSON.stringify({ [title]: steps })})`);
			await t.sleep(900);
			const note = await t.cdp.eval(`document.querySelector(".tc-panel.is-answer .tc-answer-note")?.textContent ?? ""`);
			t.expect(steps.every((step) => note.includes(step)), `the popup lists the new subtasks: ${note}`);
			await t.shot("split-answer");
			const file = await t.file();
			const at = file.split("\n").findIndex((line) => line.includes(title));
			t.expect(file.split("\n").slice(at + 1).some((line) => line.trim() === "- [ ] Найти квитанцию"), "the subtasks are added under the task");
			return;
		}
		const renamed = "Позвонить в банк → знаю срок";
		await t.stand(`answerRephrase(${JSON.stringify({ [title]: renamed })})`);
		await t.sleep(900);
		const popup = await t.cdp.eval(`(() => { const p = document.querySelector(".tc-panel.is-answer"); return p ? { title: p.querySelector(".tc-answer-title")?.textContent, note: p.querySelector(".tc-answer-note")?.textContent ?? "" } : null; })()`);
		t.expect(popup?.title === "Rephrase" && popup.note.includes(renamed) && popup.note.includes(title), `the popup names the new title and the old: ${JSON.stringify(popup)}`);
		await t.shot("answer");
		t.expect((await t.file()).includes(renamed), "the task is renamed in the file");
	},
};

/** Max, issue #71 and 12-01: a folded card's Rephrase works on the step it shows, as Rename does, never on the task over it. */
async function foldedCard(t, click) {
	await t.cdp.eval(`(async () => { window.__tcStand.step("step-subtasks"); await new Promise((r) => setTimeout(r, 600)); return 1; })()`);
	const cardOf = () =>
		t.cdp.eval(`(() => {
			const card = [...document.querySelectorAll(".tc-card[data-id]")].find((c) => (c.querySelector(".tc-card-over-text") ?? c.querySelector(".tc-card-title"))?.textContent === "Спланировать отпуск");
			if (!card) return null;
			const r = card.getBoundingClientRect();
			const count = card.querySelector(".tc-count")?.getBoundingClientRect();
			return { x: r.left + 24, y: r.top + r.height / 2, count: count ? { x: count.left + count.width / 2, y: count.top + count.height / 2 } : null };
		})()`);
	await click((await cardOf()).count);
	await t.sleep(400);
	await click(await cardOf());
	const row = await menuButton(t, "Rephrase");
	if (!t.expect(row !== null, "a folded card's menu offers Rephrase")) return;
	await click(row);
	const sent = await t.stand("assistantCandidates()");
	t.expect(sent[0] === "Выбрать даты", `the shown step is sent, not the task over it: ${JSON.stringify(sent)}`);
	await t.stand(`answerRephrase(${JSON.stringify({ "Выбрать даты": "Выбрать даты отпуска → даты в календаре" })})`);
	await t.sleep(900);
	const file = await t.file();
	t.expect(file.includes("Выбрать даты отпуска → даты в календаре") && file.includes("Спланировать отпуск"), "the step is renamed, the task keeps its title");
}
