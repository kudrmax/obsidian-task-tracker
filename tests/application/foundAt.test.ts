import { describe, expect, it } from "vitest";
import { memoryProjectsScreen, type Clock } from "../../core/application/ports";
import { projectNodeOf } from "../../core/application/contracts";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

const clock: Clock = { now: () => new Date(2026, 10, 12, 12, 0) };
const FILE = ["## Inbox", "", "- [ ] Купить краску 🗂️ Ремонт", "- [ ] Позвонить маме", "", "## Now", "", "## Soon", "", "## Backlog", "", "## Done", "", "- [x] Покрасить стены 🗂️ Ремонт", "", "## Projects", "", "- Ремонт", ""].join("\n");

async function setup() {
	const svc = new TaskServiceImpl(new InMemoryTaskFileStore(FILE), new FakeSettingsStore(), clock, null, undefined, memoryProjectsScreen(), undefined, false);
	const screen = await svc.screen("2026-11-12");
	return { svc, find: (title: string) => [...screen.inbox, ...screen.done].find((item) => item.title === title)! };
}

describe("where a found task is shown (F258, Decisions 162, 177)", () => {
	it("a task of Done in Two columns is shown in Done; outside the ribbon it opens on the full screen, the filter kept", async () => {
		const { svc, find } = await setup();
		const at = { node: projectNodeOf("Ремонт"), wide: true, note: false };
		expect(await svc.foundAt(find("Покрасить стены"), at)).toEqual({ kind: "screen", screen: { kind: "list", list: "done" }, clearsFilter: false });
		await svc.setViewMode("byProject");
		expect(await svc.foundAt(find("Покрасить стены"), at)).toEqual({ kind: "full" });
		expect(await svc.foundAt(find("Покрасить стены"), { ...at, note: true })).toEqual({ kind: "full" });
	});

	it("a task the filter hides is shown with the filter taken off", async () => {
		const { svc, find } = await setup();
		expect(await svc.foundAt(find("Позвонить маме"), { node: projectNodeOf("Ремонт"), wide: true, note: false })).toEqual({ kind: "screen", screen: { kind: "list", list: "inbox" }, clearsFilter: true });
		expect(await svc.foundAt(find("Позвонить маме"), { node: null, wide: true, note: false })).toMatchObject({ clearsFilter: false });
	});
});
