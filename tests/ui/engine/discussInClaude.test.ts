// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { twoColumnsFile } from "../../../obsidian/stand/mockData";
import type { ScreenPort, TaskMenuModel } from "../../../obsidian/ui/engine/port";
import { createScreenStore, layerOf } from "../../../obsidian/ui/engine/store";
import { standPort } from "./standPort";

const NOW = new Date(2026, 10, 21, 14, 20);

async function screen() {
	const source = await standPort(NOW, twoColumnsFile());
	const store = createScreenStore(source.port);
	const stop = store.getState().start();
	return { source, store, stop };
}

const inbox = (port: ScreenPort) => port.read(0).lists.inbox.rows.flatMap((row) => (row.kind === "task" ? [row.id] : []));
const menuModel = (store: Awaited<ReturnType<typeof screen>>["store"]) => layerOf(store.getState().layers, "menu")?.model as TaskMenuModel | undefined;

describe("Discuss in Claude (issue #86)", () => {
	it("a task's menu carries the core's row and page; Copy prompt closes the menu and the host copies the prompt", async () => {
		const { source, store, stop } = await screen();
		const [a] = inbox(source.port);
		store.getState().openMenu(a);
		const discuss = menuModel(store)!.handoffs![0];
		expect(discuss.label).toBe("Improve tasks with Claude");
		expect(discuss.rows.map((row) => row.id)).toEqual(["copy"]);
		store.getState().menuPage(`handoff:${discuss.id}`);
		store.getState().pressHandoff(discuss.id, "copy");
		expect(layerOf(store.getState().layers, "menu")).toBeNull();
		expect(source.opened()).toEqual([`copy ${discuss.prompt}`]);
		expect(discuss.prompt.startsWith("/unstick-tasks")).toBe(true);
		stop();
	});

	it("the picked tasks' menu: Copy prompt ends Select tasks", async () => {
		const { source, store, stop } = await screen();
		const [a, b] = inbox(source.port);
		store.getState().tapPick(a, "inbox", { mod: true, shift: false });
		store.getState().tapPick(b, "inbox", { mod: true, shift: false });
		store.getState().openBulk();
		const discuss = menuModel(store)!.handoffs![0];
		store.getState().pressHandoff(discuss.id, "copy");
		expect(store.getState().picked).toEqual([]);
		expect(source.opened()).toEqual([`copy ${discuss.prompt}`]);
		stop();
	});
});
