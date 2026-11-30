import { describe, expect, it } from "vitest";
import { callDoor, type DoorAnswer, type DoorContext } from "../../core/application/PhoneCalls";

/** What the iPhone app asks the door with Soon split (spec 2026-11-30), and that Soon whole answers as before. */

const NOW = new Date(2026, 10, 30, 13, 0);
const T = "2026-11-30";
const FILE = ["## Inbox", "", "## Now", "", "## Soon", "", "### This week", "- [ ] Reply", "### This month", "- [ ] Blog", "", "## Backlog", "", "## Done", ""].join("\n");
const SPLIT = JSON.stringify({ soonSplit: true });
const WHOLE = JSON.stringify({});

const context = (settings: string, tasks = FILE): DoorContext => ({ tasks, settings, nowMs: NOW.getTime() });
const result = (answer: DoorAnswer) => {
	if (!answer.ok) throw new Error(answer.error.message);
	return answer.result;
};

describe("the door with Soon split", () => {
	it("tasks.funnel gives the ribbon's stops and the wheel's names", () => {
		const funnel = result(callDoor("tasks.funnel", [], context(SPLIT))) as { strip: string[]; wheel: { name: string }[] };
		expect(funnel.strip).toEqual(["inbox", "soonFar", "soonNear", "day", "timeline"]);
		expect(funnel.wheel.map((w) => w.name)).toEqual(["Inbox", "This month", "This week", "Now", "Calendar"]);
	});

	it("days.stepFunnel walks the parts, by the settings", () => {
		expect(result(callDoor("days.stepFunnel", [{ mode: "inbox", date: T }, 1], context(SPLIT)))).toEqual({ mode: "soonFar", date: T });
		expect(result(callDoor("days.stepFunnel", [{ mode: "inbox", date: T }, 1], context(WHOLE)))).toEqual({ mode: "soon", date: T });
	});

	it("days.funnelPlaceShowing and days.viewEntryLists follow the setting", () => {
		expect(result(callDoor("days.funnelPlaceShowing", ["soonNear", "inbox"], context(SPLIT)))).toBe("soonFar");
		expect(result(callDoor("days.viewEntryLists", ["twoColumns", "soonFar"], context(SPLIT)))).toEqual(["soonFar", "soonNear"]);
		expect(result(callDoor("days.funnelPlaceShowing", ["day", "inbox"], context(WHOLE)))).toBe("soon");
	});

	it("capture offers both parts and writes into the one named; Soon means the near part", () => {
		expect(result(callDoor("capture.lists", [], context(SPLIT)))).toEqual([
			{ list: "inbox", name: "Inbox" },
			{ list: "now", name: "Now" },
			{ list: "soonNear", name: "This week" },
			{ list: "soonFar", name: "This month" },
			{ list: "backlog", name: "Backlog" },
		]);
		const far = callDoor("capture.add", ["soonFar", "Idea"], context(SPLIT));
		expect(far.ok && far.tasks).toContain("### This month\n- [ ] Blog\n- [ ] Idea\n");
		const soon = callDoor("capture.add", ["soon", "Call"], context(SPLIT));
		expect(soon.ok && soon.tasks).toContain("### This week\n- [ ] Reply\n- [ ] Call\n");
	});

	it("settings switch Split Soon and name a part", () => {
		const on = callDoor("settings.setSoonSplit", [true], context(WHOLE));
		expect(on.ok && JSON.parse(on.settings!).soonSplit).toBe(true);
		expect(result(callDoor("settings.form", [], context(SPLIT)))).toMatchObject({ soonSplit: true, soonPartOrder: ["soonFar", "soonNear"] });
	});

	it("settings.setSection renames a part's heading in the file in the same call, its tasks staying", () => {
		const answer = callDoor("settings.setSection", ["soonNear", "Неделя"], context(SPLIT));
		expect(answer.ok && answer.tasks).toContain("### Неделя\n- [ ] Reply\n");
		expect(answer.ok && JSON.parse(answer.settings!).sections.soonNear).toBe("Неделя");
	});

	it("settings.refusedSectionName says why a name is refused; settings.setSection writes nothing then", () => {
		expect(result(callDoor("settings.refusedSectionName", ["soonNear", "This month"], context(SPLIT)))).toEqual({ reason: "taken", by: "soonFar", words: "This month already names a list" });
		const refused = callDoor("settings.setSection", ["soonNear", "This month"], context(SPLIT));
		expect(refused.ok && refused.tasks).toBeFalsy();
		expect(refused.ok && refused.settings).toBeFalsy();
	});

	it("Soon whole: capture's lists as before, and a part named writes into Soon", () => {
		expect((result(callDoor("capture.lists", [], context(WHOLE))) as { list: string }[]).map((l) => l.list)).toEqual(["inbox", "now", "soon", "backlog"]);
		const add = callDoor("capture.add", ["soonFar", "Idea"], context(WHOLE));
		expect(add.ok && add.tasks).toContain("- [ ] Blog\n- [ ] Idea\n");
	});
});
