// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App, Plugin } from "obsidian";
import { type CalendarService, type GoogleAccount, PRIORITY_COLORS, type ShownCalendar, type WorkCalendarSetup } from "../../../core/application/contracts";
import { SettingsServiceImpl } from "../../../core/application/SettingsServiceImpl";
import { DEVICE_STATE_KEY, PluginSettings, type SettingsPersistence } from "../../../obsidian/infrastructure/PluginSettings";
import { DEFAULT_SETTINGS } from "../../../core/settings";
import { SETTINGS_FILE, type StoredSettings } from "../../../obsidian/settingsFile";
import { type SettingsTabDeps, TaskCalendarSettingsTab } from "../../../obsidian/ui/settings/SettingsTab";
import { rig } from "../../application/assistant/assistantFakes";

type FileSettings = Omit<StoredSettings, "listShare" | "zoom" | "treeWidth">;

/** What data.json holds of the settings: all but the device's part. */
function fileOf(settings: StoredSettings): FileSettings {
	const { listShare: _s, zoom: _z, treeWidth: _t, ...file } = settings;
	return file;
}

const FILE = ".obsidian/plugins/task-calendar/data.json";

/** data.json as Obsidian writes it, and the device's own storage. */
class Disk implements SettingsPersistence {
	text: string;
	saves = 0;
	readonly local = new Map<string, string>();

	constructor(file: unknown) {
		this.text = JSON.stringify(file, null, 2);
	}

	async loadData(): Promise<unknown> {
		return JSON.parse(this.text);
	}

	async saveData(data: unknown): Promise<void> {
		this.saves++;
		this.text = JSON.stringify(data, null, 2);
	}

	loadLocalStorage(key: string): unknown {
		const saved = this.local.get(key);
		return saved === undefined ? null : JSON.parse(saved);
	}

	saveLocalStorage(key: string, data: unknown): void {
		this.local.set(key, JSON.stringify(data));
	}
}

/** The file the tab starts from: the defaults, logged in to Google. */
const START: FileSettings = {
	...fileOf(SETTINGS_FILE.from(null)),
	google: { ...DEFAULT_SETTINGS.google, clientId: "id", clientSecret: "secret", refreshToken: "token" },
};

/** The file's text after a change: the start with `patch` over it, in the order the plugin writes the keys. */
function fileWith(patch: Partial<FileSettings>): string {
	return JSON.stringify({ ...START, ...patch }, null, 2);
}

const loggedOut: GoogleAccount = {
	isLoggedIn: () => false,
	login: async () => "",
	logout: async () => undefined,
};
const work: WorkCalendarSetup = { scriptableLoader: () => "loader", export: () => undefined };

/** The calendars the files list, and what the tab asked to show or hide. */
class KnownCalendars implements Pick<CalendarService, "known" | "setShown"> {
	readonly asked: [string, string, boolean][] = [];
	list: ShownCalendar[] = [];
	async known(): Promise<readonly ShownCalendar[]> {
		return this.list;
	}
	async setShown(account: string, title: string, shown: boolean): Promise<void> {
		this.asked.push([account, title, shown]);
	}
}
let calendars: KnownCalendars;

/** A row's height in the page the test lays out: happy-dom lays nothing out, dnd-kit measures the rows. */
const ROW_PX = 40;

/**
 * The first row carried by its grip `by` rows down and let go, as a finger does: the rows laid out one under another for
 * dnd-kit to measure, the pointer's press, moves and lift on the grip's document.
 */
async function dragDown(rows: readonly HTMLElement[], by: number): Promise<void> {
	const tops = new Map(rows.map((row, i) => [row, i * ROW_PX]));
	const box = (top: number) => ({ top, bottom: top + ROW_PX, left: 0, right: 300, width: 300, height: ROW_PX, x: 0, y: top, toJSON: () => ({}) });
	const original = HTMLElement.prototype.getBoundingClientRect;
	HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
		const row = this.closest<HTMLElement>(".tc-level-row");
		const top = row ? tops.get(row) : undefined;
		return (top === undefined ? box(0) : box(top)) as DOMRect;
	};
	try {
		const grip = rows[0].querySelector<HTMLElement>(".tc-row-grip")!;
		const at = (y: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: 20, clientY: y, bubbles: true });
		grip.dispatchEvent(new PointerEvent("pointerdown", at(ROW_PX / 2)));
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		await settle();
		const end = ROW_PX / 2 + by * ROW_PX + ROW_PX / 4;
		for (let y = ROW_PX / 2; y <= end; y += ROW_PX / 4) {
			document.dispatchEvent(new PointerEvent("pointermove", at(y)));
			await settle();
		}
		/** The row it is let go over has slid aside: dnd-kit has measured the rows and found where it goes. */
		await vi.waitFor(() => expect(rows[by].style.transform).toMatch(/translate3d\(0px, -\d/));
		document.dispatchEvent(new PointerEvent("pointerup", at(end)));
		await settle();
	} finally {
		HTMLElement.prototype.getBoundingClientRect = original;
	}
}

let disk: Disk;
let settings: PluginSettings<StoredSettings>;
let tab: TaskCalendarSettingsTab;
let workspace: FakeWorkspace;

/** The workspace's events the tab listens to: `css-change` fired when Obsidian's theme changes. */
class FakeWorkspace {
	private readonly handlers = new Map<object, { name: string; callback: () => void }>();
	on(name: string, callback: () => void): object {
		const ref = {};
		this.handlers.set(ref, { name, callback });
		return ref;
	}
	offref(ref: object): void {
		this.handlers.delete(ref);
	}
	trigger(name: string): void {
		for (const handler of [...this.handlers.values()]) if (handler.name === name) handler.callback();
	}
	get listening(): number {
		return this.handlers.size;
	}
}

/** The tab's writes run on promises alone, no timer: once the microtasks drain, every one of them has landed. */
async function settled(): Promise<void> {
	await new Promise((resolve) => setImmediate(resolve));
}

async function open(file: unknown = START, google: GoogleAccount = loggedOut, trackpad: SettingsTabDeps["trackpad"] = null): Promise<void> {
	(tab as TaskCalendarSettingsTab | undefined)?.hide();
	document.body.replaceChildren();
	disk = new Disk(file);
	settings = new PluginSettings(disk, FILE, SETTINGS_FILE);
	await settings.load();
	workspace = new FakeWorkspace();
	tab = new TaskCalendarSettingsTab({ workspace } as unknown as App, {} as Plugin, { settings: new SettingsServiceImpl(settings), google, work, calendars, assistant: rig().assistant, trackpad });
	tab.display();
}

/** The tab's rows, then those of the page open over it. */
function rows(name: string): HTMLElement[] {
	return [tab.containerEl, ...document.querySelectorAll<HTMLElement>(".modal")]
		.flatMap((root) => [...root.querySelectorAll<HTMLElement>(".setting-item")]).filter((row) => row.querySelector(".setting-item-name")?.textContent === name);
}

/** Opens the page a row of More leads to. */
function page(name: string): HTMLElement {
	rows(name)[0].click();
	return document.querySelector<HTMLElement>(".modal")!;
}

function input(name: string, nth = 0): HTMLInputElement {
	return rows(name)[nth].querySelector<HTMLInputElement>("input, select")!;
}

function type(field: HTMLInputElement | HTMLSelectElement, value: string, event = "input"): void {
	field.value = value;
	field.dispatchEvent(new Event(event));
}

function press(label: string): void {
	const button = [...tab.containerEl.querySelectorAll<HTMLElement>("button, [aria-label]")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
	button!.click();
}

function levelRows(): HTMLElement[] {
	return [...tab.containerEl.querySelectorAll<HTMLElement>(".tc-level-row:not(.tc-preset-row)")];
}

function presetRows(): HTMLElement[] {
	return [...tab.containerEl.querySelectorAll<HTMLElement>(".tc-preset-row")];
}

function deviceState(): unknown {
	return disk.local.has(DEVICE_STATE_KEY) ? JSON.parse(disk.local.get(DEVICE_STATE_KEY)!) : null;
}

/** Typed into the field, the value counts at once and lands in data.json; nothing goes to the device. */
async function writes(change: () => void, patch: Partial<FileSettings>): Promise<void> {
	change();
	const counted = fileOf(settings.get());
	await settled();
	expect(disk.text).toBe(fileWith(patch));
	expect(JSON.stringify(counted, null, 2)).toBe(fileWith(patch));
	expect(deviceState()).toBeNull();
}

/** Typed into the field, nothing is written and nothing counts. */
async function rejects(change: () => void): Promise<void> {
	const before = disk.text;
	change();
	await settled();
	expect(disk.saves).toBe(0);
	expect(disk.text).toBe(before);
	expect(JSON.stringify(fileOf(settings.get()), null, 2)).toBe(before);
	expect(deviceState()).toBeNull();
}

beforeEach(async () => {
	document.body.className = "";
	calendars = new KnownCalendars();
	await open();
});

/** The tab closed as the settings close: its rows' React roots unmount before the page goes, so nothing renders after it. */
afterEach(() => tab.hide());

describe("the settings tab: the tasks file", () => {
	it("writes the path as typed, empty too", async () => {
		page("Tasks file");
		await writes(() => type(input("File path"), " Other.md "), { tasksFile: " Other.md " });
		await writes(() => type(input("File path"), ""), { tasksFile: "" });
	});

	it("writes a section's name once typed (Enter or leaving the field), empty too, keeping the other names", async () => {
		page("Tasks file");
		await rejects(() => type(input("Now"), " Today "));
		await writes(() => type(input("Now"), " Today ", "change"), { sections: { ...START.sections, now: " Today " } });
		await writes(() => type(input("Done"), "", "change"), { sections: { ...START.sections, now: " Today ", done: "" } });
		for (const [label, key] of [["Inbox", "inbox"], ["Soon", "soon"], ["Backlog", "backlog"]] as const) {
			await open();
			page("Tasks file");
			await writes(() => type(input(label), "X", "change"), { sections: { ...START.sections, [key]: "X" } });
		}
	});

	it("writes a section's name on Enter, and leaving the field after it writes nothing more", async () => {
		page("Tasks file");
		const enter = (field: HTMLInputElement, value: string) => {
			field.value = value;
			field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		};
		await writes(() => enter(input("Now"), "Today"), { sections: { ...START.sections, now: "Today" } });
		const saves = disk.saves;
		type(input("Now"), "Today", "change");
		await settled();
		expect(disk.saves).toBe(saves);
	});

	it("refuses a name on Enter as on leaving the field: says why, keeps the old name", async () => {
		page("Tasks file");
		await rejects(() => {
			input("Backlog").value = "inbox";
			input("Backlog").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
		});
		expect(input("Backlog").closest(".setting-item")?.querySelector(".mod-warning")?.textContent).toContain("Inbox");
		expect(input("Backlog").value).toBe(START.sections.backlog);
	});

	/** Spec 2026-11-30, Decisions 36, 37: another list's name is refused, its words under the field, the old name back in it. */
	it("refuses another list's name: writes nothing, says why under the field, keeps the old name", async () => {
		page("Tasks file");
		await rejects(() => type(input("Now"), "inbox", "change"));
		expect(input("Now").value).toBe(START.sections.now);
		const words = () => input("Now").closest(".setting-item")?.querySelector(".mod-warning")?.textContent ?? "";
		expect(words()).toContain("Inbox");
		type(input("Now"), "Tod");
		expect(words()).toBe("");
	});

	it("writes each marker as typed", async () => {
		const markers = [
			["Due date marker", "dueDateMarker"],
			["Slot marker", "slotMarker"],
			["Alarm marker", "alarmSlotMarker"],
			["Live Activity marker", "liveSlotMarker"],
			["No-reminder marker", "silentSlotMarker"],
			["Repeat marker", "repeatMarker"],
		] as const;
		for (const [label, key] of markers) {
			await open();
			page("Tasks file");
			expect(input(label).value).toBe(START[key]);
			await writes(() => type(input(label), " ✱"), { [key]: " ✱" });
		}
	});
});

describe("the settings tab: the priority levels", () => {
	it("renames a level trimmed, without drawing the rows anew", async () => {
		const prefix = levelRows()[0].querySelector<HTMLInputElement>(".tc-level-prefix")!;
		await writes(() => type(prefix, " high "), { priorities: [{ prefix: "high", color: "red" }, START.priorities[1]] });
		expect(levelRows()[0].querySelector(".tc-level-prefix")).toBe(prefix);
		expect(prefix.value).toBe(" high ");
	});

	it("adds the next free prefix in the first unused colour, and draws its row", async () => {
		await writes(() => press("Add priority"), { priorities: [...START.priorities, { prefix: "p3", color: "yellow" }] });
		expect(levelRows()).toHaveLength(3);
		await writes(() => press("Add priority"), { priorities: [...START.priorities, { prefix: "p3", color: "yellow" }, { prefix: "p4", color: "green" }] });
	});

	it("adds after a rename the rename kept", async () => {
		type(levelRows()[0].querySelector<HTMLInputElement>(".tc-level-prefix")!, "p3");
		await writes(() => press("Add priority"), { priorities: [{ prefix: "p3", color: "red" }, START.priorities[1], { prefix: "p4", color: "yellow" }] });
	});

	it("removes a level and draws the rows anew", async () => {
		await writes(() => levelRows()[0].querySelector<HTMLElement>("[aria-label='Delete level']")!.click(), { priorities: [START.priorities[1]] });
		expect(levelRows()).toHaveLength(1);
		expect(levelRows()[0].querySelector<HTMLInputElement>(".tc-level-prefix")!.value).toBe("p2");
	});

	it("recolours by a circle", async () => {
		await writes(() => levelRows()[1].querySelector<HTMLElement>("button[data-priority='blue']")!.click(), { priorities: [START.priorities[0], { prefix: "p2", color: "blue" }] });
		expect(levelRows()[1].querySelector("button[data-priority='blue']")!.className).toContain("is-on");
	});

	it("recolours by a code on leaving the field: any colour, a preset's shade in this theme as that preset", async () => {
		const code = () => levelRows()[0].querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		expect(code().value).toBe("FF453A");
		type(code(), "#ff6a00");
		expect(disk.saves).toBe(0);
		await writes(() => code().dispatchEvent(new Event("blur")), { priorities: [{ prefix: "p1", color: "#FF6A00" }, START.priorities[1]] });
		disk.saves = 0;
		type(code(), "0a84ff");
		await writes(() => code().dispatchEvent(new Event("blur")), { priorities: [{ prefix: "p1", color: "blue" }, START.priorities[1]] });
	});

	it("takes a light preset's shade in the light theme as that preset", async () => {
		document.body.className = "theme-light";
		await open();
		const code = levelRows()[0].querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		expect(code.value).toBe("FF3B30");
		type(code, "007AFF");
		await writes(() => code.dispatchEvent(new Event("blur")), { priorities: [{ prefix: "p1", color: "blue" }, START.priorities[1]] });
	});

	it("draws the codes again in the new theme's shades when the theme changes while the tab is open", async () => {
		document.body.className = "theme-light";
		await open();
		const code = () => levelRows()[0].querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		expect(code().value).toBe("FF3B30");
		document.body.className = "theme-dark";
		workspace.trigger("css-change");
		expect(code().value).toBe("FF453A");
		document.body.className = "theme-light";
		workspace.trigger("css-change");
		expect(code().value).toBe("FF3B30");
	});

	it("keeps a field being typed in when Obsidian's css changes without a new theme, and stops listening once hidden", async () => {
		const field = levelRows()[0].querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		workspace.trigger("css-change");
		expect(levelRows()[0].querySelector(".tc-level-hex-input")).toBe(field);
		tab.hide();
		expect(workspace.listening).toBe(0);
	});

	it("writes nothing for a wrong code or the same colour, and puts the code back", async () => {
		const code = levelRows()[0].querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		await rejects(() => {
			type(code, "xyz");
			code.dispatchEvent(new Event("blur"));
		});
		expect(code.value).toBe("FF453A");
		await rejects(() => {
			type(code, "ff453a");
			code.dispatchEvent(new Event("blur"));
		});
	});

	it("recolours by the picker when it closes, not while it moves", async () => {
		const picker = levelRows()[0].querySelector<HTMLInputElement>(".tc-swatch-well-input")!;
		expect(picker.value).toBe("#ff453a");
		type(picker, "#123456");
		await settled();
		expect(disk.saves).toBe(0);
		await writes(() => picker.dispatchEvent(new Event("change")), { priorities: [{ prefix: "p1", color: "#123456" }, START.priorities[1]] });
	});
});

describe("the settings tab: the labels", () => {
	const LABELED: FileSettings = { ...START, labels: [{ name: "focus", color: "red", titlePrefix: "" }, { name: "skip", color: "clear", titlePrefix: "" }] };
	const withLabels = (labels: FileSettings["labels"]) => JSON.stringify({ ...LABELED, labels }, null, 2);
	const labelRows = () => levelRows().filter((row) => row.querySelector(".tc-label-name"));
	const circles = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>(".tc-swatches > button")].map((b) => b.dataset.priority ?? b.getAttribute("aria-label"));

	beforeEach(async () => {
		await open(LABELED);
	});

	it("offers a label the six colours and No colour after them, and a level the six alone", () => {
		expect(circles(labelRows()[0])).toEqual([...PRIORITY_COLORS, "No colour"]);
		const level = levelRows().find((row) => row.querySelector(".tc-level-prefix"))!;
		expect(circles(level)).toEqual([...PRIORITY_COLORS]);
	});

	it("draws No colour as a circle of its own, untinted, ringed when the label has it", () => {
		const [focus, skip] = labelRows();
		const clear = (row: HTMLElement) => row.querySelector<HTMLElement>("button[aria-label='No colour']")!;
		expect(clear(focus).className).toContain("tc-swatch-clear");
		expect(clear(focus).dataset.priority).toBeUndefined();
		expect(clear(focus).className).not.toContain("is-on");
		expect(clear(skip).className).toContain("is-on");
		expect(skip.querySelectorAll(".tc-swatches .is-on")).toHaveLength(1);
	});

	it("shows a label of no colour as a plain card with no code", () => {
		const skip = labelRows()[1];
		expect(skip.querySelector<HTMLElement>(".tc-level-preview")!.dataset.priority).toBeUndefined();
		expect(skip.querySelector<HTMLInputElement>(".tc-level-hex-input")!.value).toBe("");
		expect(skip.querySelector(".tc-swatch-well")!.className).not.toContain("is-on");
		expect(labelRows()[0].querySelector<HTMLElement>(".tc-level-preview")!.dataset.priority).toBe("red");
	});

	it("takes the colour off by No colour, and gives it back by a circle", async () => {
		labelRows()[0].querySelector<HTMLElement>("button[aria-label='No colour']")!.click();
		await settled();
		expect(disk.text).toBe(withLabels([{ name: "focus", color: "clear", titlePrefix: "" }, LABELED.labels[1]]));
		expect(labelRows()[0].querySelector<HTMLElement>(".tc-level-preview")!.dataset.priority).toBeUndefined();
		labelRows()[1].querySelector<HTMLElement>("button[data-priority='blue']")!.click();
		await settled();
		expect(disk.text).toBe(withLabels([{ name: "focus", color: "clear", titlePrefix: "" }, { name: "skip", color: "blue", titlePrefix: "" }]));
		expect(labelRows()[1].querySelector<HTMLElement>(".tc-level-preview")!.dataset.priority).toBe("blue");
	});

	it("gives a label a Prefix field before its name, saved as typed, and a level none", async () => {
		const prefix = (row: HTMLElement) => row.querySelector<HTMLInputElement>("input[aria-label='Prefix']");
		const focus = labelRows()[0];
		const fields = [...focus.querySelectorAll<HTMLInputElement>("input[type='text']")];
		expect(fields.indexOf(prefix(focus)!)).toBe(fields.indexOf(focus.querySelector<HTMLInputElement>(".tc-label-name")!) - 1);
		expect(prefix(focus)!.value).toBe("");
		expect(prefix(focus)!.placeholder).toBe("Prefix");
		expect(prefix(levelRows().find((row) => row.querySelector(".tc-level-prefix"))!)).toBeNull();
		await writes(() => type(prefix(focus)!, "🔥 "), { labels: [{ ...LABELED.labels[0], titlePrefix: "🔥 " }, LABELED.labels[1]] });
	});

	it("previews a code typed for a label of no colour, and puts the plain card back when it does not read", async () => {
		const skip = labelRows()[1];
		const code = skip.querySelector<HTMLInputElement>(".tc-level-hex-input")!;
		const preview = skip.querySelector<HTMLElement>(".tc-level-preview")!;
		type(code, "0a84ff");
		expect(preview.dataset.priority).toBe("blue");
		type(code, "xyz");
		code.dispatchEvent(new Event("blur"));
		await settled();
		expect(disk.saves).toBe(0);
		expect(preview.dataset.priority).toBeUndefined();
		expect(code.value).toBe("");
	});
});

describe("the settings tab: the sections", () => {
	it("renames a preset trimmed", async () => {
		const name = presetRows()[1].querySelector<HTMLInputElement>(".tc-preset-name")!;
		await writes(() => type(name, " Noon "), { groups: { ...START.groups, presets: ["Morning", "Noon", "Evening"] } });
		expect(presetRows()[1].querySelector(".tc-preset-name")).toBe(name);
	});

	it("adds an empty preset and removes one, drawing the rows anew", async () => {
		await writes(() => press("Add preset"), { groups: { ...START.groups, presets: ["Morning", "Afternoon", "Evening", ""] } });
		expect(presetRows()).toHaveLength(4);
		await writes(() => presetRows()[0].querySelector<HTMLElement>("[aria-label='Delete preset']")!.click(), { groups: { ...START.groups, presets: ["Afternoon", "Evening", ""] } });
		expect(presetRows()).toHaveLength(3);
	});

	it("moves a level by its grip", async () => {
		await dragDown(levelRows(), 1);
		await writes(() => undefined, { priorities: [START.priorities[1], START.priorities[0]] });
		expect(levelRows().map((row) => row.querySelector<HTMLInputElement>(".tc-level-prefix")!.value)).toEqual(["p2", "p1"]);
		await writes(() => type(levelRows()[0].querySelector<HTMLInputElement>(".tc-level-prefix")!, "p9"), { priorities: [{ ...START.priorities[1], prefix: "p9" }, START.priorities[0]] });
	});

	it("moves a preset by its grip", async () => {
		await dragDown(presetRows(), 2);
		await writes(() => undefined, { groups: { ...START.groups, presets: ["Afternoon", "Evening", "Morning"] } });
		expect(presetRows().map((row) => row.querySelector<HTMLInputElement>(".tc-preset-name")!.value)).toEqual(["Afternoon", "Evening", "Morning"]);
	});

	it("writes No section's name, a blank one as the default", async () => {
		await writes(() => type(input("No section"), " Loose "), { groups: { ...START.groups, ungrouped: "Loose" } });
		await writes(() => type(input("No section"), "   "), { groups: { ...START.groups, ungrouped: "No section" } });
	});
});

describe("the settings tab: the cards and the timeline", () => {
	/** Max, 2026-11-28: the card's size and the long press are the design's, not settings. */
	it("offers no card size and no long press delay", async () => {
		await open();
		for (const name of ["Card height", "Gap between cards"]) expect(rows(name)).toHaveLength(0);
		page("Day and timeline");
		expect(rows("Scroll to hour")).toHaveLength(1);
		expect(rows("Long press delay")).toHaveLength(0);
	});

	it("writes a count of zero or more, and nothing for anything else", async () => {
		const pages = { "Scroll to hour": "Day and timeline", "Stale after": "Calendars" } as const;
		const opened = async (label: keyof typeof pages) => {
			await open();
			page(pages[label]);
		};
		for (const label of Object.keys(pages) as (keyof typeof pages)[]) {
			await opened(label);
			for (const bad of ["", "  ", "-1", "abc", "Infinity", "1,5"]) await rejects(() => type(input(label), bad));
		}
		await opened("Scroll to hour");
		await writes(() => type(input("Scroll to hour"), "0"), { scrollToHour: 0 });
		await opened("Stale after");
		await writes(() => type(input("Stale after"), "2.5"), { staleAfterMinutes: 2.5 });
		await opened("Stale after");
		await writes(() => type(input("Stale after"), "1e3"), { staleAfterMinutes: 1000 });
	});

	it("shows «Trackpad through macOS» where the Mac has the switch, and turns it as toggled; nowhere else", async () => {
		page("Day and timeline");
		expect(rows("Trackpad through macOS")).toHaveLength(0);
		const turned: boolean[] = [];
		await open(START, loggedOut, { on: true, set: (on) => void turned.push(on) });
		page("Day and timeline");
		const toggle = rows("Trackpad through macOS")[0].querySelector<HTMLInputElement>("input[type=checkbox]")!;
		expect(toggle.checked).toBe(true);
		toggle.click();
		expect(turned).toEqual([false]);
	});

	it("writes the hour the day starts at as the dropdown chose it", async () => {
		page("Day and timeline");
		expect(input("Day starts at").value).toBe("5");
		await writes(() => type(input("Day starts at"), "0", "change"), { dayStartHour: 0 });
		await writes(() => type(input("Day starts at"), "23", "change"), { dayStartHour: 23 });
	});

	it("writes zoom levels that read, the old text with steps too, and nothing for the rest", async () => {
		page("Day and timeline");
		expect(input("Zoom levels").value).toBe("28, 56, 112, 224");
		for (const bad of ["", "28, x", "0", "28:", "28,,56"]) {
			await open();
			page("Day and timeline");
			await rejects(() => type(input("Zoom levels"), bad));
		}
		await open();
		page("Day and timeline");
		await writes(() => type(input("Zoom levels"), " 40 , 80"), { zoomLevels: [{ hourPx: 40 }, { hourPx: 80 }] });
		await writes(() => type(input("Zoom levels"), "28:60, 56:30"), { zoomLevels: [{ hourPx: 28 }, { hourPx: 56 }] });
	});
});

describe("the settings tab: the calendar sources", () => {
	beforeEach(() => {
		page("Calendars");
	});

	it("writes Google's client id and keeps the secret and the token", async () => {
		expect(input("Client id").value).toBe("id");
		await writes(() => type(input("Client id"), " other "), { google: { ...START.google, clientId: " other " } });
	});

	it("shows the saved secret in a password field and writes what is typed, keeping the token", async () => {
		const secret = input("Client secret");
		expect(secret.type).toBe("password");
		expect(secret.value).toBe("secret");
		await writes(() => type(secret, "secret2"), { google: { ...START.google, clientSecret: "secret2" } });
	});

	it("writes the refresh interval as a count", async () => {
		await rejects(() => type(input("Refresh interval"), "-5"));
		await writes(() => type(input("Refresh interval"), "0"), { google: { ...START.google, refreshSeconds: 0 } });
	});

	it("writes the work calendar's path as typed", async () => {
		await writes(() => type(input("File path"), "cal.json"), { workCalendarFile: "cal.json" });
	});

	it("no longer asks for titles to take from the work file", () => {
		expect(rows("Calendar titles")).toEqual([]);
	});
});

describe("the settings tab: the calendars shown", () => {
	it("lists every known calendar under its account on the Calendars page, with a toggle that hides it", async () => {
		calendars.list = [
			{ account: "max@gmail.com", title: "Personal", accountName: "max@gmail.com", name: "Personal", color: null, shown: true },
			{ account: "max@company.ru", title: "Календарь", accountName: "max@company.ru", name: "Календарь", color: null, shown: false },
		];
		await open();
		await settled();
		expect(rows("Personal")).toHaveLength(0);
		page("Calendars");
		await settled();
		expect(rows("Calendars shown")).toHaveLength(1);
		expect(rows("max@gmail.com")).toHaveLength(1);
		expect(rows("max@company.ru")).toHaveLength(1);
		const personal = rows("Personal")[0].querySelector<HTMLInputElement>("input[type=checkbox]")!;
		expect(personal.checked).toBe(true);
		expect(rows("Календарь")[0].querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(false);
		personal.checked = false;
		personal.dispatchEvent(new Event("change"));
		await settled();
		expect(calendars.asked).toEqual([["max@gmail.com", "Personal", false]]);
	});

	it("lists each calendar by its name under its account's name, as the service names them", async () => {
		calendars.list = [{ account: "", title: "iPhone · Календарь", accountName: "iPhone", name: "Календарь", color: null, shown: true }];
		await open();
		page("Calendars");
		await settled();
		expect(rows("iPhone")).toHaveLength(1);
		expect(rows("Календарь")).toHaveLength(1);
	});

	it("lays the calendars out as rows of the page, so the next heading keeps its space", async () => {
		calendars.list = [{ account: "max@company.ru", title: "Календарь", accountName: "max@company.ru", name: "Календарь", color: null, shown: true }];
		await open();
		page("Calendars");
		await settled();
		expect(rows("Календарь")[0].parentElement).toBe(rows("Google Calendar")[0].parentElement);
		expect(rows("Calendars shown")[0].nextElementSibling).toBe(rows("max@company.ru")[0]);
		expect(rows("Календарь")[0].nextElementSibling).toBe(rows("Google Calendar")[0]);
	});

	it("shows the calendars whether or not Google is logged in", async () => {
		calendars.list = [{ account: "max@company.ru", title: "Календарь", accountName: "max@company.ru", name: "Календарь", color: null, shown: true }];
		await open();
		page("Calendars");
		await settled();
		expect(rows("Календарь")).toHaveLength(1);
	});
});

describe("the settings tab: the order", () => {
	function headings(root: HTMLElement): (string | null)[] {
		return [...root.querySelectorAll(".setting-item-heading > .setting-item-info > .setting-item-name")].map((name) => name.textContent);
	}

	it("puts what is changed often first and the set-up-once part on pages under More", () => {
		expect(headings(tab.containerEl)).toEqual(["Priorities", "Labels", "Sections", "More"]);
		for (const name of ["Calendars", "Day and timeline", "Tasks file"]) expect(rows(name)).toHaveLength(1);
		for (const name of ["Account", "Client id", "Day starts at", "Scroll to hour", "Due date marker", "Zoom levels", "Stale after"]) expect(rows(name)).toHaveLength(0);
	});

	it("opens a page over the tab with its title, and draws the tab anew once it closes", async () => {
		const opened = page("Tasks file");
		expect(opened.querySelector(".modal-title")!.textContent).toBe("Tasks file");
		await writes(() => type(input("File path"), "Other.md"), { tasksFile: "Other.md" });
		expect(rows("Tasks file")[0].querySelector(".setting-item-description")!.textContent).toBe(START.tasksFile);
		opened.querySelector<HTMLElement>(".modal-content")!.parentElement!.remove();
		expect(rows("Client id")).toHaveLength(0);
	});

	it("closes the page shown when the settings close, and when the plugin unloads", () => {
		page("Day and timeline");
		expect(document.querySelectorAll(".modal")).toHaveLength(1);
		tab.hide();
		expect(document.querySelectorAll(".modal")).toHaveLength(0);
		page("Tasks file");
		tab.closePage();
		expect(document.querySelectorAll(".modal")).toHaveLength(0);
	});

	it("shows one page at a time", () => {
		page("Day and timeline");
		page("Tasks file");
		expect([...document.querySelectorAll(".modal-title")].map((title) => title.textContent)).toEqual(["Tasks file"]);
	});

	it("draws the Calendars page anew on logging out", async () => {
		let loggedIn = true;
		const google: GoogleAccount = {
			...loggedOut,
			isLoggedIn: () => loggedIn,
			logout: async () => {
				loggedIn = false;
			},
		};
		await open(START, google);
		page("Calendars");
		await settled();
		expect(rows("Account")[0].querySelector(".setting-item-description")!.textContent).toContain("Logged in");
		rows("Account")[0].querySelector<HTMLElement>("button")!.click();
		await settled();
		expect(rows("Account")[0].querySelector(".setting-item-description")!.textContent).toContain("Not logged in");
	});

	it("tells where to set the OAuth client up while there is none", async () => {
		const description = () => rows("Account")[0].querySelector(".setting-item-description")!.textContent;
		page("Calendars");
		expect(description()).toContain("Opens the browser");
		await open({ ...START, google: { ...START.google, clientId: "" } });
		page("Calendars");
		expect(description()).toContain("client id and secret below");
	});
});
