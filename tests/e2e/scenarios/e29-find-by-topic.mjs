/**
 * Find by topic (issue #68; docs/plugin/assistant.md «Задачи по теме»; spec 2026-11-30-topic-filter): «⋯» offers Find by
 * topic beside Best task; a tap opens the search's field, empty, nothing searched (its placeholder «Topic» is the editor's,
 * which the page's stand-in doesn't draw); Enter on a
 * blank field asks nothing, Escape closes it asking nothing; a topic typed and Enter closes it and «⋯» spins while the
 * question waits. The answer turns the filter on: the topic big over the tasks with its cross, only the found tasks' trees
 * on the screen (a found subtask brings its task along); the cross takes it off and every task shows again. An answer
 * naming nothing shows the popup and no filter. The model is the page's own in memory, answered by the check.
 */
export default {
	name: "e29-find-by-topic",
	features: ["Find by topic (issue #68)"],
	platforms: ["desktop"],
	cases: ["found", "nothing"],
	async run(t, item) {
		const click = async (p) => {
			await t.input.click(p.x, p.y);
			await t.sleep(400);
		};
		const more = ".task-calendar > .tc-capsule:not(.tc-select-capsule) .tc-more-open";
		const row = (words) => t.cdp.eval(`(() => { const b = [...document.querySelectorAll(".tc-panel.is-more button")].find((e) => e.textContent.trim() === ${JSON.stringify(words)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
		const field = () => t.cdp.eval(`(() => { const f = document.querySelector(".tc-search-input"); return f ? { results: !!document.querySelector(".tc-search-results") } : null; })()`);
		const key = async (name, code, vk) => {
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk });
			await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
			await t.sleep(400);
		};
		const filter = () => t.cdp.eval(`document.querySelector(".tc-filter-title")?.textContent ?? null`);
		const titles = () => t.cdp.eval(`[...document.querySelectorAll(".task-calendar .tc-card .tc-card-title")].map((e) => e.textContent)`);
		const openTopic = async () => {
			await click(await t.oracle.rect(more));
			const topic = await row("Find by topic");
			if (!t.expect(topic !== null && (await row("Best task")) !== null, "«⋯» offers Find by topic beside Best task")) return false;
			await click(topic);
			return true;
		};

		if (!(await openTopic())) return;
		const opened = await field();
		t.expect(opened !== null && !opened.results, `the search's field opens, nothing searched: ${JSON.stringify(opened)}`);
		await t.cdp.send("Input.insertText", { text: "   " });
		await key("Enter", "Enter", 13);
		t.expect((await field()) !== null && !(await t.stand("assistantAsked()")), "Enter on a blank field asks nothing and keeps it open");
		await key("Escape", "Escape", 27);
		t.expect((await field()) === null && !(await t.stand("assistantAsked()")), "Escape closes it asking nothing");

		if (!(await openTopic())) return;
		await t.cdp.send("Input.insertText", { text: "дружба" });
		await key("Enter", "Enter", 13);
		t.expect((await field()) === null && (await t.stand("assistantAsked()")), "a topic and Enter: the field closes, the question waits");

		if (item === "nothing") {
			await t.stand("answerTopic([])");
			await t.sleep(700);
			const title = await t.cdp.eval(`document.querySelector(".tc-panel.is-answer .tc-answer-title")?.textContent ?? null`);
			t.expect(title === "Find by topic" && (await filter()) === null, `nothing found: the popup, no filter: ${title}`);
			return;
		}

		const before = await titles();
		const candidates = await t.stand("assistantCandidates()");
		const sub = candidates.find((title) => title.startsWith("подшаг"));
		const plain = candidates.find((title) => !title.includes("шаг"));
		if (!t.expect(sub && plain, `the question offers a subtask and a task: ${JSON.stringify(candidates.slice(0, 8))}`)) return;
		await t.stand(`answerTopic(${JSON.stringify([sub, plain])})`);
		await t.sleep(900);
		t.expect((await filter()) === "дружба", `the topic over the tasks: ${await filter()}`);
		const shown = await titles();
		t.expect(shown.includes(plain) && shown.includes(sub) && shown.some((title) => title.startsWith("шаг")) && shown.length < before.length, `only the found trees show, the subtask's task with it: ${JSON.stringify(shown)}`);
		await click(await t.oracle.rect(".tc-filter-clear"));
		await t.sleep(500);
		t.expect((await filter()) === null && (await titles()).length === before.length, "the cross takes the topic off: every task again");
	},
};
