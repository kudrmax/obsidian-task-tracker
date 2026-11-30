import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, settingsFrom } from "../core/settings";
import { storedSettingsFrom } from "../obsidian/settingsFile";

describe("settingsFrom", () => {
	it("returns the defaults for nothing saved", () => {
		expect(settingsFrom(null)).toEqual(DEFAULT_SETTINGS);
	});

	it("marks alarms with 🚨 and no reminder with 🔕 unless set", () => {
		expect(settingsFrom(null)).toMatchObject({ slotMarker: "⏰", alarmSlotMarker: "🚨", liveSlotMarker: "📌", silentSlotMarker: "🔕" });
	});

	it("shows every calendar and has carried nothing over unless set", () => {
		expect(settingsFrom({ workCalendarTitles: ["Work"] })).toMatchObject({ hiddenCalendars: [], calendarsMigrated: false });
	});

	it("starts the day at 5 unless set", () => {
		expect(settingsFrom(null).dayStartHour).toBe(5);
		expect(settingsFrom({ dayStartHour: 4 }).dayStartHour).toBe(4);
	});

	it("draws cards 35 px high, 2 px apart, unless set, within their bounds: every frontend's alike", () => {
		expect(settingsFrom(null)).toMatchObject({ cardHeight: 35, cardGap: 2 });
		expect(settingsFrom({ cardHeight: 30, cardGap: 0 })).toMatchObject({ cardHeight: 30, cardGap: 0 });
		expect(settingsFrom({ cardHeight: 99, cardGap: -3 })).toMatchObject({ cardHeight: 40, cardGap: 0 });
		expect(settingsFrom({ cardHeight: "tall", cardGap: 3.6 })).toMatchObject({ cardHeight: 35, cardGap: 4 });
		expect(storedSettingsFrom({ cardHeight: 30 })).toMatchObject({ cardHeight: 30, cardGap: 2, dayStartHour: 5 });
	});

	it("hold nothing of how a frontend lays out its screen", () => {
		for (const key of ["listShare", "rightMode", "zoom"]) expect(key in DEFAULT_SETTINGS).toBe(false);
	});

	it("zoom the timeline by 28, 56, 112 and 224 unless levels that read are saved: every frontend's alike", () => {
		expect(settingsFrom(null).zoomLevels).toEqual([{ hourPx: 28 }, { hourPx: 56 }, { hourPx: 112 }, { hourPx: 224 }]);
		expect(settingsFrom({ zoomLevels: [{ hourPx: 40 }, { hourPx: 80 }] }).zoomLevels).toEqual([{ hourPx: 40 }, { hourPx: 80 }]);
		expect(settingsFrom({ zoomLevels: [{ hourPx: 40, minutes: 15 }] }).zoomLevels).toEqual([{ hourPx: 40 }]);
		for (const zoomLevels of [[], [{ hourPx: -1 }], "28, 56", [{ hourPx: "40" }]]) expect(settingsFrom({ zoomLevels }).zoomLevels).toEqual(DEFAULT_SETTINGS.zoomLevels);
		expect(storedSettingsFrom({ zoomLevels: [{ hourPx: 40 }] }).zoomLevels).toEqual([{ hourPx: 40 }]);
	});

	it("paint a card of several labels in stripes unless blend is saved", () => {
		expect(settingsFrom(null).labelPaint).toBe("stripes");
		expect(settingsFrom({ labelPaint: "blend" }).labelPaint).toBe("blend");
		expect(settingsFrom({ labelPaint: "plaid" }).labelPaint).toBe("stripes");
		expect(storedSettingsFrom({ labelPaint: "blend" }).labelPaint).toBe("blend");
	});

	it("keep a label's clear colour", () => {
		const saved = { labels: [{ name: "Skip", color: "clear" }] };
		expect(settingsFrom(saved).labels).toEqual([{ name: "Skip", color: "clear", titlePrefix: "" }]);
		expect(storedSettingsFrom(saved).labels).toEqual([{ name: "Skip", color: "clear", titlePrefix: "" }]);
	});

	it("read a label saved before prefixes with none, and keep a saved prefix as typed", () => {
		const saved = { labels: [{ name: "Old", color: "red" }, { name: "Hot", color: "red", titlePrefix: "🔥 " }, { name: "Bad", color: "red", titlePrefix: 7 }] };
		expect(settingsFrom(saved).labels.map((label) => label.titlePrefix)).toEqual(["", "🔥 ", ""]);
	});

	it("keeps the other nested keys when one is saved", () => {
		const s = settingsFrom({ google: { clientId: "id" }, sections: { now: "Today" } });
		expect(s.google.clientId).toBe("id");
		expect(s.google.refreshSeconds).toBe(60);
		expect(s.sections.now).toBe("Today");
		expect(s.sections.done).toBe("Done");
	});
});

describe("groups", () => {
	it("merges saved groups over the defaults", () => {
		expect(settingsFrom({}).groups).toEqual({ presets: ["Morning", "Afternoon", "Evening"], ungrouped: "No section" });
		const s = settingsFrom({ groups: { ungrouped: "Без секции" } });
		expect(s.groups.ungrouped).toBe("Без секции");
		expect(s.groups.presets).toHaveLength(3);
	});
});

describe("priority levels saved before they went (issue #73)", () => {
	it("read fine and are dropped: the settings have no priorities, the rest as saved", () => {
		const saved = { priorities: [{ prefix: "p1", color: "red" }], labels: [{ name: "Hot", color: "red", titlePrefix: "" }], tasksFile: "T.md" };
		const read = settingsFrom(saved);
		expect(read).not.toHaveProperty("priorities");
		expect(read.labels).toEqual(saved.labels);
		expect(read.tasksFile).toBe("T.md");
		expect(settingsFrom({ priorities: [] })).not.toHaveProperty("priorities");
		expect(settingsFrom(null)).not.toHaveProperty("priorities");
	});
});

describe("assistant", () => {
	it("asks Claude, waits two minutes, keeps no prompt and no model setting unless set", () => {
		expect(settingsFrom(null).assistant).toEqual({ model: "claude", timeoutSeconds: 120, prompts: {}, models: {}, options: {} });
	});

	it("merges a partial assistant over the defaults, two levels deep", () => {
		const s = settingsFrom({ assistant: { prompts: { bestTask: "Pick one" }, models: { claude: { model: "haiku" }, local: { url: "http://x" } } } });
		expect(s.assistant).toEqual({ model: "claude", timeoutSeconds: 120, prompts: { bestTask: "Pick one" }, models: { claude: { model: "haiku" }, local: { url: "http://x" } }, options: {} });
		expect(settingsFrom({ assistant: { model: "local", timeoutSeconds: 30 } }).assistant).toMatchObject({ model: "local", timeoutSeconds: 30, prompts: {}, models: {} });
	});

	it("drops what is not a string, and keeps the timeout within 10..600 seconds", () => {
		const s = settingsFrom({ assistant: { model: 7, timeoutSeconds: "long", prompts: { bestTask: 3, other: "Ok" }, models: { claude: { model: null, path: "/bin/claude" }, broken: "x", none: null } } });
		expect(s.assistant).toEqual({ model: "claude", timeoutSeconds: 120, prompts: { other: "Ok" }, models: { claude: { path: "/bin/claude" } }, options: {} });
		expect(settingsFrom({ assistant: { timeoutSeconds: 5 } }).assistant.timeoutSeconds).toBe(10);
		expect(settingsFrom({ assistant: { timeoutSeconds: 6000 } }).assistant.timeoutSeconds).toBe(600);
		expect(settingsFrom({ assistant: "on" }).assistant).toEqual(DEFAULT_SETTINGS.assistant);
		expect(storedSettingsFrom({ assistant: { prompts: { bestTask: "Pick" } } }).assistant.prompts).toEqual({ bestTask: "Pick" });
	});

	it("keeps each action's options by key, strings only; an old file without them has none", () => {
		expect(settingsFrom({ assistant: { model: "claude" } }).assistant.options).toEqual({});
		const s = settingsFrom({ assistant: { options: { bestTask: { label: "Focus", other: 3 }, broken: "x" } } });
		expect(s.assistant.options).toEqual({ bestTask: { label: "Focus" } });
		expect(settingsFrom(JSON.parse(JSON.stringify(s))).assistant).toEqual(s.assistant);
	});
});
