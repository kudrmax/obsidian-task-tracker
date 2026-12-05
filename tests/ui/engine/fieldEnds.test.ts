// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createScreenStore, type ScreenStore } from "../../../obsidian/ui/engine/store";
import { settled, standPort } from "./standPort";

/**
 * The acceptance pass (step 9), on Max's file: notes typed under a task's title and let go wrote nothing, but
 * the task's next Rename wrote them. The field's end never reached the port: the store let the field go, the core's quick
 * entry session behind it stayed live, and the next field at the same place took it over with its notes. Every way a field
 * leaves the screen ends it in the port as it goes, so the next one starts from the file.
 */
const NOW = new Date(2026, 10, 18, 14, 20);
const THROWN = "заметка, которую выбросили";

async function screen() {
	const source = await standPort(NOW);
	const store = createScreenStore(source.port);
	const stop = store.getState().start();
	return { source, store, stop };
}

function firstInbox(store: ScreenStore): string {
	const row = store.getState().shown.lists.inbox.rows.find((r) => r.kind === "task");
	if (!row) throw new Error("no task in Inbox");
	return row.id;
}

/** The task's menu, Rename, and notes typed under its title, nothing committed. */
function renameWithNotes(store: ScreenStore, id: string): void {
	store.getState().openMenu(id);
	store.getState().startRename();
	store.getState().openDescription();
	store.getState().typeDescription(THROWN);
	expect(store.getState().entry).not.toBeNull();
}

/** The same task renamed again and left as it was by Enter's neighbour, a tap away: what the file then holds. */
async function renameUnchanged(store: ScreenStore, id: string): Promise<void> {
	store.getState().openMenu(id);
	store.getState().startRename();
	store.getState().commitEntry(store.getState().entryText, false);
	await settled();
}

const count = (text: string): number => text.split(THROWN).length - 1;

describe("a field that leaves the screen ends in the port, whatever takes it away", () => {
	const ways: readonly (readonly [string, (store: ScreenStore, stop: () => void) => void])[] = [
		["another field opened", (store) => store.getState().plusTap(["inbox"])],
		["a menu opened over it", (store) => store.getState().openMenu(firstInbox(store))],
		[
			"the project switched and back",
			(store) => {
				const rows = store.getState().projects!.panel.rows;
				store.getState().pickNode(rows.find((row) => row.kind === "project")!.node);
				store.getState().pickNode(rows.find((row) => row.kind === "all")!.node);
			},
		],
	];
	for (const [way, end] of ways) {
		it(`${way}: the next rename of the task writes none of the notes thrown away`, async () => {
			const { source, store, stop } = await screen();
			const id = firstInbox(store);
			renameWithNotes(store, id);
			end(store, stop);
			if (store.getState().entry) store.getState().openEntry(null);
			await settled();
			await renameUnchanged(store, id);
			expect(count(source.fileText())).toBe(0);
			stop();
		});
	}

	it("Escape writes what was typed, as a tap away does, and the next rename writes it no second time (#90)", async () => {
		const { source, store, stop } = await screen();
		const id = firstInbox(store);
		renameWithNotes(store, id);
		store.getState().escapeEntry();
		await settled();
		expect(store.getState().entry).toBeNull();
		expect(count(source.fileText())).toBe(1);
		await renameUnchanged(store, id);
		expect(count(source.fileText())).toBe(1);
		stop();
	});

	it("Escape on a new task's field writes the task typed (#90)", async () => {
		const { source, store, stop } = await screen();
		store.getState().plusTap(["inbox"]);
		store.getState().typeEntry("набранная задача");
		store.getState().escapeEntry();
		await settled();
		expect(store.getState().entry).toBeNull();
		expect(source.fileText()).toContain("набранная задача");
		stop();
	});

	it("the screen stopping (the tab closed) writes what was typed, once (#90)", async () => {
		const { source, store, stop } = await screen();
		const id = firstInbox(store);
		renameWithNotes(store, id);
		stop();
		await settled();
		expect(count(source.fileText())).toBe(1);
		const next = createScreenStore(source.port);
		const stopNext = next.getState().start();
		await renameUnchanged(next, id);
		expect(count(source.fileText())).toBe(1);
		stopNext();
	});

	it("a tap away writes the notes once, and the next rename writes them no second time", async () => {
		const { source, store, stop } = await screen();
		const id = firstInbox(store);
		renameWithNotes(store, id);
		store.getState().commitEntry(store.getState().entryText, false);
		await settled();
		expect(count(source.fileText())).toBe(1);
		await renameUnchanged(store, id);
		expect(count(source.fileText())).toBe(1);
		stop();
	});
});
