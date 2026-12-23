import { missingFileWords, bgAlphaFor, cardDue, type CalendarEvent, type CalendarService, type ColumnList, type DayEvents, type DayService, dayTitle, type DropColumn, dueLabel, durationParts, eventColors, eventHex, type LocalDate, type PerColumn, projectNodeOf, type SectionKey, type ScreenView, type TaskItem, type TaskService, textParts, timeParts, type SourceStatus } from "../../core/application/contracts";
import type { AllDayEvent, Block, CardFace, DayEvent, EventPaint, FunnelList, ListData, ListId, Row, ScreenData, DaySources, SourceRow } from "../ui/engine/port";

/** What a screen of `date` is drawn from: the core's screen, its lists as `columnView` reads them, and the day's events. */
export interface ScreenSource {
	readonly date: LocalDate;
	readonly screen: ScreenView;
	readonly lists: Readonly<Record<FunnelList, ColumnList>>;
	readonly events: DayEvents | null;
	/** Done is drawn: the screen stands at it (F257); else its list is drawn empty. */
	readonly done?: boolean;
	/** A task held by a dot, drawn at the span the core stretches it to instead of its own. */
	readonly held?: { readonly id: string; readonly start: number; readonly end: number | null };
}

/** By project's list where the mode doesn't draw it: nothing. */
const NO_LIST: ListData = { title: "", rows: [], plate: null };

/**
 * The core's answers in the engine's words (`engine/port.ts`): each list as `columnView` reads it, each card as its
 * `TaskItem` says, each block where `shownSpan` puts it, each event in its calendar's paint. It decides nothing: every
 * value is a field of the core's answer or a function of the contract over it.
 */
export class ScreenDrawing {
	constructor(
		private readonly tasks: TaskService,
		private readonly days: DayService,
		private readonly calendars: CalendarService,
		private readonly tasksFile: () => string,
	) {}

	/** The row a list's section header is drawn as: its own in each list and day (`SectionRow.id`). */
	headerRow(which: ListId, day: LocalDate | null, group: string): string {
		return `${which}@${which === "day" ? (day ?? "") : ""}#${group}`;
	}

	/** A column of `screen` as it draws: the one way a list is read here (`TaskService.columnView`). */
	column(screen: ScreenView, column: DropColumn): ColumnList {
		return this.tasks.columnView(screen, column);
	}

	/** A list's name as the settings name it (`TaskService.listName`). */
	listName(list: SectionKey): string {
		return this.tasks.listName(list);
	}

	listsOf(screen: ScreenView): Readonly<Record<FunnelList, ColumnList>> {
		return {
			inbox: this.column(screen, "inbox"),
			backlog: this.column(screen, "backlog"),
			soon: this.column(screen, "soon"),
			soonFar: this.column(screen, "soonFar"),
			soonNear: this.column(screen, "soonNear"),
			day: this.column(screen, "day"),
		};
	}

	/** Each list's No tasks plate as the screen's view has it (`ViewChoice.plates`): its words, or null for none. */
	draw(source: ScreenSource, plates: PerColumn<string | null>): ScreenData {
		const { date, screen, lists } = source;
		const cards: Record<string, CardFace> = {};
		const title = this.dayTitle(date);
		return {
			lists: {
				inbox: this.list("inbox", this.tasks.listName("inbox"), lists.inbox, cards, null, plates.inbox),
				backlog: this.list("backlog", this.tasks.listName("backlog"), lists.backlog, cards, null, plates.backlog),
				soon: this.list("soon", this.tasks.listName("soon"), lists.soon, cards, null, plates.soon),
				soonFar: this.list("soonFar", this.tasks.listName("soonFar"), lists.soonFar, cards, null, plates.soonFar ?? null),
				soonNear: this.list("soonNear", this.tasks.listName("soonNear"), lists.soonNear, cards, null, plates.soonNear ?? null),
				day: this.list("day", title, lists.day, cards, date, plates.day),
				done: { title: this.tasks.listName("done"), rows: source.done ? screen.done.map((item) => this.row(item, cards)) : [], plate: null },
				projects: NO_LIST,
			},
			cards,
			missing: screen.missing ? missingFileWords(this.tasksFile()) : null,
			day: {
				title,
				isToday: this.days.relation(date) === "today",
				blocks: screen.day.slotted.map((item) => this.block(item, date, cards, source.held)),
				events: (source.events?.timed ?? []).map((event) => this.event(event, date)),
				allDay: (source.events?.allDay ?? []).map((event) => this.allDay(event)),
				hours: this.days.hourLabels(),
				opensAt: this.days.openAt(this.days.step(this.days.today(), 1)).minute,
				alert: source.events?.alert ?? "none",
				sources: sourcesOf(source.events),
			},
		};
	}

	private dayTitle(date: LocalDate): string {
		return dayTitle(date, this.days.relation(date), this.days.today());
	}

	face(item: TaskItem, day: LocalDate | null): CardFace {
		const corner = cardDue(item, day);
		const due = corner?.date ?? null;
		const project = item.project?.mark ? item.project.name : null;
		return {
			id: item.id,
			title: item.card.over ?? item.card.title,
			colors: item.card.colors,
			inProgress: item.card.inProgress,
			count: item.progress,
			description: item.card.hasDescription,
			due: due === null ? null : dueLabel(due),
			repeats: corner?.repeats ?? false,
			project: project === null ? null : { name: project, node: projectNodeOf(project) },
			step: item.card.over === null ? null : item.card.title,
			parts: textParts(item.card.text),
			folded: item.collapsed,
			stage: null,
		};
	}

	private row(item: TaskItem, cards: Record<string, CardFace>): Row {
		cards[item.id] = this.face(item, null);
		return { kind: "task", id: item.id, depth: 0 };
	}

	private list(which: ListId, title: string, column: ColumnList, cards: Record<string, CardFace>, day: LocalDate | null, plate: string | null): ListData {
		const rows: Row[] = [];
		for (const group of column.groups) {
			if (group.header) rows.push({ kind: "section", id: this.headerRow(which, day, group.id), section: group.id, list: which, reorder: group.reorder, title: group.title, tasks: group.items.length, ungrouped: group.kind !== "section", closed: group.kind === "decideLater", menu: group.menu && { rename: group.menu.rename, remove: group.menu.remove }, plate: null });
			for (const { item, level } of group.rows) {
				cards[item.id] = this.face(item, day);
				rows.push({ kind: "task", id: item.id, depth: level });
			}
		}
		return { title, rows, plate: column.groups.every((group) => group.kind === "decideLater" || (!group.header && group.rows.length === 0)) ? plate : null };
	}

	private block(item: TaskItem, date: LocalDate, cards: Record<string, CardFace>, held: ScreenSource["held"]): Block {
		cards[item.id] = this.face(item, date);
		for (const sub of item.subtasks) cards[sub.id] = this.face(sub, date);
		const holding = held?.id === item.id ? held : null;
		const shown = holding ?? this.tasks.shownSpan(item, date);
		const own = holding ?? this.days.boundary().spanOf(item.slot!, date);
		const length = shown.end === null ? null : shown.end - shown.start;
		return {
			id: item.id,
			start: shown.start,
			length,
			clock: this.days.clockAt(own.start),
			endClock: own.end === null ? null : this.days.clockAt(own.end),
			startParts: timeParts(item.slot!.start),
			lengthParts: length === null ? null : durationParts(length),
		};
	}

	private event(event: CalendarEvent, date: LocalDate): DayEvent {
		const { start, end } = this.days.boundary().clipToDay(date, event.start, event.end);
		return { id: event.id, title: event.title, start, end, past: this.calendars.isPast(event), paint: paintOf(event) };
	}

	private allDay(event: CalendarEvent): AllDayEvent {
		return { id: event.id, title: event.title, past: this.calendars.isPast(event), paint: paintOf(event) };
	}
}

/** An event's paint in each theme, by the core's rule for its calendar's colour and source. */
function paintOf(event: CalendarEvent): EventPaint {
	const hex = eventHex(event);
	const alpha = bgAlphaFor(event.source);
	return { dark: eventColors(hex, alpha, "dark"), light: eventColors(hex, alpha, "light") };
}

/** The sources window as the core words and tones it (`DayEvents.statuses`, `words`); none before the day's events are read. */
function sourcesOf(events: DayEvents | null): DaySources {
	if (!events) return { inUse: [], spare: [], notInUse: "", alert: "" };
	const row = ({ source, tone, words }: SourceStatus): SourceRow => ({ source, tone, name: words.name, sub: words.sub, time: words.time, alert: words.alert });
	return { inUse: events.statuses.filter((s) => s.used).map(row), spare: events.statuses.filter((s) => !s.used).map(row), notInUse: events.words.notInUse, alert: events.words.alert };
}
