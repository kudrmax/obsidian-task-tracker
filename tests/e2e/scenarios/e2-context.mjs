import { blocksInView, openColumns } from "../lib/columns.mjs";

/**
 * E2, a change of context drawn in place (F23; spec, principle 3; docs/plugin/screen.md, «Режимы вида»): another project
 * chosen, or none, redraws the screen where it stands: no card flies in, slides apart or fades; only the chosen project's
 * tasks show in every list and on the calendar, and every task again once none is chosen. The tasks file says which tasks
 * are the project's.
 */
const projectTasks = (file, project) =>
	file
		.split("\n")
		.filter((line) => /^- \[ \] /.test(line) && line.includes(`🗂️ [[${project}]]`))
		.map((line) => line.replace(/^- \[ \] /, "").split(/ (?:📅|📌|🗂️)/u)[0]);

/**
 * The cards that moved where nothing may move: drawn in place, a card stands in the new context's place from the frame it
 * is drawn, so it changes its place at most once and is never seen between the two, nor part-faded.
 */
function moved(frames) {
	const faults = [];
	const changes = new Map();
	for (let i = 1; i < frames.length; i++) {
		const before = new Map(frames[i - 1].items.map((item) => [item.id, item]));
		for (const item of frames[i].items) {
			const was = before.get(item.id);
			if (was && (Math.abs(was.x - item.x) > 0.5 || Math.abs(was.y - item.y) > 0.5)) changes.set(item.id, [...(changes.get(item.id) ?? []), { t: frames[i].t, dx: +(item.x - was.x).toFixed(1), dy: +(item.y - was.y).toFixed(1) }]);
			if (item.o > 0.05 && item.o < 0.95) faults.push({ t: frames[i].t, id: item.id, o: item.o });
		}
	}
	for (const [id, steps] of changes) if (steps.length > 1) faults.push({ id, steps });
	return faults;
}

export default {
	name: "e2-context",
	features: ["E2: a change of context drawn in place (F23)"],
	cases: ["inbox", "soon", "calendar"],
	async run(t, stop) {
		await openColumns(t);
		await t.setStop(stop);
		const lists = stop === "inbox" ? ["inbox", "backlog", "soon"] : stop === "soon" ? ["soon", "day"] : ["day"];
		const file = await t.file();
		const home = projectTasks(file, "Дом");

		const chosen = await t.record(() => t.stand(`setProject("Дом")`), { cast: "choose", settleMs: 700 });
		const chosenMoves = moved(chosen);
		t.expect(chosenMoves.length === 0, `choosing a project moves no card: ${JSON.stringify(chosenMoves.slice(0, 4))}`);
		for (const list of lists) {
			const cards = await t.oracle.cards(list);
			t.expect(cards.length > 0 && cards.every((title) => home.includes(title) || !title.includes(":")), `${list} shows only «Дом»'s tasks: ${JSON.stringify(cards)}`);
		}
		if (stop === "calendar") t.expect(JSON.stringify(await blocksInView(t)) === JSON.stringify(["Сегодня: уборка"]), `the calendar too: ${JSON.stringify(await blocksInView(t))}`);
		await t.shot(`${stop}-home`);

		const none = await t.record(() => t.stand(`setProject(null)`), { cast: "none", settleMs: 700 });
		const noneMoves = moved(none);
		t.expect(noneMoves.length === 0, `choosing none moves no card: ${JSON.stringify(noneMoves.slice(0, 4))}`);
		const all = await t.oracle.cards(lists[0]);
		t.expect(all.some((title) => !home.includes(title)), `every task again: ${JSON.stringify(all)}`);
	},
};
