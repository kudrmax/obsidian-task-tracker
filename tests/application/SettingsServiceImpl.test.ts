import { describe, expect, it } from "vitest";
import type { PriorityLevel, SecretField } from "../../core/application/contracts";
import { SettingsServiceImpl } from "../../core/application/SettingsServiceImpl";
import { CLEAR_COLOR } from "../../core/domain/Label";
import { DEFAULT_SETTINGS, settingsFrom, type TaskCalendarSettings } from "../../core/settings";
import { FakeSettingsStore } from "../fakes/FakeSettingsStore";

function service(start: Partial<TaskCalendarSettings> = {}) {
	const store = new FakeSettingsStore({ ...DEFAULT_SETTINGS, ...start });
	let writes = 0;
	store.onChange(() => writes++);
	return { svc: new SettingsServiceImpl(store), now: () => store.get(), writes: () => writes };
}

describe("the form's answers", () => {
	it("offers every hour of the day for its start, and says whether Log in has a client id to go with", () => {
		expect(service().svc.form().dayStartHours).toEqual(Array.from({ length: 24 }, (_, h) => h));
		expect(service().svc.form().dayStartChoices.slice(0, 2)).toEqual([{ hour: 0, label: "00:00" }, { hour: 1, label: "01:00" }]);
		expect(service().svc.form().dayStartChoices[23]).toEqual({ hour: 23, label: "23:00" });
		expect(service().svc.form().googleClientReady).toBe(false);
		expect(service({ google: { ...DEFAULT_SETTINGS.google, clientId: "id" } }).svc.form().googleClientReady).toBe(true);
	});

	it("says whether Google is logged in: the settings keep its token", () => {
		expect(service().svc.form().googleLoggedIn).toBe(false);
		expect(service({ google: { ...DEFAULT_SETTINGS.google, refreshToken: "token" } }).svc.form().googleLoggedIn).toBe(true);
	});

	it("reads a colour code typed and left: none for no colour or the one the level or label has", () => {
		const shades = { red: "#FF453A", orange: "#FF9F0A", yellow: "#FFD60A", green: "#30D158", teal: "#40C8E0", blue: "#0A84FF" } as const;
		const { svc } = service({ priorities: [{ prefix: "p1", color: "red" }], labels: [{ name: "A", color: "#123456", titlePrefix: "" }] });
		expect(svc.typedColour("level", 0, "#ff453a", shades)).toBeNull();
		expect(svc.typedColour("level", 0, "0a84ff", shades)).toBe("blue");
		expect(svc.typedColour("level", 0, "nope", shades)).toBeNull();
		expect(svc.typedColour("label", 0, "#123456", shades)).toBeNull();
		expect(svc.typedColour("label", 0, "#654321", shades)).toBe("#654321");
	});
});

describe("Split Soon", () => {
	it("is off by default, its parts This month and This week, shown left to right under the switch", () => {
		const form = service().svc.form();
		expect(form.soonSplit).toBe(false);
		expect(form.soonPartOrder).toEqual(["soonFar", "soonNear"]);
		expect([form.sections.soonFar, form.sections.soonNear]).toEqual(["This month", "This week"]);
		expect(form.sectionOrder).toEqual(["inbox", "now", "soon", "backlog", "done"]);
	});

	it("switches on and off, and names a part as any section", async () => {
		const { svc, now } = service();
		await svc.setSoonSplit(true);
		expect(now().soonSplit).toBe(true);
		await svc.setSection("soonNear", "Next days");
		expect(now().sections.soonNear).toBe("Next days");
		await svc.setSoonSplit(false);
		expect(now().soonSplit).toBe(false);
	});

	it("reads from data.json as saved, off for anything but true, the parts' names over the defaults", () => {
		expect(settingsFrom({}).soonSplit).toBe(false);
		expect(settingsFrom({ soonSplit: "yes" }).soonSplit).toBe(false);
		expect(settingsFrom({ soonSplit: true }).soonSplit).toBe(true);
		expect(settingsFrom({ sections: { soon: "Later" } }).sections).toMatchObject({ soon: "Later", soonFar: "This month", soonNear: "This week" });
	});
});

describe("a part of Soon renamed", () => {
	function withHeadings() {
		const store = new FakeSettingsStore({ ...DEFAULT_SETTINGS, soonSplit: true });
		const renames: string[] = [];
		const svc = new SettingsServiceImpl(store, {
			renameSoonPart: async (from, to) => {
				renames.push(`${from} → ${to} while ${store.get().sections.soonNear}`);
			},
			renameLabelTags: () => {},
		});
		return { svc, store, renames };
	}

	it("renames the part's heading in the file before the setting changes, its name trimmed", async () => {
		const { svc, store, renames } = withHeadings();
		await svc.setSection("soonNear", " Неделя ");
		expect(renames).toEqual(["This week → Неделя while This week"]);
		expect(store.get().sections.soonNear).toBe("Неделя");
	});

	it("writes nothing for a blank name or the same one", async () => {
		const { svc, store, renames } = withHeadings();
		await svc.setSection("soonFar", "  ");
		await svc.setSection("soonFar", "This month");
		expect(renames).toEqual([]);
		expect(store.get().sections.soonFar).toBe("This month");
	});

	it("a list's name is saved as before, no heading touched", async () => {
		const { svc, store, renames } = withHeadings();
		await svc.setSection("soon", "Later");
		expect(renames).toEqual([]);
		expect(store.get().sections.soon).toBe("Later");
	});
});

describe("a list's name refused", () => {
	it("refuses a part's blank name and a name another list or part has, case and spaces aside, and says why", () => {
		const { svc } = service({ soonSplit: true });
		expect(svc.form().sections.soonNear).toBe("This week");
		expect(svc.refusedSectionName("soonNear", " this MONTH ")).toEqual({ reason: "taken", by: "soonFar", words: "This month already names a list" });
		expect(svc.refusedSectionName("soonFar", "soon")).toEqual({ reason: "taken", by: "soon", words: "Soon already names a list" });
		expect(svc.refusedSectionName("now", "This week")).toEqual({ reason: "taken", by: "soonNear", words: "This week already names a list" });
		expect(svc.refusedSectionName("backlog", "Inbox")).toMatchObject({ reason: "taken", by: "inbox" });
		expect(svc.refusedSectionName("soonNear", "  ")).toEqual({ reason: "blank", by: null, words: "A list needs a name" });
		expect(svc.refusedSectionName("inbox", "")).toBeNull();
	});

	it("takes a list's own name and any new one", () => {
		const { svc } = service();
		expect(svc.refusedSectionName("soonNear", "This week")).toBeNull();
		expect(svc.refusedSectionName("soonNear", "Неделя")).toBeNull();
		expect(svc.refusedSectionName("now", " Today ")).toBeNull();
	});

	it("writes nothing for a refused name: no setting, no heading renamed", async () => {
		const store = new FakeSettingsStore({ ...DEFAULT_SETTINGS, soonSplit: true });
		const renames: string[] = [];
		const svc = new SettingsServiceImpl(store, { renameSoonPart: (from, to) => void renames.push(`${from} → ${to}`), renameLabelTags: () => {} });
		await svc.setSection("soonNear", "This month");
		await svc.setSection("soon", "this week");
		await svc.setSection("soonFar", "  ");
		expect(store.get().sections).toEqual(DEFAULT_SETTINGS.sections);
		expect(renames).toEqual([]);
	});
});

describe("a label with no colour", () => {
	const shades = { red: "#FF453A", orange: "#FF9F0A", yellow: "#FFD60A", green: "#30D158", teal: "#40C8E0", blue: "#0A84FF" } as const;

	it("offers each colour group its swatches: labels the presets and clear, priorities the presets alone", () => {
		const form = service().svc.form();
		expect(form.levelSwatches).toEqual(["red", "orange", "yellow", "green", "teal", "blue"]);
		expect(form.labelSwatches).toEqual(["red", "orange", "yellow", "green", "teal", "blue", CLEAR_COLOR]);
	});

	it("is set by recolourLabel and kept by the form", async () => {
		const { svc, now } = service({ labels: [{ name: "Skip", color: "red", titlePrefix: "" }] });
		await svc.recolourLabel(0, CLEAR_COLOR);
		expect(now().labels).toEqual([{ name: "Skip", color: "clear", titlePrefix: "" }]);
		expect(svc.form().labels).toEqual([{ name: "Skip", color: "clear", titlePrefix: "" }]);
	});

	it("keeps a prefix as typed, spaces and all, and Add label gives none", async () => {
		const { svc, now } = service({ labels: [{ name: "Hot", color: "red", titlePrefix: "" }] });
		await svc.setLabelPrefix(0, "🔥 ");
		expect(now().labels).toEqual([{ name: "Hot", color: "red", titlePrefix: "🔥 " }]);
		await svc.addLabel();
		expect(now().labels[1].titlePrefix).toBe("");
	});

	it("is never the colour Add label picks, even when every preset is taken", async () => {
		const taken = ["red", "orange", "yellow", "green", "teal", "blue"].map((color, i) => ({ name: `L${i}`, color: color as PriorityLevel["color"], titlePrefix: "" }));
		const { svc, now } = service({ labels: [{ name: "Skip", color: CLEAR_COLOR, titlePrefix: "" }, ...taken] });
		await svc.addLabel();
		expect(now().labels[now().labels.length - 1].color).toBe("red");
		const fresh = service({ labels: [{ name: "Skip", color: CLEAR_COLOR, titlePrefix: "" }] });
		await fresh.svc.addLabel();
		expect(fresh.now().labels[1].color).toBe("red");
	});

	it("an emptied code field writes nothing: the label keeps its colour, clear or not", () => {
		const { svc } = service({ labels: [{ name: "Skip", color: CLEAR_COLOR, titlePrefix: "" }, { name: "Focus", color: "blue", titlePrefix: "" }] });
		expect(svc.typedColour("label", 0, "", shades)).toBeNull();
		expect(svc.typedColour("label", 1, "  ", shades)).toBeNull();
		expect(svc.typedColour("label", 0, "#123456", shades)).toBe("#123456");
	});
});

describe("editing the labels", () => {
	it("writes a name typed with spaces as one word of a tag, adds one in a colour no label has", async () => {
		const { svc, now } = service({ labels: [{ name: "Важное", color: "red", titlePrefix: "" }] });
		await svc.renameLabel(0, " Важное и срочное ");
		await svc.addLabel();
		expect(now().labels).toEqual([{ name: "Важное_и_срочное", color: "red", titlePrefix: "" }, { name: "Label_2", color: "orange", titlePrefix: "" }]);
		await svc.moveLabel(1, 0);
		await svc.recolourLabel(0, "#123456");
		await svc.removeLabel(1);
		expect(now().labels).toEqual([{ name: "Label_2", color: "#123456", titlePrefix: "" }]);
	});

	it("writes a tag folder of one word only", async () => {
		const { svc, now } = service();
		await svc.setLabelTag(" tags ");
		await svc.setLabelTag("two words");
		expect(now().labelTag).toBe("tags");
	});
});

describe("how a card of several labels is painted", () => {
	it("is offered as stripes or blend, stripes unless set", () => {
		expect(service().svc.form()).toMatchObject({ labelPaint: "stripes", labelPaints: ["stripes", "blend"] });
		expect(service({ labelPaint: "blend" }).svc.form().labelPaint).toBe("blend");
	});

	it("writes a paint offered and nothing else", async () => {
		const { svc, now, writes } = service();
		await svc.setLabelPaint("blend");
		expect(now().labelPaint).toBe("blend");
		await svc.setLabelPaint("plaid");
		expect(now().labelPaint).toBe("blend");
		expect(writes()).toBe(1);
	});

	it("writes a card's height and gap rounded within their bounds, and nothing outside them", async () => {
		const { svc, now, writes } = service();
		expect(svc.form()).toMatchObject({ cardHeight: 35, cardGap: 2, cardHeights: { min: 28, max: 40 }, cardGaps: { min: 0, max: 10 } });
		await svc.setCardHeight(30.4);
		await svc.setCardGap(0);
		expect(now()).toMatchObject({ cardHeight: 30, cardGap: 0 });
		await svc.setCardHeight(41);
		await svc.setCardGap(-1);
		await svc.setCardHeight(Number.NaN);
		expect(now()).toMatchObject({ cardHeight: 30, cardGap: 0 });
		expect(writes()).toBe(2);
	});
});

describe("the timeline's zoom levels", () => {
	it("are offered as the hour's heights typed, the defaults unless set", () => {
		expect(service().svc.form().zoomLevels).toBe("28, 56, 112, 224");
		expect(service({ zoomLevels: [{ hourPx: 40 }, { hourPx: 80 }] }).svc.form().zoomLevels).toBe("40, 80");
	});

	it("write only text that reads as the hour's heights", async () => {
		const { svc, now, writes } = service();
		await svc.setZoomLevels(" 40 , 80");
		expect(now().zoomLevels).toEqual([{ hourPx: 40 }, { hourPx: 80 }]);
		await svc.setZoomLevels("28:60, 56:30");
		expect(now().zoomLevels).toEqual([{ hourPx: 28 }, { hourPx: 56 }]);
		for (const text of ["", "28, x", "0", "28:"]) await svc.setZoomLevels(text);
		expect(now().zoomLevels).toEqual([{ hourPx: 28 }, { hourPx: 56 }]);
		expect(writes()).toBe(2);
	});
});

describe("editing the priority levels", () => {
	const DEFAULT: readonly PriorityLevel[] = [
		{ prefix: "p1", color: "red" },
		{ prefix: "p2", color: "orange" },
	];

	it("keeps a prefix just typed when a level is added or removed right after", async () => {
		const added = service({ priorities: DEFAULT });
		await added.svc.renameLevel(0, " high ");
		await added.svc.addLevel();
		expect(added.now().priorities.map((l) => l.prefix)).toEqual(["high", "p2", "p3"]);
		const removed = service({ priorities: DEFAULT });
		await removed.svc.renameLevel(0, "high");
		await removed.svc.removeLevel(1);
		expect(removed.now().priorities).toEqual([{ prefix: "high", color: "red" }]);
	});

	it("adds the next free prefix in the first unused colour, and recolours a level", async () => {
		const { svc, now } = service({ priorities: [{ prefix: "p3", color: "red" }] });
		await svc.addLevel();
		expect(now().priorities[1]).toEqual({ prefix: "p2", color: "orange" });
		await svc.recolourLevel(1, "blue");
		expect(now().priorities[1].color).toBe("blue");
		await svc.recolourLevel(1, "#123456");
		expect(now().priorities[1].color).toBe("#123456");
	});

	it("adds in the first colour when every colour is taken", async () => {
		const all = (["red", "orange", "yellow", "green", "teal", "blue"] as const).map((color, i) => ({ prefix: `p${i + 1}`, color }));
		const { svc, now } = service({ priorities: all });
		await svc.addLevel();
		expect(now().priorities[6]).toEqual({ prefix: "p7", color: "red" });
	});
});

describe("moving a priority level", () => {
	it("puts the level at its new place, the others keeping their order", async () => {
		const levels = [
			{ prefix: "p1", color: "red" },
			{ prefix: "p2", color: "orange" },
			{ prefix: "p3", color: "blue" },
		] as const;
		const { svc, now } = service({ priorities: [...levels] });
		await svc.moveLevel(2, 0);
		expect(now().priorities).toEqual([levels[2], levels[0], levels[1]]);
		await svc.moveLevel(0, 2);
		expect(now().priorities).toEqual([...levels]);
	});
});

describe("editing the section presets", () => {
	const presets = (names: string[]) => ({ groups: { ...DEFAULT_SETTINGS.groups, presets: names } });

	it("move reorders", async () => {
		const { svc, now } = service(presets(["Morning", "Afternoon", "Evening"]));
		await svc.movePreset(2, 0);
		expect(now().groups.presets).toEqual(["Evening", "Morning", "Afternoon"]);
		await svc.movePreset(0, 2);
		expect(now().groups.presets).toEqual(["Morning", "Afternoon", "Evening"]);
	});

	it("add appends an empty preset", async () => {
		const { svc, now } = service(presets(["Morning"]));
		await svc.addPreset();
		expect(now().groups.presets).toEqual(["Morning", ""]);
	});

	it("remove drops one", async () => {
		const { svc, now } = service(presets(["Morning", "Afternoon"]));
		await svc.removePreset(0);
		expect(now().groups.presets).toEqual(["Afternoon"]);
	});

	it("rename trims and keeps the others, and No section's name", async () => {
		const { svc, now } = service({ groups: { presets: ["Morning", "Afternoon"], ungrouped: "Loose" } });
		await svc.renamePreset(1, " Вечер ");
		expect(now().groups).toEqual({ presets: ["Morning", "Вечер"], ungrouped: "Loose" });
	});
});

describe("SettingsServiceImpl", () => {
	it("shows the tab its fields, the texts as the fields hold them, and no secret", () => {
		const google = { ...DEFAULT_SETTINGS.google, clientId: "id", clientSecret: "secret", refreshToken: "token" };
		const form = service({ google, workCalendarTitles: ["A", "B"] }).svc.form();
		expect(form).not.toHaveProperty("workCalendars");
		expect(form).toMatchObject({ googleClientId: "id", refreshSeconds: 60, ungrouped: "No section", presets: ["Morning", "Afternoon", "Evening"] });
		expect(form.markers).toEqual({ dueDateMarker: "📅", slotMarker: "⏰", alarmSlotMarker: "🚨", liveSlotMarker: "📌", silentSlotMarker: "🔕", repeatMarker: "🔁", collapsedMarker: "📁" });
		expect(JSON.stringify(form)).not.toMatch(/secret|token/);
	});

	it("writes a count of zero or more and nothing for any other text", async () => {
		const { svc, now, writes } = service();
		for (const bad of ["", " ", "-1", "abc", "Infinity", "NaN"]) await svc.setCount("longPressMs", bad);
		expect(writes()).toBe(0);
		await svc.setCount("longPressMs", " 0 ");
		await svc.setCount("scrollToHour", "7");
		await svc.setCount("staleAfterMinutes", "2.5");
		await svc.setCount("refreshSeconds", "0");
		expect(now()).toMatchObject({ longPressMs: 0, scrollToHour: 7, staleAfterMinutes: 2.5, google: { ...DEFAULT_SETTINGS.google, refreshSeconds: 0 } });
	});

	it("writes a blank No section as the default, any other name trimmed", async () => {
		const { svc, now } = service();
		await svc.setUngrouped(" Loose ");
		expect(now().groups.ungrouped).toBe("Loose");
		await svc.setUngrouped("  ");
		expect(now().groups.ungrouped).toBe("No section");
	});

	it("writes names, paths and marks as typed", async () => {
		const { svc, now } = service();
		await svc.setTasksFile("");
		await svc.setSection("now", " Today ");
		await svc.setMarker("repeatMarker", "↻");
		await svc.setWorkCalendarFile("w.json");
		expect(now()).toMatchObject({ tasksFile: "", sections: { ...DEFAULT_SETTINGS.sections, now: " Today " }, repeatMarker: "↻", workCalendarFile: "w.json" });
	});

	it("puts the saved secret in its field and saves what is typed, keeping the rest of Google's", async () => {
		const google = { ...DEFAULT_SETTINGS.google, clientId: "id", clientSecret: "secret", refreshToken: "token" };
		const { svc, now } = service({ google });
		let shown = "";
		let typed: (value: string) => void = () => undefined;
		const field: SecretField = { setValue: (value) => void (shown = value), onChange: (listener) => void (typed = listener) };
		svc.bindClientSecret(field);
		expect(shown).toBe("secret");
		typed("other");
		await Promise.resolve();
		expect(now().google).toEqual({ ...google, clientSecret: "other" });
		await svc.setGoogleClientId("id2");
		expect(now().google).toEqual({ ...google, clientSecret: "other", clientId: "id2" });
	});

	it("writes the day's start as given", async () => {
		const { svc, now } = service();
		await svc.setDayStartHour(0);
		expect(now().dayStartHour).toBe(0);
	});
});

describe("reading a colour code", () => {
	const SHADES = { red: "#FF453A", orange: "#FF9F0A", yellow: "#FFD60A", green: "#30D158", teal: "#40C8E0", blue: "#0A84FF" } as const;

	it("reads a preset's own shade as that preset, any other code as itself, and nothing for text that is no colour", () => {
		const { svc } = service();
		expect(svc.colourOf("ff453a", SHADES)).toBe("red");
		expect(svc.colourOf(" #0a84ff ", SHADES)).toBe("blue");
		expect(svc.colourOf("123456", SHADES)).toBe("#123456");
		expect(svc.colourOf("zz", SHADES)).toBeNull();
	});
});

describe("a label renamed", () => {
	function withLabels() {
		const labels = [
			{ name: "Work", color: "red" as const, titlePrefix: "" },
			{ name: "Home", color: "blue" as const, titlePrefix: "" },
		];
		const assistant = { ...DEFAULT_SETTINGS.assistant, options: { bestTask: { label: "Work", skipLabel: "Home" } } };
		const store = new FakeSettingsStore({ ...DEFAULT_SETTINGS, labels, assistant });
		const renames: string[] = [];
		const svc = new SettingsServiceImpl(store, {
			renameSoonPart: () => {},
			renameLabelTags: (from, to) => void renames.push(`${from} → ${to}`),
		});
		return { svc, store, renames };
	}

	it("renames the tasks' tags with the label, the name's spaces as underscores", async () => {
		const { svc, store, renames } = withLabels();
		await svc.renameLabel(0, " Deep work ");
		expect(renames).toEqual(["Work → Deep_work"]);
		expect(store.get().labels.map((l) => l.name)).toEqual(["Deep_work", "Home"]);
		expect(store.get().assistant.options).toEqual({ bestTask: { label: "Deep_work", skipLabel: "Home" } });
	});

	it("writes nothing for a blank name, one with #, or another label's", async () => {
		const { svc, store, renames } = withLabels();
		for (const name of ["  ", "a#b", "Home"]) {
			expect(svc.refusedLabelName(0, name)).not.toBeNull();
			await svc.renameLabel(0, name);
		}
		expect(renames).toEqual([]);
		expect(store.get().labels.map((l) => l.name)).toEqual(["Work", "Home"]);
	});
});
