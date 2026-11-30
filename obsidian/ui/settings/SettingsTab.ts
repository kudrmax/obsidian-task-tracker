import { ExtraButtonComponent, Notice, Plugin, PluginSettingTab, Setting, setIcon, TextComponent, type App, type EventRef } from "obsidian";
import { type AssistantService, type CalendarService, type CountField, type GoogleAccount, isPresetColor, type LabelColor, type LabelPaint, labelTitle, type Marker, prefixedTitle, PRIORITY_COLORS, type PresetColor, type PriorityColor, type SectionNames, type SettingsForm, type SettingsService, type Theme, type WorkCalendarSetup } from "../../../core/application/contracts";
import { inkOf, showPriorityColors, tintOf } from "../paint/priorityColors";
import { Swatch } from "./Swatch";
import { el } from "./dom";
import { mountSortableRows } from "../engine/drag/SortableRows";
import { DURATION, tokenMs } from "../shared/design";
import { SettingsPage } from "./SettingsPage";
import { RenameModal } from "./RenameModal";
import { AssistantSettingsPage } from "./AssistantPage";

export interface SettingsTabDeps {
	readonly settings: SettingsService;
	readonly google: GoogleAccount;
	readonly work: WorkCalendarSetup;
	readonly calendars: Pick<CalendarService, "known" | "setShown">;
	readonly assistant: AssistantService;
	/** «Trackpad through macOS», this Mac's switch: null where there is none (the phone, Windows, Linux). */
	readonly trackpad: { readonly on: boolean; set(on: boolean): void } | null;
}


/** Each line marker's name and description on the tab; which markers and in what order is the form's. */
const MARKERS: Readonly<Record<Marker, readonly [string, string]>> = {
	dueDateMarker: ["Due date marker", "Precedes the due date on a task line."],
	slotMarker: ["Slot marker", "Precedes the time slot on a task line."],
	alarmSlotMarker: ["Alarm marker", "Precedes the time slot of a task that rings as an alarm on the phone."],
	liveSlotMarker: ["Live Activity marker", "Precedes the time slot of a task the phone shows as a Live Activity on the lock screen."],
	silentSlotMarker: ["No-reminder marker", "Precedes the time slot of a task the phone does not remind of."],
	repeatMarker: ["Repeat marker", "Precedes the repeat rule on a task line."],
	collapsedMarker: ["Collapsed marker", "Marks a task whose subtasks are hidden."],
};

const PAINT_NAMES: Readonly<Record<LabelPaint, string>> = { stripes: "Stripes", blend: "Blend" };

/**
 * What a group of colour rows edits: the priorities or the labels, each by its index in the settings. `C` is the colours
 * the group has: a level's always paints, a label's may be none.
 */
interface ColourRows<C extends LabelColor> {
	readonly rows: readonly { readonly name: string; readonly color: C }[];
	/** The circles the row offers, in order, as the form gives them. */
	readonly swatches: readonly C[];
	readonly nameClass: string;
	rename(index: number, name: string): Promise<void>;
	/**
	 * A label's name changes only in a window of its own, opened by its Rename button or a tap on the name, since it renames the tasks' tags too
	 * (`SettingsService.renameLabel`); why a name is refused. A level's is typed in its field.
	 */
	readonly renamedByButton?: { refused(index: number, name: string): string | null };
	recolour(index: number, color: C | PriorityColor): Promise<void>;
	/** A code typed for its colour and left: the colour to write, null for none (`SettingsService.typedColour`). */
	typed(index: number, text: string): PriorityColor | null;
	remove(index: number): Promise<void>;
	move(from: number, to: number): Promise<void>;
	/** The colour being picked, on the screen and in the menus, before it is saved. */
	preview(index: number, color: C | PriorityColor): void;
	readonly deleteTooltip: string;
	/** A label's prefix, its own field before the name, saved as typed (`SettingsService.setLabelPrefix`); a level has none. */
	readonly prefix?: {
		value(index: number): string;
		set(index: number, prefix: string): Promise<void>;
		/** The preview card's title with `prefix` before it, as a card shows it. */
		shown(index: number, prefix: string, title: string): string;
	};
}

/** The task a colour row's preview card shows. */
const PREVIEW_TITLE = "Call mom";

/** Each section's name on the tab; which sections and in what order is the form's. */
const SECTION_LABELS: Readonly<Record<keyof SectionNames, string>> = {
	inbox: "Inbox",
	now: "Now",
	soon: "Soon",
	soonFar: "This month",
	soonNear: "This week",
	backlog: "Backlog",
	done: "Done",
};

export class TaskCalendarSettingsTab extends PluginSettingTab {
	/** The page a row opened, while it shows: it goes with the settings, never outliving them. */
	private page: SettingsPage | null = null;
	/** The theme the colour rows were drawn in: their circles and codes are that theme's shades. */
	private drawnTheme: Theme | null = null;
	private themeWatch: EventRef | null = null;
	/** The reorderable lists drawn now, each taken off when the tab is drawn anew or closes. */
	private readonly sortables: (() => void)[] = [];

	constructor(
		app: App,
		plugin: Plugin,
		private readonly deps: SettingsTabDeps,
	) {
		super(app, plugin);
	}

	override display(): void {
		const { containerEl } = this;
		this.takeOffSortables();
		containerEl.empty();
		this.drawnTheme = this.theme;
		this.themeWatch ??= this.app.workspace.on("css-change", () => {
			if (this.drawnTheme !== null && this.drawnTheme !== this.theme) this.display();
		});
		this.prioritiesGroup(containerEl);
		this.labelsGroup(containerEl);
		this.sectionsGroup(containerEl);
		this.moreGroup(containerEl);
	}

	private get settings(): SettingsForm {
		return this.deps.settings.form();
	}

	private get service(): SettingsService {
		return this.deps.settings;
	}

	/** The set-up-once part, each on a page of its own behind a row. */
	private moreGroup(el: HTMLElement): void {
		new Setting(el).setName("More").setHeading();
		this.pageRow(el, "Calendars", "Which calendars show, the Google account, the work calendar from the iPhone.", (page, redraw) => this.calendarsPage(page, redraw));
		this.pageRow(el, "Day and timeline", "When a day starts, the hour a day opens at, long press, zoom levels, the trackpad.", (page) => this.dayPage(page));
		this.pageRow(el, "Tasks file", this.settings.tasksFile, (page, redraw) => this.tasksFilePage(page, redraw));
		this.pageRow(el, "Assistant", "The model the assistant asks, how long it waits, each button's prompt.", (page, redraw) => void new AssistantSettingsPage(this.deps.assistant, redraw).build(page));
	}

	private pageRow(el: HTMLElement, name: string, desc: string, build: (page: HTMLElement, redraw: () => void) => void): void {
		const row = new Setting(el)
			.setName(name)
			.setDesc(desc)
			.addExtraButton((b) => b.setIcon("chevron-right"));
		row.settingEl.addClass("tc-settings-link", "mod-navigable");
		row.settingEl.addEventListener("click", () => this.openPage(name, build));
	}

	private openPage(name: string, build: (page: HTMLElement, redraw: () => void) => void): void {
		this.closePage();
		const page = new SettingsPage(this.app, name, build, () => {
			if (this.page === page) this.page = null;
			this.display();
		});
		this.page = page;
		page.open();
	}

	/** The settings closed: the page shown over them closes too. */
	override hide(): void {
		this.closePage();
		this.takeOffSortables();
		if (this.themeWatch) this.app.workspace.offref(this.themeWatch);
		this.themeWatch = null;
		this.drawnTheme = null;
		super.hide();
	}

	private takeOffSortables(): void {
		for (const off of this.sortables.splice(0)) off();
	}

	/**
	 * Rows put in order by their grips on the engine's one drag owner (F300, Decision 172): `fill` draws a row's content
	 * after its grip, its place in the list read when asked, so a move draws nothing anew.
	 */
	private sortableRows(rows: HTMLElement, count: number, rowClass: string, fill: (row: HTMLElement, at: () => number) => void, move: (from: number, to: number) => Promise<void>): void {
		this.sortables.push(
			mountSortableRows(rows, {
				count,
				rowClass,
				gripLabel: "Drag to reorder",
				glide: { duration: tokenMs(rows, DURATION.snap), easing: "var(--tc-ease-out)" },
				fill: (row, grip, at) => {
					setIcon(grip, "menu");
					fill(row, at);
				},
				move: (from, to) => void move(from, to),
			}),
		);
	}

	/** Closes the page shown, if any: with the settings, and when the plugin unloads. */
	closePage(): void {
		const page = this.page;
		this.page = null;
		page?.close();
	}

	private tasksFilePage(el: HTMLElement, redraw: () => void): void {
		this.text(el, "File path", "Markdown file with the task sections.", this.settings.tasksFile, (path) => this.service.setTasksFile(path));
		new Setting(el).setName("Section headings").setDesc("Heading text after ##. Each name is the column's name on the screen too.").setHeading();
		for (const key of this.settings.sectionOrder) this.sectionName(el, key, "");
		new Setting(el)
			.setName("Split Soon")
			.setDesc("Soon as two columns side by side, each a ### heading under Soon's ##: the far part on the left, the near one on the right.")
			.addToggle((t) => t.setValue(this.settings.soonSplit).onChange((on) => void this.service.setSoonSplit(on).then(redraw)));
		if (this.settings.soonSplit) {
			for (const key of this.settings.soonPartOrder) this.sectionName(el, key, "Heading text after ###. The part's heading in the file is renamed with it.");
		}
		new Setting(el).setName("Line markers").setDesc("Lines written with an old marker are no longer read: change them in the file by hand.").setHeading();
		for (const marker of this.settings.markerOrder) {
			const [name, desc] = MARKERS[marker];
			this.text(el, name, desc, this.settings.markers[marker], (text) => this.service.setMarker(marker, text));
		}
		this.text(el, "Label tag", "The tag's part before the slash: a task tagged #label/<name> has the label of that name. One word.", this.settings.labelTag, (tag) => this.service.setLabelTag(tag));
	}

	/** The priorities' rows; see `colourRows`. */
	private prioritiesGroup(group: HTMLElement): void {
		new Setting(group).setName("Priorities").setHeading();
		const levels = this.settings.priorities;
		this.colourRows(group, {
			rows: levels.map((level) => ({ name: level.prefix, color: level.color })),
			swatches: this.settings.levelSwatches,
			nameClass: "tc-level-prefix",
			rename: (index, name) => this.service.renameLevel(index, name),
			recolour: (index, color) => this.service.recolourLevel(index, color),
			typed: (index, text) => this.service.typedColour("level", index, text, this.shades),
			remove: (index) => this.service.removeLevel(index),
			move: (from, to) => this.service.moveLevel(from, to),
			preview: (index, color) => showPriorityColors(this.settings.priorities.map((level, i) => (i === index ? { ...level, color } : level)), this.settings.labels),
			deleteTooltip: "Delete level",
		});
		new Setting(group)
			.setDesc("A task whose text starts with the prefix gets its colour. Pick one of the six, open the last circle to choose any colour, or type its code. Drag a level by its grip: levels show in this order in the task menu and in the bar shown while a task is typed.")
			.addButton((b) => b.setButtonText("Add priority").onClick(() => void this.redrawn(this.service.addLevel())));
	}

	/** The labels' rows, as the priorities', the name shown with spaces; how a card of several is painted. */
	private labelsGroup(group: HTMLElement): void {
		new Setting(group).setName("Labels").setHeading();
		const labels = this.settings.labels;
		this.colourRows(group, {
			rows: labels.map((label) => ({ name: labelTitle(label.name), color: label.color })),
			swatches: this.settings.labelSwatches,
			nameClass: "tc-label-name",
			rename: (index, name) => this.service.renameLabel(index, name),
			recolour: (index, color) => this.service.recolourLabel(index, color),
			typed: (index, text) => this.service.typedColour("label", index, text, this.shades),
			remove: (index) => this.service.removeLabel(index),
			move: (from, to) => this.service.moveLabel(from, to),
			preview: (index, color) => showPriorityColors(this.settings.priorities, this.settings.labels.map((label, i) => (i === index ? { ...label, color } : label))),
			deleteTooltip: "Delete label",
			renamedByButton: { refused: (index, name) => this.service.refusedLabelName(index, name) },
			prefix: {
				value: (index) => labels[index].titlePrefix,
				set: (index, prefix) => this.service.setLabelPrefix(index, prefix),
				shown: (index, prefix, title) => prefixedTitle([{ ...labels[index], titlePrefix: prefix }], title),
			},
		});
		new Setting(group)
			.setDesc(`A task tagged #${this.settings.labelTag}/<name> gets the label: the tag's underscores show as spaces. A task may have several labels, or a priority, not both. Labels show in this order in the task menu and on a card. A label of No colour leaves the card as it is. A prefix, such as 🔥, shows before the title of a task with the label, as if typed there; it is not written to the file.`)
			.addButton((b) => b.setButtonText("Add label").onClick(() => void this.redrawn(this.service.addLabel())));
		new Setting(group)
			.setName("Several labels")
			.setDesc("How a card of several labels is painted.")
			.addDropdown((d) => {
				for (const paint of this.settings.labelPaints) d.addOption(paint, PAINT_NAMES[paint]);
				d.setValue(this.settings.labelPaint).onChange((value) => void this.service.setLabelPaint(value as LabelPaint));
			});
	}

	/**
	 * A row per level or label: its name, the colours the form offers and the circle that picks any other, the chosen one
	 * ringed, the colour's code, a card in that colour, a bin. The circles are drawn in the shade a card takes, so the colour
	 * here is the colour on the screen. A label's No colour is an empty circle struck through; chosen, the card is a plain
	 * one and the code is empty.
	 */
	private colourRows<C extends LabelColor>(group: HTMLElement, spec: ColourRows<C>): void {
		const rows = group.createDiv(spec.prefix ? "tc-level-rows tc-label-rows" : "tc-level-rows");
		wrapWhenNarrow(rows);
		this.sortableRows(rows, spec.rows.length, "setting-item tc-level-row", (row, at) => {
			const level = spec.rows[at()];
			let previewTitle: HTMLElement | null = null;
			const showTitle = (prefix: string) => {
				if (previewTitle) previewTitle.textContent = spec.prefix ? spec.prefix.shown(at(), prefix, PREVIEW_TITLE) : PREVIEW_TITLE;
			};
			if (spec.prefix) {
				const prefix = spec.prefix;
				const field = new TextComponent(row).setPlaceholder("Prefix").setValue(prefix.value(at())).onChange((value) => {
					showTitle(value);
					void prefix.set(at(), value);
				});
				field.inputEl.addClass("tc-label-prefix");
				field.inputEl.setAttribute("aria-label", "Prefix");
			}
			const name = new TextComponent(row).setValue(level.name);
			name.inputEl.addClass(spec.nameClass);
			const byButton = spec.renamedByButton;
			if (byButton) {
				const ask = () =>
					new RenameModal(this.app, {
						title: "Rename label",
						name: level.name,
						refused: (typed) => byButton.refused(at(), typed),
						rename: (typed) => this.redrawn(spec.rename(at(), typed)),
					}).open();
				name.inputEl.readOnly = true;
				name.inputEl.addEventListener("click", ask);
				new ExtraButtonComponent(row).setIcon("pencil").setTooltip("Rename label").onClick(ask).extraSettingsEl.addClass("tc-label-rename");
			} else name.onChange((value) => void spec.rename(at(), value));
			const swatches = row.createDiv("tc-swatches");
			for (const color of spec.swatches) {
				const tint = tintOf(color);
				const swatch = new Swatch(swatches, {
					label: tint ?? "No colour",
					cls: tint ? undefined : "tc-swatch-clear",
					onPress: () => void this.redrawn(spec.recolour(at(), color)),
				});
				if (tint) swatch.el.dataset.priority = tint;
				swatch.setOn(color === level.color);
			}
			const chosen = tintOf(level.color);
			const custom = chosen !== undefined && !isPresetColor(chosen);
			const well = el(swatches, "div", "tc-swatch-well");
			if (custom) well.dataset.priority = chosen;
			well.toggleClass("is-on", custom);
			el(well, "span", "tc-swatch-well-inner");
			const picker = well.createEl("input", { cls: "tc-swatch-well-input", type: "color", attr: { "aria-label": "Any colour" } });
			if (chosen) picker.value = inkOf(chosen, this.theme).toLowerCase();
			const hex = el(row, "div", "tc-level-hex");
			el(hex, "span", "tc-level-hex-mark", "#");
			const code = new TextComponent(hex);
			code.inputEl.addClass("tc-level-hex-input");
			code.inputEl.setAttribute("aria-label", "Colour code");
			const preview = el(row, "div", "tc-level-preview");
			el(preview, "span", "tc-progress-dot");
			previewTitle = el(preview, "span", "tc-level-preview-title", PREVIEW_TITLE);
			showTitle(spec.prefix ? spec.prefix.value(at()) : "");
			el(preview, "span", "tc-level-preview-time", "10:00");
			new ExtraButtonComponent(row).setIcon("trash-2").setTooltip(spec.deleteTooltip).onClick(() => void this.redrawn(spec.remove(at())));
			const paint = (color: C | PriorityColor) => {
				const tint = tintOf(color);
				if (tint) preview.dataset.priority = tint;
				else delete preview.dataset.priority;
			};
			const codeOf = (color: C | PriorityColor) => {
				const tint = tintOf(color);
				return tint ? inkOf(tint, this.theme).slice(1) : "";
			};
			paint(level.color);
			code.setValue(codeOf(level.color));
			const show = (color: C | PriorityColor, withCode?: TextComponent) => {
				spec.preview(at(), color);
				paint(color);
				withCode?.setValue(codeOf(color));
			};
			picker.addEventListener("input", () => {
				const color = this.colorOf(picker.value);
				if (color) show(color, code);
			});
			picker.addEventListener("change", () => {
				const color = this.colorOf(picker.value);
				if (color) void this.redrawn(spec.recolour(at(), color));
			});
			code.onChange((value) => {
				const color = this.colorOf(value);
				if (color) show(color);
			});
			code.inputEl.addEventListener("blur", () => {
				const color = spec.typed(at(), code.getValue());
				if (color) void this.redrawn(spec.recolour(at(), color));
				else show(level.color, code);
			});
			code.inputEl.addEventListener("keydown", (e) => {
				if (e.key === "Enter") code.inputEl.blur();
			});
		}, (from, to) => spec.move(from, to));
	}

	private get theme(): Theme {
		return document.body.hasClass("theme-light") ? "light" : "dark";
	}

	/** A code read as a level's colour by the shades the presets take in this theme. */
	private colorOf(text: string): PriorityColor | null {
		return this.service.colourOf(text, this.shades);
	}

	/** The shade each preset takes in this theme. */
	private get shades(): Record<PresetColor, string> {
		return Object.fromEntries(PRIORITY_COLORS.map((preset) => [preset, inkOf(preset, this.theme)])) as Record<PresetColor, string>;
	}

	/** The `###` sections inside a list: the presets the zones offer while a task is dragged, and the name of the tasks outside any. */
	private sectionsGroup(el: HTMLElement): void {
		new Setting(el).setName("Sections").setHeading();
		const rows = el.createDiv("tc-preset-rows");
		const presets = this.settings.presets;
		this.sortableRows(rows, presets.length, "setting-item tc-level-row tc-preset-row", (row, at) => {
			const field = new TextComponent(row).setValue(presets[at()]).onChange((value) => void this.service.renamePreset(at(), value));
			field.inputEl.addClass("tc-preset-name");
			new ExtraButtonComponent(row).setIcon("trash-2").setTooltip("Delete preset").onClick(() => void this.redrawn(this.service.removePreset(at())));
		}, (from, to) => this.service.movePreset(from, to));
		new Setting(el)
			.setDesc("While a task is dragged, presets the list doesn’t have yet show under it as places to drop, in this order.")
			.addButton((b) => b.setButtonText("Add preset").onClick(() => void this.redrawn(this.service.addPreset())));
		this.text(el, "No section", "The heading over tasks outside any section, shown once a list has sections.", this.settings.ungrouped, (name) => this.service.setUngrouped(name));
	}

	/** A change that adds, drops or reorders rows: once written, the rows are drawn anew. */
	private async redrawn(change: Promise<void>): Promise<void> {
		await change;
		this.display();
	}

	private dayPage(el: HTMLElement): void {
		new Setting(el)
			.setName("Day starts at")
			.setDesc("Before this hour it is still the day before: today, due dates and the timeline count from here.")
			.addDropdown((d) => {
				for (const { hour, label } of this.settings.dayStartChoices) d.addOption(String(hour), label);
				d.setValue(String(this.settings.dayStartHour)).onChange((value) => this.service.setDayStartHour(Number(value)));
			});
		this.count(el, "scrollToHour", "Scroll to hour", "Hour another day opens at.");
		new Setting(el)
			.setName("Zoom levels")
			.setDesc("Pixels per hour, like 28, 56, 112, 224: a pinch stops wherever the fingers lift, up to the largest. Zoomed out all the way, it shows the whole day instead of the smallest one. A drag snaps to 30 minutes at 28, 15 at 56, 5 from 112 on.")
			.addText((t) => t.setValue(this.settings.zoomLevels).onChange((text) => this.service.setZoomLevels(text)));
		const trackpad = this.deps.trackpad;
		if (trackpad)
			new Setting(el)
				.setName("Trackpad through macOS")
				.setDesc("Two fingers move the columns by macOS's own touch and lift. Off: the columns follow the trackpad by its scrolling alone. Takes effect the next time Obsidian opens.")
				.addToggle((t) => t.setValue(trackpad.on).onChange((on) => trackpad.set(on)));
	}

	/** Which calendars show first; the Google account and the client it needs; the work calendar; when a file counts as stale. */
	private calendarsPage(el: HTMLElement, redraw: () => void): void {
		void this.shownGroup(el.createDiv());
		new Setting(el).setName("Google Calendar").setHeading();
		this.loginRow(el, redraw);
		this.text(el, "Client id", "OAuth client of type Web application with the redirect URI from the README.", this.settings.googleClientId, (id) => this.service.setGoogleClientId(id));
		new Setting(el)
			.setName("Client secret")
			.addText((t) => {
				t.inputEl.type = "password";
				this.service.bindClientSecret({ setValue: (value) => t.setValue(value), onChange: (listener) => t.onChange(listener) });
			});
		this.count(el, "refreshSeconds", "Refresh interval", "Seconds between calendar fetches while the view is open; 0 turns the timer off. Coming back to Obsidian fetches at once.");
		this.workGroup(el);
		new Setting(el).setName("All sources").setHeading();
		this.count(el, "staleAfterMinutes", "Stale after", "Minutes before a calendar file gives way to the next source; with none fresh, the orange dot.");
	}

	private loginRow(el: HTMLElement, redraw: () => void): void {
		const loggedIn = this.deps.google.isLoggedIn();
		const row = new Setting(el).setName("Account");
		if (loggedIn) row.setDesc("Logged in. The token syncs to your other devices.");
		else if (!this.settings.googleClientReady) row.setDesc("Not logged in. Fill in the client id and secret below first.");
		else row.setDesc("Not logged in. Opens the browser; Google sends you back to Obsidian. The token syncs to your other devices.");
		row.addButton((b) =>
			b.setButtonText(loggedIn ? "Log out" : "Log in").onClick(async () => {
				try {
					if (loggedIn) await this.deps.google.logout();
					else await this.deps.google.login();
					redraw();
				} catch (e) {
					new Notice(`Google: ${e instanceof Error ? e.message : String(e)}`);
				}
			}),
		);
	}

	/**
	 * Every calendar the sources' files list, under its account: a calendar new to them is shown until switched off here.
	 * The rows take the place held for them on the page, unwrapped, so the page's next heading keeps its space.
	 */
	private async shownGroup(place: HTMLElement): Promise<void> {
		const calendars = await this.deps.calendars.known();
		const el = place.ownerDocument.createElement("div");
		if (calendars.length > 0) new Setting(el).setName("Calendars shown").setDesc("Which calendars the timeline and the iPhone's reminders show. A new calendar is shown.").setHeading();
		let heading: string | null = null;
		for (const calendar of calendars) {
			if (calendar.accountName !== heading) {
				heading = calendar.accountName;
				new Setting(el).setName(heading).setHeading();
			}
			new Setting(el).setName(calendar.name).addToggle((t) =>
				t.setValue(calendar.shown).onChange((shown) => this.deps.calendars.setShown(calendar.account, calendar.title, shown)),
			);
		}
		place.replaceWith(...el.children);
	}

	private workGroup(el: HTMLElement): void {
		new Setting(el).setName("Work calendar").setDesc("The iPhone's calendars, exported by Scriptable.").setHeading();
		this.text(el, "File path", "JSON written by the Scriptable export.", this.settings.workCalendarFile, (path) => this.service.setWorkCalendarFile(path));
		new Setting(el)
			.setName("Scriptable script")
			.setDesc("Paste once into a Scriptable script named Export Work Calendar. The export it runs comes with the plugin and updates with it.")
			.addButton((b) =>
				b.setButtonText("Copy").onClick(async () => {
					await navigator.clipboard.writeText(this.deps.work.scriptableLoader());
					new Notice("Scriptable script copied");
				}),
			);
	}

	private text(el: HTMLElement, name: string, desc: string, value: string, write: (value: string) => Promise<void>): void {
		new Setting(el)
			.setName(name)
			.setDesc(desc)
			.addText((t) => t.setValue(value).onChange(write));
	}

	/**
	 * A list's or a Soon part's name (spec 2026-11-30, Decisions 36, 37): written once typed (Enter or leaving the field),
	 * never at each key, so a name typed letter by letter never passes through another list's. A name the core refuses
	 * (`refusedSectionName`: blank, or another list's) writes nothing: its words stand under the field and the old name
	 * comes back in it.
	 */
	private sectionName(el: HTMLElement, key: keyof SectionNames, desc: string): void {
		const row = new Setting(el).setName(SECTION_LABELS[key]).setDesc(desc);
		const refusal = row.descEl.createDiv("mod-warning");
		row.addText((t) => {
			t.setValue(this.settings.sections[key]);
			/** The name as last committed here: Enter commits, and leaving the field after it commits nothing again. */
			let committed = t.getValue();
			const commit = () => {
				const name = t.getValue();
				if (name === committed) return;
				const refused = this.service.refusedSectionName(key, name);
				refusal.textContent = refused?.words ?? "";
				if (refused) return void t.setValue((committed = this.settings.sections[key]));
				committed = name;
				void this.service.setSection(key, name);
			};
			t.inputEl.addEventListener("input", () => (refusal.textContent = ""));
			t.inputEl.addEventListener("change", commit);
			t.inputEl.addEventListener("keydown", (event) => {
				if (event.key === "Enter" && !event.isComposing) commit();
			});
		});
	}

	/** A count typed as text: the service writes it when it reads as one. */
	private count(el: HTMLElement, field: CountField, name: string, desc: string): void {
		new Setting(el)
			.setName(name)
			.setDesc(desc)
			.addText((t) => t.setValue(String(this.settings[field])).onChange((text) => this.service.setCount(field, text)));
	}
}

/**
 * The rows lay out as on the phone while one line can't hold them: tried in one line at every change of the width, and
 * wrapped again before a frame is drawn when a row runs over. The settings may open in a window of their own: the rows
 * are watched by that window.
 */
function wrapWhenNarrow(rows: HTMLElement): void {
	const fit = () => {
		rows.classList.remove("is-wrapped");
		const over = [...rows.children].some((row) => row.scrollWidth > row.clientWidth);
		rows.classList.toggle("is-wrapped", over);
	};
	let width = -1;
	const Observer = rows.ownerDocument.defaultView?.ResizeObserver ?? ResizeObserver;
	new Observer(() => {
		if (rows.clientWidth === width) return;
		width = rows.clientWidth;
		fit();
	}).observe(rows);
}
