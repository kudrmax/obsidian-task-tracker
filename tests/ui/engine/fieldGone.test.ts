// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createScreenStore } from "../../../obsidian/ui/engine/store";
import { corePortOver } from "../../adapters/standCore";
import { settled } from "./standPort";

const NOW = new Date(2026, 9, 30, 14, 20);
const LINE = "- [ ] Task ⏰ 2026-10-30 15:00-16:00\n";
const FILE = `## Inbox\n\n- [ ] Other\n\n## Now\n\n${LINE}\n## Soon\n\n## Backlog\n\n## Done\n`;

/** A field opened on the task by `open`, `Typed` in it, the task then deleted on another device, the field never left by hand: the file after. */
async function deletedUnder(open: (store: ReturnType<typeof createScreenStore>, id: string) => void): Promise<string> {
	const { port, file } = await corePortOver(FILE, NOW);
	const store = createScreenStore(port);
	const stop = store.getState().start();
	open(store, Object.values(store.getState().shown.cards).find((card) => card.title === "Task")!.id);
	expect(store.getState().entry).not.toBeNull();
	store.getState().typeEntry("Typed");
	file.replace(FILE.replace(LINE, ""));
	await settled();
	expect(store.getState().entry).toBeNull();
	stop();
	return file.text!;
}

describe("what is typed in a field whose task another device deletes is written, not dropped with the field", () => {
	it("a calendar's block renamed", async () => {
		expect(await deletedUnder((store, id) => (store.getState().openMenu(id, "calendar"), store.getState().startRename()))).toContain("] Typed");
	});

	it("a subtask typed in the calendar menu's stack", async () => {
		expect(await deletedUnder((store, id) => (store.getState().openMenu(id, "calendar"), store.getState().startSubtask()))).toContain("## Inbox\n\n- [ ] Other\n- [ ] Typed\n");
	});

	it("a subtask typed on the full screen", async () => {
		expect(await deletedUnder((store, id) => (store.getState().openFull(id), store.getState().fullPlus()))).toContain("## Inbox\n\n- [ ] Other\n- [ ] Typed\n");
	});
});
