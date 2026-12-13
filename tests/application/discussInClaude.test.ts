import { describe, expect, it } from "vitest";
import type { TaskItem } from "../../core/application/contracts";
import type { Clock } from "../../core/application/ports";
import type { DiscussHost } from "../../core/application/discussInClaude";
import { claudeLink, discussPrompt, menuHandoffs } from "../../core/application/discussInClaude";
import { TaskServiceImpl } from "../../core/application/TaskServiceImpl";
import { DEFAULT_SETTINGS } from "../../core/settings";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";
import { InMemoryTaskFileStore } from "../fakes/InMemoryTaskFileStore";

const T = "2026-10-30";
const clock: Clock = { now: () => new Date(2026, 9, 30, 14, 20) };
const MAC: DiscussHost = { folder: "/Users/max/My Vault" };

const FILE = [
	"## Inbox",
	"",
	"- [ ] Call the bank 🗂️ Money #label/Важное",
	"\tWhich card was blocked",
	"\tAsk about the fee",
	"",
	"## Projects",
	"",
	"- Money",
	"",
	"## Now",
	"",
	"- [ ] Water the plants",
	"",
	"## Later",
	"",
	"- [ ] Trip 📁",
	"\t- [x] Book",
	"\t- [ ] Pick a date",
	"\t\t- [ ] Ask Ann",
	"\t- [ ] Pack",
	"- [ ] Dentist 📅 2026-11-03",
	"",
	"## Done",
	"",
	"- [x] Old one",
	"",
].join("\n");

function setup(host: DiscussHost | null = MAC, assistant = false) {
	const settings = new FakeSettingsStore({ ...DEFAULT_SETTINGS, sections: { ...DEFAULT_SETTINGS.sections, soon: "Later" }, labels: [{ name: "Важное", color: "red", titlePrefix: "" }] });
	const svc = new TaskServiceImpl(new InMemoryTaskFileStore(FILE), settings, clock, undefined, undefined, undefined, undefined, true, () => assistant, () => host);
	const screen = async () => ({ today: T, day: T, offer: await svc.sectionOffer(T) });
	const items = async () => {
		const call = (await svc.inboxView())[0];
		const water = (await svc.dayView(T)).list[0];
		const soon = await svc.soonWithoutDateView();
		const trip = soon.find((item) => item.title === "Trip")!;
		const dentist = (await svc.dayView("2026-11-03")).list[0];
		const old = (await svc.doneView())[0];
		return { call, water, trip, dentist, old, pack: trip.subtasks[1], ann: trip.subtasks[0].subtasks[0] };
	};
	return { svc, screen, items };
}

describe("Discuss in Claude's prompt", () => {
	it("lists the picked tasks in the screen's order, each where Max sees it, with its marks, notes and open subtasks", async () => {
		const { svc, screen, items } = setup();
		const { call, water, trip, dentist, pack } = await items();
		const picked = [dentist, pack, trip, water, call].map((item) => ({ item, from: "day" as const }));
		expect(svc.bulkMenu(picked, await screen()).handoffs[0]?.prompt).toBe(
			[
				"/unstick-tasks",
				"",
				"1. Call the bank",
				"   Where: Inbox, project Money, label Важное",
				"   Description:",
				"      Which card was blocked",
				"      Ask about the fee",
				"2. Trip",
				"   Where: Later",
				"   Subtasks:",
				"      - Pick a date",
				"         - Ask Ann (next)",
				"      - Pack",
				"3. Water the plants",
				"   Where: Today",
				"4. Dentist",
				"   Where: Tue, 3 Nov",
			].join("\n"),
		);
	});

	it("says which task a subtask picked without its task belongs to", async () => {
		const { svc, screen, items } = setup();
		const { ann } = await items();
		expect(svc.menu(ann, "soon", await screen()).handoffs[0]?.prompt).toBe(["/unstick-tasks", "", "1. Ask Ann", "   Where: Later", "   Part of: Pick a date"].join("\n"));
	});
});

describe("Discuss in Claude's limit", () => {
	const at = (item: TaskItem) => ({ item, where: "Inbox" });
	const NOTE = "      Which card was blocked\n      Ask about the fee";
	const CUT = "      Which card was blocked…";

	it("cuts the descriptions to their first line, the last task's first, before it leaves out a task", async () => {
		const { call } = await setup().items();
		const whole = discussPrompt([at(call), at(call)]);
		const lastCut = `${whole.slice(0, whole.lastIndexOf(NOTE))}${CUT}`;
		expect(discussPrompt([at(call), at(call)], whole.length - 1)).toBe(lastCut);
		expect(discussPrompt([at(call), at(call)], lastCut.length - 1)).toBe(lastCut.replace(NOTE, CUT));
	});

	it("leaves out the last tasks with «…and N more tasks» when cut descriptions are not enough", async () => {
		const { water, dentist, trip } = await setup().items();
		const one = discussPrompt([at(water)]);
		expect(discussPrompt([at(water), at(trip), at(dentist)], one.length + 20)).toBe(`${one}\n…and 2 more tasks`);
		expect(discussPrompt([at(water), at(dentist)], one.length + 20)).toBe(`${one}\n…and 1 more task`);
	});

	it("is at most 14 000 characters by default, what Claude Desktop keeps of a link's prompt", async () => {
		const { call } = await setup().items();
		const long = at({ ...call, title: "x".repeat(400) });
		const prompt = discussPrompt(Array.from({ length: 100 }, () => long));
		expect(prompt.length).toBeLessThanOrEqual(14_000);
		expect(prompt).toMatch(/\n…and \d+ more tasks$/);
	});
});

describe("Discuss in Claude's link", () => {
	it("opens a new Claude Code session in the vault with the prompt, both encoded", () => {
		expect(claudeLink("/Users/max/My Vault", "/unstick-tasks\n\n1. Купить & продать?")).toBe(
			"claude://code/new?folder=%2FUsers%2Fmax%2FMy%20Vault&q=%2Funstick-tasks%0A%0A1.%20%D0%9A%D1%83%D0%BF%D0%B8%D1%82%D1%8C%20%26%20%D0%BF%D1%80%D0%BE%D0%B4%D0%B0%D1%82%D1%8C%3F",
		);
	});
});

describe("Discuss in Claude's row", () => {
	it("is offered on a Mac while one of the menu's tasks is open, a model chosen or not, with the link and the prompt", async () => {
		const { svc, screen, items } = setup(MAC, false);
		const { call, old } = await items();
		const discuss = svc.bulkMenu([{ item: old, from: "day" }, { item: call, from: "inbox" }], await screen()).handoffs[0];
		expect(discuss?.id).toBe("unstick");
		expect(discuss?.label).toBe("Improve tasks with Claude");
		expect(discuss?.icon).toBe("sparkles");
		expect(discuss?.link).toBe(claudeLink(MAC.folder!, discuss!.prompt));
		expect(discuss?.rows.map((row) => [row.id, row.label, row.icon])).toEqual([
			["open", "Open in Claude", "openFile"],
			["copy", "Copy prompt", "description"],
		]);
		expect(discuss?.copied).toBe("Prompt copied");
		const doIt = svc.bulkMenu([{ item: call, from: "inbox" }], await screen()).handoffs[1];
		expect([doIt?.id, doIt?.label, doIt?.prompt.split("\n")[0]]).toEqual(["do", "Do it in Claude", "/do-tasks"]);
		expect(setup(MAC, true).svc.menu(call, "inbox", await screen()).handoffs).toHaveLength(2);
	});

	it("is not offered when every task is done, nor without a host (the phone's door)", async () => {
		const { svc, screen, items } = setup();
		const { old, call } = await items();
		expect(svc.menu(old, "done", await screen()).handoffs).toEqual([]);
		const phone = setup(null);
		expect(phone.svc.menu((await phone.items()).call, "inbox", await screen())).toHaveProperty("handoffs", []);
		expect(call.open).toBe(true);
	});

	it("offers only Copy prompt where the vault has no folder", async () => {
		const noFolder = setup({ folder: null });
		const { call } = await noFolder.items();
		const discuss = noFolder.svc.menu(call, "inbox", await noFolder.screen()).handoffs[0];
		expect(discuss?.link).toBeNull();
		expect(discuss?.rows.map((row) => row.id)).toEqual(["copy"]);
	});
});

describe("Hand-offs to Claude", () => {
	it("an added hand-off is one more row with its own command over the same tasks", () => {
		const item = { id: "a", open: true, title: "Call", key: { section: "inbox", index: 0, path: [] }, projects: [], labels: [], isSubtask: false, parentText: null, subtasks: [], collapsed: false, description: "" } as unknown as TaskItem;
		const places = { placement: () => ({ kind: "inbox" }) as never, listName: () => "Inbox", today: T };
		const extra = { id: "plan", label: "Plan in Claude", icon: "sparkles", command: "/plan-tasks" };
		const handoffs = menuHandoffs([item], places, MAC, [{ id: "unstick", label: "Discuss in Claude", icon: "sparkles", command: "/unstick-tasks" }, extra]);
		expect(handoffs.map((h) => [h.id, h.label, h.prompt.split("\n")[0]])).toEqual([
			["unstick", "Discuss in Claude", "/unstick-tasks"],
			["plan", "Plan in Claude", "/plan-tasks"],
		]);
		expect(handoffs[1].link).toBe(claudeLink(MAC.folder!, handoffs[1].prompt));
	});
});
