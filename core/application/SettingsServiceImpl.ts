import { googleLoggedIn } from "./googleLogin";
import { LABEL_SWATCHES, type LabelColor, labelNameOf, usableLabelName, usableLabelTag } from "../domain/Label";
import { hexColor, type PresetColor } from "../domain/Priority";
import { CARD_GAPS, CARD_HEIGHTS, DEFAULT_SETTINGS, type GoogleSettings, type GroupSettings, LABEL_PAINTS, type LabelLevel, PRIORITY_COLORS, type PriorityLevel, type SectionNames, type TaskCalendarSettings } from "../settings";
import type { CountField, DayStartChoice, Marker, PriorityColor, SecretField, SectionNameRefusal, SettingsForm, SettingsService } from "./contracts";
import type { LabelTagRenames, SettingsStore, SoonPartHeadings } from "./ports";
import { formatZoomLevels, parseZoomLevels } from "./timelineZoom";
import { minutesToHHMM } from "../domain/LocalDate";

/** A count as typed: a number of zero or more, or nothing. */
function countOf(text: string): number | null {
	const n = Number(text);
	return text.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
}

/** The sections' names the settings edit, in their order on the tab. */
const SECTION_ORDER: readonly (keyof SectionNames)[] = ["inbox", "now", "soon", "backlog", "done"];

/** Soon's parts' names, left to right, the tab shows under Split Soon. */
const SOON_PART_ORDER: readonly ("soonFar" | "soonNear")[] = ["soonFar", "soonNear"];

/** A list's name as two names are told apart: trimmed, case aside. */
function sameName(name: string): string {
	return name.trim().toLowerCase();
}

/** Why a list's name is refused, in the settings' words. */
const NAME_WORDS = {
	blank: "A list needs a name",
	taken: (name: string) => `${name.trim()} already names a list`,
} as const;

/** The line markers the settings edit, in their order on the tab. */
const MARKER_ORDER: readonly Marker[] = ["dueDateMarker", "slotMarker", "alarmSlotMarker", "liveSlotMarker", "silentSlotMarker", "repeatMarker", "collapsedMarker"];

/** Day starts at: any hour of the day. */
const DAY_START_HOURS: readonly number[] = Array.from({ length: 24 }, (_, hour) => hour);
/** Each hour Day starts at offers, as the clock writes it: `05:00`. */
const DAY_START_CHOICES: readonly DayStartChoice[] = DAY_START_HOURS.map((hour) => ({ hour, label: minutesToHHMM(hour * 60) }));

/** The settings tab's commands over the settings store; see SettingsService. */
export class SettingsServiceImpl implements SettingsService {
	/** `file`: the tasks file, so a part or a label renamed keeps its tasks; none, the setting alone (a host that renames them itself). */
	constructor(
		private readonly store: SettingsStore,
		private readonly file: (SoonPartHeadings & LabelTagRenames) | null = null,
	) {}

	form(): SettingsForm {
		const s = this.settings;
		return {
			tasksFile: s.tasksFile,
			sections: s.sections,
			sectionOrder: SECTION_ORDER,
			soonSplit: s.soonSplit,
			soonPartOrder: SOON_PART_ORDER,
			markerOrder: MARKER_ORDER,
			markers: {
				dueDateMarker: s.dueDateMarker,
				slotMarker: s.slotMarker,
				alarmSlotMarker: s.alarmSlotMarker,
				liveSlotMarker: s.liveSlotMarker,
				silentSlotMarker: s.silentSlotMarker,
				repeatMarker: s.repeatMarker,
				collapsedMarker: s.collapsedMarker,
			},
			priorities: s.priorities,
			labelTag: s.labelTag,
			labels: s.labels,
			levelSwatches: PRIORITY_COLORS,
			labelSwatches: LABEL_SWATCHES,
			labelPaint: s.labelPaint,
			labelPaints: LABEL_PAINTS,
			cardHeight: s.cardHeight,
			cardGap: s.cardGap,
			cardHeights: CARD_HEIGHTS,
			cardGaps: CARD_GAPS,
			zoomLevels: formatZoomLevels(s.zoomLevels),
			presets: s.groups.presets,
			ungrouped: s.groups.ungrouped,
			longPressMs: s.longPressMs,
			dayStartHour: s.dayStartHour,
			scrollToHour: s.scrollToHour,
			staleAfterMinutes: s.staleAfterMinutes,
			googleClientId: s.google.clientId,
			refreshSeconds: s.google.refreshSeconds,
			workCalendarFile: s.workCalendarFile,
			dayStartHours: DAY_START_HOURS,
			dayStartChoices: DAY_START_CHOICES,
			googleClientReady: s.google.clientId !== "",
			googleLoggedIn: googleLoggedIn(s),
		};
	}

	setTasksFile(tasksFile: string): Promise<void> {
		return this.store.update({ tasksFile });
	}

	refusedSectionName(key: keyof SectionNames, name: string): SectionNameRefusal | null {
		const wanted = sameName(name);
		if (wanted === "") return key === "soonFar" || key === "soonNear" ? { reason: "blank", by: null, words: NAME_WORDS.blank } : null;
		const sections = this.settings.sections;
		const by = (Object.keys(sections) as (keyof SectionNames)[]).find((other) => other !== key && sameName(sections[other]) === wanted);
		return by === undefined ? null : { reason: "taken", by, words: NAME_WORDS.taken(sections[by]) };
	}

	async setSection(key: keyof SectionNames, name: string): Promise<void> {
		if (this.refusedSectionName(key, name)) return;
		if (key !== "soonFar" && key !== "soonNear") return this.store.update({ sections: { ...this.settings.sections, [key]: name } });
		const from = this.settings.sections[key];
		const to = name.trim();
		if (to === "" || to === from) return;
		const renamed = this.file?.renameSoonPart(from, to);
		if (renamed) await renamed;
		await this.store.update({ sections: { ...this.settings.sections, [key]: to } });
	}

	setSoonSplit(on: boolean): Promise<void> {
		return this.store.update({ soonSplit: on });
	}

	setMarker(marker: Marker, text: string): Promise<void> {
		return this.store.update({ [marker]: text });
	}

	async setCount(field: CountField, text: string): Promise<void> {
		const n = countOf(text);
		if (n === null) return;
		await this.store.update(field === "refreshSeconds" ? this.google({ refreshSeconds: n }) : { [field]: n });
	}

	setDayStartHour(dayStartHour: number): Promise<void> {
		return this.store.update({ dayStartHour });
	}

	renameLevel(index: number, prefix: string): Promise<void> {
		return this.patchLevel(index, { prefix: prefix.trim() });
	}

	recolourLevel(index: number, color: PriorityColor): Promise<void> {
		return this.patchLevel(index, { color });
	}

	removeLevel(index: number): Promise<void> {
		return this.saveLevels(this.settings.priorities.filter((_, i) => i !== index));
	}

	addLevel(): Promise<void> {
		const levels = this.settings.priorities;
		let n = levels.length + 1;
		while (levels.some((l) => l.prefix === `p${n}`)) n++;
		const color = PRIORITY_COLORS.find((c) => !levels.some((l) => l.color === c)) ?? PRIORITY_COLORS[0];
		return this.saveLevels([...levels, { prefix: `p${n}`, color }]);
	}

	moveLevel(from: number, to: number): Promise<void> {
		return this.saveLevels(moved(this.settings.priorities, from, to));
	}

	async setLabelTag(tag: string): Promise<void> {
		const labelTag = tag.trim();
		if (usableLabelTag(labelTag)) await this.store.update({ labelTag });
	}

	async setLabelPaint(paint: string): Promise<void> {
		const labelPaint = LABEL_PAINTS.find((offered) => offered === paint);
		if (labelPaint) await this.store.update({ labelPaint });
	}

	async setCardHeight(px: number): Promise<void> {
		const cardHeight = withinBounds(px, CARD_HEIGHTS);
		if (cardHeight !== null) await this.store.update({ cardHeight });
	}

	async setCardGap(px: number): Promise<void> {
		const cardGap = withinBounds(px, CARD_GAPS);
		if (cardGap !== null) await this.store.update({ cardGap });
	}

	async setZoomLevels(text: string): Promise<void> {
		const zoomLevels = parseZoomLevels(text);
		if (zoomLevels) await this.store.update({ zoomLevels });
	}

	refusedLabelName(index: number, title: string): string | null {
		const name = labelNameOf(title);
		if (name === "") return "A label needs a name";
		if (!usableLabelName(name)) return "A label's name can't have #";
		const taken = this.settings.labels.find((label, i) => i !== index && label.name === name);
		return taken ? `${title.trim()} already names a label` : null;
	}

	async renameLabel(index: number, title: string): Promise<void> {
		const from = this.settings.labels[index]?.name;
		const to = labelNameOf(title);
		if (from === undefined || to === from || this.refusedLabelName(index, title)) return;
		const renamed = this.file?.renameLabelTags(from, to);
		if (renamed) await renamed;
		const labels = this.settings.labels.map((label, i) => (i === index ? { ...label, name: to } : label));
		await this.store.update({ labels, assistant: this.assistantWithLabel(from, to) });
	}

	/** The assistant's options that chose the label `from` (Best task's Label, Skip label) choosing it by its new name. */
	private assistantWithLabel(from: string, to: string): TaskCalendarSettings["assistant"] {
		const assistant = this.settings.assistant;
		const options = Object.fromEntries(
			Object.entries(assistant.options).map(([action, chosen]) => [action, Object.fromEntries(Object.entries(chosen).map(([key, value]) => [key, value === from ? to : value]))]),
		);
		return { ...assistant, options };
	}

	recolourLabel(index: number, color: LabelColor): Promise<void> {
		return this.patchLabel(index, { color });
	}

	setLabelPrefix(index: number, prefix: string): Promise<void> {
		return this.patchLabel(index, { titlePrefix: prefix });
	}

	removeLabel(index: number): Promise<void> {
		return this.saveLabels(this.settings.labels.filter((_, i) => i !== index));
	}

	addLabel(): Promise<void> {
		const labels = this.settings.labels;
		let n = labels.length + 1;
		while (labels.some((l) => l.name === `Label_${n}`)) n++;
		const color = PRIORITY_COLORS.find((c) => !labels.some((l) => l.color === c)) ?? PRIORITY_COLORS[0];
		return this.saveLabels([...labels, { name: `Label_${n}`, color, titlePrefix: "" }]);
	}

	moveLabel(from: number, to: number): Promise<void> {
		return this.saveLabels(moved(this.settings.labels, from, to));
	}

	colourOf(text: string, shades: Readonly<Record<PresetColor, string>>): PriorityColor | null {
		const hex = hexColor(text);
		if (!hex) return null;
		return PRIORITY_COLORS.find((preset) => shades[preset].toUpperCase() === hex) ?? hex;
	}

	typedColour(of: "level" | "label", index: number, text: string, shades: Readonly<Record<PresetColor, string>>): PriorityColor | null {
		const color = this.colourOf(text, shades);
		const own = (of === "level" ? this.settings.priorities : this.settings.labels)[index]?.color;
		return color === own ? null : color;
	}

	renamePreset(index: number, name: string): Promise<void> {
		return this.savePresets(this.presets.map((preset, i) => (i === index ? name.trim() : preset)));
	}

	removePreset(index: number): Promise<void> {
		return this.savePresets(this.presets.filter((_, i) => i !== index));
	}

	addPreset(): Promise<void> {
		return this.savePresets([...this.presets, ""]);
	}

	movePreset(from: number, to: number): Promise<void> {
		return this.savePresets(moved(this.presets, from, to));
	}

	setUngrouped(name: string): Promise<void> {
		return this.store.update(this.groups({ ungrouped: name.trim() || DEFAULT_SETTINGS.groups.ungrouped }));
	}

	setGoogleClientId(clientId: string): Promise<void> {
		return this.store.update(this.google({ clientId }));
	}

	bindClientSecret(field: SecretField): void {
		field.setValue(this.settings.google.clientSecret);
		field.onChange((clientSecret) => void this.store.update(this.google({ clientSecret })));
	}

	setWorkCalendarFile(workCalendarFile: string): Promise<void> {
		return this.store.update({ workCalendarFile });
	}

	private get settings(): TaskCalendarSettings {
		return this.store.get();
	}

	private get presets(): readonly string[] {
		return this.settings.groups.presets;
	}

	private patchLevel(index: number, patch: Partial<PriorityLevel>): Promise<void> {
		return this.saveLevels(this.settings.priorities.map((level, i) => (i === index ? { ...level, ...patch } : level)));
	}

	private saveLevels(priorities: readonly PriorityLevel[]): Promise<void> {
		return this.store.update({ priorities });
	}

	private patchLabel(index: number, patch: Partial<LabelLevel>): Promise<void> {
		return this.saveLabels(this.settings.labels.map((label, i) => (i === index ? { ...label, ...patch } : label)));
	}

	private saveLabels(labels: readonly LabelLevel[]): Promise<void> {
		return this.store.update({ labels });
	}

	private savePresets(presets: readonly string[]): Promise<void> {
		return this.store.update(this.groups({ presets }));
	}

	private groups(patch: Partial<GroupSettings>): Partial<TaskCalendarSettings> {
		return { groups: { ...this.settings.groups, ...patch } };
	}

	private google(patch: Partial<GoogleSettings>): Partial<TaskCalendarSettings> {
		return { google: { ...this.settings.google, ...patch } };
	}
}

/** The list with the item at `from` taken out and put back at `to`. */
function moved<T>(list: readonly T[], from: number, to: number): T[] {
	const items = [...list];
	const [item] = items.splice(from, 1);
	items.splice(to, 0, item);
	return items;
}

/** A number rounded, when it stands within the bounds; null for anything else. */
function withinBounds(value: unknown, bounds: { readonly min: number; readonly max: number }): number | null {
	if (typeof value !== "number" || !Number.isFinite(value)) return null;
	const whole = Math.round(value);
	return whole >= bounds.min && whole <= bounds.max ? whole : null;
}
