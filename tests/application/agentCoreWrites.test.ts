import { describe, expect, it } from "vitest";
import type { TaskItem } from "../../core/application/contracts";
import type { Clock } from "../../core/application/ports";
import { titleKey } from "../../core/application/taskKeys";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { UndoHistory } from "../../core/application/UndoHistory";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

/** The core's writes the agents' program asks for (Jarvis spec, «Core changes»): one copy for every frontend. */

const T = "2026-10-30";
const clock: Clock = { now: () => new Date(2026, 9, 30, 14, 20) };
const file = (now: string) => `## Inbox\n\n## Now\n\n${now}\n## Soon\n\n## Backlog\n\n## Done\n`;

function setup(text: string) {
	const store = new InMemoryTaskFileStore(text);
	const history = new UndoHistory(store);
	return { store, history, svc: new TaskServiceImpl(store, new FakeSettingsStore(), clock, history, undefined, undefined, undefined, true) };
}

async function named(svc: TaskServiceImpl, text: string): Promise<TaskItem> {
	const find = (items: readonly TaskItem[]): TaskItem | null => {
		for (const item of items) {
			if (item.text === text) return item;
			const inner = find(item.allSubtasks);
			if (inner) return inner;
		}
		return null;
	};
	return find((await svc.dayView(T)).list)!;
}

describe("addSubtasks", () => {
	it("writes the texts as last subtasks in order, one write, one undo step; blank ones left out", async () => {
		const { store, svc, history } = setup(file("- [ ] Taxes\n\t- [ ] Old\n"));
		const task = await svc.addSubtasks((await named(svc, "Taxes")).key, ["One", "  ", "Two"]);
		expect(store.text).toBe(file("- [ ] Taxes\n\t- [ ] Old\n\t- [ ] One\n\t- [ ] Two\n"));
		expect(task?.title).toBe("Taxes");
		await history.undo();
		expect(store.text).toBe(file("- [ ] Taxes\n\t- [ ] Old\n"));
		expect(await svc.addSubtasks((await named(svc, "Taxes")).key, [" "])).toBeNull();
	});

	it("a folded task stays folded: its card still shows its next step", async () => {
		const { store, svc } = setup(file("- [ ] Taxes 📁\n\t- [ ] First\n"));
		await svc.addSubtasks((await named(svc, "Taxes")).key, ["Later"]);
		expect(store.text).toBe(file("- [ ] Taxes 📁\n\t- [ ] First\n\t- [ ] Later\n"));
		expect((await named(svc, "Taxes")).card).toMatchObject({ text: "First" });
	});
});

describe("editDescription", () => {
	it("adds a point after Max's own lines and before the trace, as the screen writes a description", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n\t- mine\n\t- Остановился: forms\n\t- [ ] Step\n"));
		await svc.editDescription((await named(svc, "Taxes")).key, { kind: "point", text: "more" });
		expect(store.text).toBe(file("- [ ] Taxes\n\t- mine\n\t- more\n\t- Остановился: forms\n\t- [ ] Step\n"));
	});

	it("a closed task refuses a point, a context line and the trace; its own lines may be replaced", async () => {
		const { store, svc } = setup(file("- [x] Taxes\n\t- mine\n"));
		const key = (await svc.doneView()).find((i) => i.text === "Taxes")?.key ?? (await named(svc, "Taxes")).key;
		for (const edit of [{ kind: "point", text: "p" }, { kind: "context", text: "c" }, { kind: "trace", stopped: "s" }] as const) await expect(svc.editDescription(key, edit)).rejects.toThrow();
		await svc.editDescription(key, { kind: "own", markdown: "- new" });
		expect(store.text).toContain("- [x] Taxes\n\t- new\n");
	});

	it("addContext is its context case", async () => {
		const { store, svc } = setup(file("- [ ] Taxes\n"));
		await svc.addContext((await named(svc, "Taxes")).key, "from Max");
		expect(store.text).toBe(file("- [ ] Taxes\n\t- Контекст: from Max\n"));
	});
});

describe("UndoHistory", () => {
	it("starts from the steps a host kept, and gives them back as plain data", async () => {
		const { store, svc, history } = setup(file("- [ ] Taxes\n"));
		await svc.rename((await named(svc, "Taxes")).key, "Taxes 2026");
		const kept = history.state;
		store.text = file("- [ ] Taxes 2026\n").replace("## Backlog\n", "## Backlog\n- [ ] Added by hand\n");
		const again = new UndoHistory(store, null, kept);
		expect(await again.undo()).toBe("done");
		expect(store.text).toBe(file("- [ ] Taxes\n").replace("## Backlog\n", "## Backlog\n- [ ] Added by hand\n"));
	});
});

describe("titleKey", () => {
	it("one key for titles that differ by case, accents, ё and spaces", () => {
		expect(titleKey("  Купить   ёлку ")).toBe(titleKey("купить елку"));
		expect(titleKey("Café")).toBe(titleKey("cafe"));
		expect(titleKey("A")).not.toBe(titleKey("B"));
	});
});
