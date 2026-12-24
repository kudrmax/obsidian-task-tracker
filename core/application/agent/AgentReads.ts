import {
	type AssistantService,
	type CalendarEvent,
	type CalendarService,
	cardDue,
	type Clock,
	type DescriptionTrace,
	type DayEvents,
	type DayService,
	labelTitle,
	NO_DAY_EVENTS,
	type ProjectsNodeId,
	type ProjectsSection,
	repeatSentence,
	type ScreenSettingsStore,
	type SectionKey,
	type ListGroup,
	type TaskItem,
	type TaskService,
	type TaskStatus,
} from "../contracts";
import type { LocalDate, ReminderKind, TaskKey, TaskPlace } from "../contracts";
import { AgentMeta, metaFrom, type MetaFile, type WireMeta } from "./agentMeta";
import type {
	Between,
	HistoryRules,
	PlaceStay,
	TaskHistory,
	WireBetween,
	WireDone,
	WireDoneTask,
	WireHistory,
	WireHistoryAnswer,
	WireHistorySource,
	WireInPlace,
	WirePathStep,
	WirePlaced,
	WireReview,
	WireReviewAdded,
	WireReviewClosed,
	WireReviewCount,
	WireReviewDrifting,
	WireReviewMoved,
	WireReviewPlace,
	WireReviewRaised,
	WireReviewStuck,
} from "./historyWire";
import {
	BASE_FAR_DAYS,
	BASE_WINDOW_DAYS,
	type ConflictChange,
	type ConflictCopyName,
	type ConflictFiles,
	type ConflictRules,
	type ConflictSide,
	type WireConflictChange,
	type WireConflictCopy,
	type WireConflicts,
} from "./conflictWire";
import {
	AgentError,
	clockTime,
	defined,
	descHash,
	isRef,
	localMoment,
	mapNull,
	present,
	type ReadTask,
	RefBook,
	type WireAll,
	type WireCalendars,
	type WireDay,
	type WireEvents,
	type WireHelp,
	type WireList,
	type WirePart,
	type WirePlace,
	type WireProject,
	type WireProjectAnswer,
	type WireProjects,
	type WireReminder,
	type WireSearch,
	type WireSection,
	type WireSoonPart,
	type WireStatus,
	type WireStep,
	type WireTask,
	type WireTaskAnswer,
	type WireWeek,
	type WireNear,
} from "./agentWire";

/** The services the program reads, each the very one the screens read. */
export interface AgentServices {
	readonly tasks: TaskService;
	readonly days: DayService;
	readonly calendars: CalendarService;
	readonly assistant: AssistantService;
	readonly screenSettings: ScreenSettingsStore;
	readonly clock: Clock;
	/** The tasks file as it stands, before the tidy the reads make in memory (null: none). */
	readonly storedTasks: () => Promise<string | null>;
	readonly conflictFiles: ConflictFiles;
	readonly conflictRules: ConflictRules;
	/** The tasks' histories over the saved versions of the tasks file (`history`, `done`, `--history`). */
	readonly historyRules: HistoryRules;
	/** The same answers over a text instead of the tasks file, at a moment: a conflict copy or a saved version, at its own time. */
	readonly readerOf: (text: string, at: Date) => AgentReads;
	/** The work trace's summary of a description (`descriptionTrace`), the core's own reading of its blocks. */
	readonly traceOf: (description: string | null) => DescriptionTrace | null;
	/** A title as an agent's memory compares it (`titleKey`). */
	readonly titleKey: (title: string) => string;
	/** The link opening a new Claude Code session in a folder with a prompt, cut as Discuss in Claude cuts it (`promptLink`). */
	readonly promptLink: (folder: string, prompt: string) => { readonly link: string; readonly cut: boolean };
	/** `Jarvis/meta.json` as stored, joined on the reads; none for the writes, which answer no metadata. */
	readonly metaText?: () => Promise<string | null>;
}

/** The screen's project filter as the program is asked for it: a project by name (`--project`), or No project (`--no-project`). */
export interface AgentFilter {
	readonly project?: string;
	readonly noProject?: boolean;
	/** `--brief`: each task without its description and subtasks (`nextStep`, `progress`, `trace` and `meta` stay). */
	readonly brief?: boolean;
	/** `--history`: each task with its history from the vault's saved versions (`history`). */
	readonly history?: boolean;
}

/** What `done` is asked: closed since a day (`dayNamed`'s words), at most `limit` tasks, the history read `days` back. */
export interface DoneAsk {
	readonly since?: string;
	readonly limit?: number;
	readonly days?: number;
}

/** Which days `week` answers: this week or the next, Monday to Sunday; or `count` days from a day the words name (today when left out). */
export interface WeekAsk {
	readonly which?: string;
	readonly count?: number;
}

const STATUS: Readonly<Record<TaskStatus, WireStatus>> = { todo: "open", inProgress: "inProgress", done: "done", cancelled: "wontDo" };
const REMINDER: Readonly<Record<ReminderKind, WireReminder>> = { live: "lockScreen", notification: "notification", alarm: "alarm", none: "none" };
/** Where Max sees a task in the program's words: a part of Soon split is Soon, its part named apart (`WireTask.part`). */
const WIRE_PLACE: Readonly<Record<TaskPlace["kind"], WirePlace>> = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soon", soonNear: "soon", today: "today", day: "day", done: "done" };
const SEARCH_LIST: Readonly<Record<SectionKey, "inbox" | "backlog" | "soon" | "today" | "done">> = { inbox: "inbox", backlog: "backlog", soon: "soon", soonFar: "soon", soonNear: "soon", now: "today", done: "done" };
const DAYS_IN_WEEK = 7;
/** The days `start`'s near tasks cover: today, tomorrow and the day after. */
const NEAR_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const MOST_DAYS = 62;
/** The days `review` looks back over by default: a week, today included. */
const REVIEW_DAYS = 7;
/** How many of each list `review` names; the rest it counts as `more`. */
const REVIEW_CLOSED_SHOWN = 60;
const REVIEW_ADDED_SHOWN = 40;
const REVIEW_MOVED_SHOWN = 15;
const REVIEW_STUCK_SHOWN = 20;
const REVIEW_DRIFTING_SHOWN = 20;
const REVIEW_RAISED_SHOWN = 20;
/** The moves to later that make a task one sliding away. */
const DRIFTING_FROM = 2;
/** The places of a path a history lists, the latest. */
const PATH_SHOWN = 12;
/** The name `review` counts tasks without a project under. */
const NO_PROJECT = "no project";
/** Where a task first appeared, in `review`'s words. */
const REVIEW_PLACE: Readonly<Record<SectionKey | "today", WireReviewPlace>> = { inbox: "inbox", now: "today", today: "today", soon: "soon", soonNear: "thisWeek", soonFar: "thisMonth", backlog: "backlog", done: "done" };
/** How far back a history is read by default: two months of hourly backups. */
const HISTORY_DAYS = 60;
/** The farthest back a history is read. */
const MOST_HISTORY_DAYS = 400;
/** The closed tasks `done` answers by default. */
const DONE_LIMIT = 20;
/** The carried-over days a history lists, the latest. */
const ROLLED_SHOWN = 10;

const NO_HISTORY = "no saved version of the tasks file in the window: the vault keeps no git history of it (its hourly backups), or none in these days";
const NO_LINE = "the task's line is not on disk yet (today's tidy or a repeat's next copy, written when Obsidian opens the file): no saved version can show it";

const PENDING_NOTE = "This line is not in the file yet: Obsidian writes it when it opens the file today (the day's tidy). Read again after that before editing.";

const PAST_NOTE = "A past day keeps no tasks: what wasn't done moved to today, and what was closed lies in Done with its day (done --since). Its meetings stay.";

/** What each option of the assistant's buttons means for a task carrying the label chosen there. */
const ASSISTANT_LABEL_MEANING: Readonly<Record<string, string>> = {
	label: "Best task puts this label on the one task it picked as worth doing now, and takes it off every other task.",
	skip: "A task with this label is one Max can't take now (waiting on someone, no access, not the season): Best task never sends it, nor anything under it.",
};

/**
 * The program's answers, one method per command (agent CLI spec, «What an agent sees»). Each reads what the screens read
 * through the contract and only maps it into the program's words: it never filters, sorts, groups, dates or places a task.
 */
export class AgentReads {
	/** The refs of the file's tasks, made once the file is read (`needFile`). */
	private book = new RefBook([]);
	/** The command asked `--brief`: set by each command as it starts (`needFile`). */
	private brief = false;
	/** Jarvis's metadata of the open top-level tasks, by ref, made once the file is read (`needFile`). */
	private joined: ReadonlyMap<string, WireMeta> = new Map();
	/** The histories by stored line, read once per run for the window asked (`--history`, `history`, `done`). */
	private histories: { readonly days: number; readonly disk: string; readonly byLine: ReadonlyMap<number, TaskHistory>; readonly source: WireHistorySource; readonly times: readonly Date[] } | null = null;
	/** The command asked `--history`: set by each command as it starts. */
	private withHistory = false;

	constructor(private readonly s: AgentServices) {}

	/** Today as Max sees it at Now–calendar. */
	async today(filter: AgentFilter = {}): Promise<WireDay> {
		await this.needFile(filter.brief, filter.history);
		return this.sourced(await this.dayOf(this.s.days.today(), await this.nodeOf(filter)));
	}

	/** The day the words name: `YYYY-MM-DD`, `today`, `tomorrow`, `yesterday`, `+N`, `-N`. */
	async day(words: string, filter: AgentFilter = {}): Promise<WireDay> {
		await this.needFile(filter.brief, filter.history);
		return this.sourced(await this.dayOf(this.dayNamed(words), await this.nodeOf(filter)));
	}

	/** This week or the next, Monday to Sunday; or N days (7 by default) from a day, today when none is named. */
	async week(ask: WeekAsk = {}, filter: AgentFilter = {}): Promise<WireWeek> {
		await this.needFile(filter.brief, filter.history);
		const node = await this.nodeOf(filter);
		const whole = ask.which === "this" || ask.which === "next";
		if (whole && ask.count !== undefined) throw new AgentError("badArgument", "--days goes with a day, not with this or next: a week is Monday to Sunday");
		const count = ask.count ?? DAYS_IN_WEEK;
		if (!Number.isInteger(count) || count < 1 || count > MOST_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_DAYS}`);
		const dates = whole ? this.s.days.week(ask.which as "this" | "next") : this.s.days.days(ask.which === undefined ? this.s.days.today() : this.dayNamed(ask.which), count);
		const days: WireDay[] = [];
		for (const date of dates) days.push(await this.dayOf(date, node));
		return this.sourced({ days });
	}

	soon(filter: AgentFilter = {}): Promise<WireList> {
		return this.list("soon", filter);
	}

	inbox(filter: AgentFilter = {}): Promise<WireList> {
		return this.list("inbox", filter);
	}

	backlog(filter: AgentFilter = {}): Promise<WireList> {
		return this.list("backlog", filter);
	}

	/** Every open task once, flat, in the funnel's order. */
	async all(filter: AgentFilter = {}): Promise<WireAll> {
		await this.needFile(filter.brief, filter.history);
		const open = await this.s.tasks.openTasks(await this.nodeOf(filter));
		return this.sourced({ tasks: open.map(({ item, place }) => this.wire(item, place)) });
	}

	/**
	 * The near tasks for `start`: every open task whose place is today's list or a day of the next `NEAR_DAYS` from today,
	 * in `all`'s order, each whole as `task` answers it, so an assistant needs no `task` call per task before its first reply.
	 */
	async near(): Promise<WireNear> {
		await this.needFile();
		const dates = this.s.days.days(this.s.days.today(), NEAR_DAYS);
		const open = await this.s.tasks.openTasks();
		const near = open.filter(({ place }) => place.kind === "today" || ("date" in place && dates.includes(place.date)));
		return { dates, tasks: near.map(({ item, place }) => this.whole(item, place)) };
	}

	/**
	 * One task's history from the vault's saved versions (its hourly backups) and the file as it stands: since when it is
	 * there, the days it was carried over from the day's list, the times a time it had passed, when it was closed.
	 */
	async history(ref: string, days?: number): Promise<WireHistoryAnswer> {
		await this.needFile();
		const item = await this.itemOfRef(ref);
		const histories = await this.readHistories(days);
		const line = this.s.tasks.storedLine(item, histories.disk)?.line;
		const found = line === undefined ? undefined : histories.byLine.get(line);
		const history = histories.source.none === undefined && found !== undefined ? this.wireHistory(found, item.closedOn) : closedOnly(item.closedOn);
		const note = history === null ? (histories.source.none ?? NO_LINE) : undefined;
		return { task: { ref: this.book.refOf(item.key), title: item.title, status: STATUS[item.status] }, history, source: histories.source, ...(note !== undefined && { note }) };
	}

	/** The closed tasks of Done with when each was closed, newest first: `since` a day, at most `limit`; a close no saved version shows is counted apart. */
	async done(ask: DoneAsk = {}): Promise<WireDone> {
		await this.needFile();
		const limit = ask.limit ?? DONE_LIMIT;
		if (!Number.isInteger(limit) || limit < 1) throw new AgentError("badArgument", "--limit takes a whole number from 1");
		const today = this.s.days.today();
		const since = ask.since === undefined ? null : this.dayNamed(ask.since);
		const reach = since === null ? undefined : Math.max(ask.days ?? 0, daysFrom(since, today) + 1);
		const histories = await this.readHistories(ask.days ?? reach);
		const screen = await this.s.tasks.screen(today);
		const found: { readonly task: WireDoneTask; readonly by: Date | null }[] = [];
		let unknown = 0;
		for (const item of screen.done) {
			const line = this.s.tasks.storedLine(item, histories.disk)?.line;
			const history = line === undefined ? undefined : histories.byLine.get(line);
			const versionsBound = history?.closed != null && !(history.closed.after === null && history.closed.by !== null);
			if (item.closedOn === null && !versionsBound) {
				unknown++;
				continue;
			}
			const closed = item.closedOn === null ? wireBetween(history!.closed!) : wholeDay(item.closedOn);
			const by = item.closedOn === null ? history!.closed!.by : dayEnd(item.closedOn);
			if (since !== null && by !== null && localDay(by) < since) continue;
			const status = STATUS[item.status];
			const projects = item.projects.map((p) => p.name);
			found.push({ task: present({ ref: this.book.refOf(item.key), title: item.title, status, projects, closed, closedOn: item.closedOn, since: mapNull(history?.since ?? null, wireBetween) }) as WireDoneTask, by });
		}
		found.sort((a, b) => (b.by?.getTime() ?? Number.POSITIVE_INFINITY) - (a.by?.getTime() ?? Number.POSITIVE_INFINITY));
		return { tasks: found.slice(0, limit).map((f) => f.task), more: Math.max(0, found.length - limit), source: histories.source, unknown };
	}

	/**
	 * A look back over the last `days` days up to today (7 by default), counted the same way every time from the vault's
	 * saved versions: what was closed (by project and label), what was added and where it first appeared, what was carried
	 * over or put off (most first), and what lies in Soon's lists unchanged since before the window (longest first).
	 */
	async review(days = REVIEW_DAYS): Promise<WireReview> {
		if (!Number.isInteger(days) || days < 1 || days > MOST_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_DAYS}`);
		await this.needFile();
		const today = this.s.days.today();
		const from = days === 1 ? today : this.dayNamed(`-${days - 1}`);
		const inWindow = (day: LocalDate) => day >= from && day <= today;
		const histories = await this.readHistories(Math.max(HISTORY_DAYS, days + 1));
		const dayOf = (at: Date | null) => (at === null ? today : this.pluginDay(at));
		const screen = await this.s.tasks.screen(today);
		const open = await this.s.tasks.openTasks();
		const historyOf = (item: TaskItem) => {
			const line = this.s.tasks.storedLine(item, histories.disk)?.line;
			return line === undefined ? undefined : histories.byLine.get(line);
		};
		const ref = (item: TaskItem) => this.book.refOf(item.key);

		const closed: { readonly task: WireReviewClosed; readonly day: LocalDate }[] = [];
		let unknownDay = 0;
		/** The days its line says, by title: an undated old line of a repeating task the pairing gives the new close to is the same close, once. */
		const dated = new Set(screen.done.flatMap((item) => (item.closedOn === null ? [] : [`${item.closedOn} ${item.title}`])));
		for (const item of screen.done) {
			const history = historyOf(item);
			const bound = history?.closed != null && history.closed.after !== null;
			const day = item.closedOn ?? (bound ? dayOf(history!.closed!.by) : null);
			if (day === null) {
				unknownDay++;
				continue;
			}
			if (!inWindow(day) || (item.closedOn === null && dated.has(`${day} ${item.title}`))) continue;
			const status = STATUS[item.status] as WireReviewClosed["status"];
			closed.push({ day, task: present({ ref: ref(item), title: item.title, status, closedOn: day, projects: item.projects.map((p) => p.name), labels: item.labels.map((l) => labelTitle(l.name)) }) as WireReviewClosed });
		}
		closed.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
		const counts = (names: (task: WireReviewClosed) => readonly string[]): WireReviewCount[] => {
			const by = new Map<string, { done: number; wontDo: number }>();
			for (const { task } of closed) for (const name of names(task)) {
				const count = by.get(name) ?? { done: 0, wontDo: 0 };
				count[task.status]++;
				by.set(name, count);
			}
			return [...by].map(([name, c]) => ({ name, ...c })).sort((a, b) => b.done + b.wontDo - (a.done + a.wontDo));
		};

		const everyone = [...open.map(({ item, place }) => ({ item, place: place as TaskPlace | null })), ...screen.done.map((item) => ({ item, place: null }))];
		const added: WireReviewAdded[] = [];
		let addedStillOpen = 0;
		const addedFrom: Partial<Record<WireReviewPlace, number>> = {};
		const moved: { readonly task: WireReviewMoved; readonly moves: number }[] = [];
		const stuck: WireReviewStuck[] = [];
		const drifting: WireReviewDrifting[] = [];
		const raised: WireReviewRaised[] = [];
		for (const { item, place } of everyone) {
			const history = historyOf(item);
			if (history === undefined) continue;
			const status = STATUS[item.status];
			if (history.since.after !== null && inWindow(dayOf(history.since.by))) {
				const first = mapNull(history.firstPlace, (p) => REVIEW_PLACE[p]) ?? null;
				if (first !== null) addedFrom[first] = (addedFrom[first] ?? 0) + 1;
				added.push({ ref: ref(item), title: item.title, status, addedOn: dayOf(history.since.by), from: first });
				if (item.open) addedStillOpen++;
			}
			const { path } = history;
			const later = path.filter((stay) => stay.direction === "later");
			if (item.open && later.length >= DRIFTING_FROM) {
				const lists = later.filter((stay) => stay.place.kind !== "day").length;
				drifting.push({ ref: ref(item), title: item.title, ...this.placed1(path[path.length - 1].place, path[path.length - 1].decideLater), later: later.length, lists, inPlace: this.inPlace(path), path: path.slice(-PATH_SHOWN).map((stay) => this.pathStep(stay)) });
			}
			path.forEach((stay, i) => {
				if (stay.direction === "sooner" && inWindow(dayOf(stay.from.by))) raised.push({ ref: ref(item), title: item.title, status, from: this.placed1(path[i - 1].place, path[i - 1].decideLater), to: this.placed1(stay.place, stay.decideLater), on: dayOf(stay.from.by) });
			});
			const carried = history.rolledDays.filter(inWindow).length;
			const postponed = history.postponedDays.filter(inWindow).length;
			if (carried + postponed > 0)
				moved.push({ moves: carried + postponed, task: present({ ref: ref(item), title: item.title, status, carried, postponed, movesEver: history.rolledDays.length + history.postponedDays.length, since: wireBetween(history.since) }) as WireReviewMoved });
			if (place !== null && (place.kind === "soon" || place.kind === "soonNear" || place.kind === "soonFar")) {
				const never = history.changed.after === null;
				const day = dayOf(history.changed.by);
				if (day < from)
					stuck.push(present({ ref: ref(item), title: item.title, list: mapNull(this.s.tasks.soonPart(item), (part) => this.s.tasks.listName(part)) ?? "soon", unchangedSince: never ? null : day, unchangedDays: daysFrom(day, today), atLeast: never || undefined, since: wireBetween(history.since) }) as WireReviewStuck);
			}
		}
		added.sort((a, b) => (a.addedOn < b.addedOn ? 1 : a.addedOn > b.addedOn ? -1 : 0));
		moved.sort((a, b) => b.moves - a.moves || b.task.movesEver - a.task.movesEver);
		stuck.sort((a, b) => b.unchangedDays - a.unchangedDays);
		drifting.sort((a, b) => b.lists - a.lists || b.later - a.later);
		raised.sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
		const closedAs = { done: 0, wontDo: 0 };
		for (const { task } of closed) closedAs[task.status]++;
		return present({
			window: { from, to: today, days },
			source: histories.source,
			closed: {
				done: closedAs.done,
				wontDo: closedAs.wontDo,
				unknownDay,
				byProject: counts((t) => (t.projects === undefined || t.projects.length === 0 ? [NO_PROJECT] : t.projects)),
				byLabel: counts((t) => t.labels ?? []),
				tasks: closed.slice(0, REVIEW_CLOSED_SHOWN).map((c) => c.task),
				more: Math.max(0, closed.length - REVIEW_CLOSED_SHOWN),
			},
			added: { count: added.length, from: addedFrom, stillOpen: addedStillOpen, closed: added.length - addedStillOpen, tasks: added.slice(0, REVIEW_ADDED_SHOWN), more: Math.max(0, added.length - REVIEW_ADDED_SHOWN) },
			moves: {
				carried: moved.reduce((n, m) => n + m.task.carried, 0),
				postponed: moved.reduce((n, m) => n + m.task.postponed, 0),
				tasks: moved.slice(0, REVIEW_MOVED_SHOWN).map((m) => m.task),
				more: Math.max(0, moved.length - REVIEW_MOVED_SHOWN),
			},
			stuck: { tasks: stuck.slice(0, REVIEW_STUCK_SHOWN), more: Math.max(0, stuck.length - REVIEW_STUCK_SHOWN) },
			drifting: { tasks: drifting.slice(0, REVIEW_DRIFTING_SHOWN), more: Math.max(0, drifting.length - REVIEW_DRIFTING_SHOWN) },
			raised: { tasks: raised.slice(0, REVIEW_RAISED_SHOWN), more: Math.max(0, raised.length - REVIEW_RAISED_SHOWN) },
			note: histories.source.none ?? backupGaps(histories.times, this.s.clock.now(), from),
		}) as WireReview;
	}

	/** The whole tree: every project with its path, folder or not, its status and note, done projects last, nothing folded away. */
	async projects(): Promise<WireProjects> {
		await this.needFile();
		const view = await this.s.tasks.projectsScreen("all");
		const none = view.rows.find((row) => row.kind === "none");
		return {
			projects: view.rows.flatMap((row) => mapNull(row.project, (project) => [present({ name: project.name, path: project.path, depth: project.path.length - 1, folder: project.folder, status: row.status!, note: project.note }) as WireProject]) ?? []),
			noProject: { openTasks: none !== undefined && !none.muted },
		};
	}

	/** The project By project: its own tasks, then a part per subproject; with `done`, its closed tasks too. */
	async project(name: string, done = false, brief = false, withHistory = false): Promise<WireProjectAnswer> {
		await this.needFile(brief, withHistory);
		const node = await this.projectNode(name);
		const view = await this.s.tasks.projectsScreen(node);
		const row = view.rows.find((r) => r.node === view.selected);
		const history = done ? await this.s.tasks.projectHistory(node) : [];
		const parts = [...(await this.parts(view.sections, false)), ...(await this.parts(history, true))];
		return this.sourced({ project: { name: view.title, folder: row?.project?.folder ?? false, status: row?.status ?? "waiting" }, parts });
	}

	/** The plugin's search, Done included, best first, each found task with where Max sees it. */
	async search(query: string, brief = false, history = false): Promise<WireSearch> {
		await this.needFile(brief, history);
		const groups = await this.s.tasks.search(query);
		const found = [];
		for (const group of groups) found.push({ list: SEARCH_LIST[group.list], tasks: await this.placed(group.hits.map((hit) => hit.item)) });
		return this.sourced({ query, groups: found });
	}

	/** One task whole: every subtask at every depth, closed ones too, and where it is stored. */
	async task(ref: string, history = false): Promise<WireTaskAnswer> {
		await this.needFile(false, history);
		const item = await this.itemOfRef(ref);
		return this.sourced({ task: this.whole(item, await this.s.tasks.placeOf(item)), stored: await this.stored(item) });
	}

	private async itemOfRef(ref: string): Promise<TaskItem> {
		const text = ref.trim();
		if (!isRef(text)) throw new AgentError("unknownTask", "not a task's ref: take one from an answer of the program");
		const key = this.book.keyOf(text);
		const item = key === null ? null : await this.s.tasks.find(key, "");
		if (item === null) throw new AgentError("staleTask", "the task is no longer where the ref says: the file or the day changed, read again");
		return item;
	}

	/**
	 * The histories of the stored file's tasks over the saved versions of the last `days` days (60 by default), read once a
	 * run for the widest window asked: the versions come from the vault's git, read once (`ConflictFiles.versions`).
	 */
	private async readHistories(days = HISTORY_DAYS): Promise<NonNullable<AgentReads["histories"]>> {
		if (!Number.isInteger(days) || days < 1 || days > MOST_HISTORY_DAYS) throw new AgentError("badArgument", `--days takes a whole number from 1 to ${MOST_HISTORY_DAYS}`);
		const now = this.s.clock.now();
		const disk = (await this.s.storedTasks()) ?? "";
		if (this.histories !== null && this.histories.days >= days && this.histories.disk === disk) return this.histories;
		const versions = await this.s.conflictFiles.versions(new Date(now.getTime() - days * DAY_MS), now);
		const source: WireHistorySource =
			versions.length === 0 ? { versions: 0, days, none: NO_HISTORY } : { from: localMoment(versions[0].at), to: localMoment(versions[versions.length - 1].at), versions: versions.length, days };
		const byLine = versions.length === 0 ? new Map<number, TaskHistory>() : this.s.historyRules.histories(versions, { at: now, text: disk });
		this.histories = { days, disk, byLine, source, times: versions.map((v) => v.at) };
		return this.histories;
	}

	/** The task's history on the wire, for a `--history` read: none asked, undefined; no version shows it, null. */
	private historyOf(item: TaskItem): WireHistory | null | undefined {
		if (!this.withHistory || this.histories === null) return undefined;
		if (this.histories.source.none !== undefined) return null;
		const line = this.s.tasks.storedLine(item, this.histories.disk)?.line;
		const found = line === undefined ? undefined : this.histories.byLine.get(line);
		return found === undefined ? closedOnly(item.closedOn) : this.wireHistory(found, item.closedOn);
	}

	/** An answer of a `--history` read with what the histories were read from. */
	private sourced<T extends object>(answer: T): T & { readonly historySource?: WireHistorySource } {
		return this.withHistory ? { ...answer, historySource: this.histories!.source } : answer;
	}

	/** A place in the words of a task's own fields: Soon's part by Max's name for it. */
	private placed1(place: TaskPlace, decideLater = false): WirePlaced {
		const part = place.kind === "soonNear" || place.kind === "soonFar" ? this.s.tasks.listName(place.kind) : undefined;
		return defined({ place: WIRE_PLACE[place.kind], date: place.kind === "day" ? place.date : undefined, part, decideLater: decideLater || undefined }) as WirePlaced;
	}

	private pathStep(stay: PlaceStay): WirePathStep {
		return defined({ ...this.placed1(stay.place, stay.decideLater), from: stay.came === null ? wireBetween(stay.from) : wholeDay(stay.came), how: stay.how === "dayCame" || stay.how === "timePassed" ? stay.how : undefined, moved: stay.direction ?? undefined }) as WirePathStep;
	}

	/** Since when the task is in its present place, the path's last: the whole days from the backup that first shows it there. */
	private inPlace(path: readonly PlaceStay[]): WireInPlace {
		const { from, came } = path[path.length - 1];
		const today = this.s.days.today();
		if (came !== null) return { since: wholeDay(came), days: daysFrom(came, today) };
		const by = from.by === null ? today : this.pluginDay(from.by);
		const atLeast = from.after === null || daysFrom(this.pluginDay(from.after), by) > 1;
		return defined({ since: wireBetween(from), days: daysFrom(by, today), atLeast: atLeast || undefined }) as WireInPlace;
	}

	/** The plugin's day of a moment: before the day's start it is still the day before. */
	private pluginDay(at: Date): LocalDate {
		return this.s.days.boundary().dayOf(at);
	}

	/** The history the versions give, its close the day the line says when it says one. */
	private wireHistory(history: TaskHistory, closedOn: LocalDate | null): WireHistory {
		const rolled = history.rolledDays;
		const { path, postponedDays } = history;
		return {
			since: wireBetween(history.since),
			inPlace: this.inPlace(path),
			path: path.slice(-PATH_SHOWN).map((stay) => this.pathStep(stay)),
			...(path.length > PATH_SHOWN && { pathMore: path.length - PATH_SHOWN }),
			later: path.filter((stay) => stay.direction === "later").length,
			sooner: path.filter((stay) => stay.direction === "sooner").length,
			postponed: postponedDays.length,
			...(postponedDays.length > 0 && { postponedDays: postponedDays.slice(-ROLLED_SHOWN) }),
			changed: wireBetween(history.changed),
			rolled: rolled.length,
			...(rolled.length > 0 && { rolledDays: rolled.slice(-ROLLED_SHOWN) }),
			slotPassed: history.slotPassed,
			closed: closedOn === null ? (mapNull(history.closed, wireBetween) ?? null) : wholeDay(closedOn),
			...(closedOn !== null && { closedOn }),
			...(history.firstPlanned !== null && { firstPlanned: history.firstPlanned }),
		};
	}

	/**
	 * The conflict copies Sync left beside the tasks file, oldest first: each with the saved version it started from, and
	 * its own changes, to apply where the file left the task alone, to ask about where the file changed it too.
	 */
	async conflicts(): Promise<WireConflicts> {
		await this.needFile();
		const tasksFile = this.s.screenSettings.get().tasksFile;
		const now = (await this.s.storedTasks()) ?? "";
		const named = (await this.s.conflictFiles.names()).flatMap((file) => this.s.conflictRules.copyNamed(file, tasksFile) ?? []);
		const copies: WireConflictCopy[] = [];
		for (const copy of [...named].sort((a, b) => a.at.getTime() - b.at.getTime() || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
			const text = await this.s.conflictFiles.read(copy.file);
			if (text !== null) copies.push(await this.conflictCopy(copy, text, now));
		}
		return { tasksFile, copies };
	}

	/** The `claude://` link opening a new Claude Code dialog in the vault with `prompt` in its composer; `cut` when it was too long. */
	claudeLink(prompt: string, vault: string): { readonly link: string; readonly cut?: true } {
		if (prompt.trim() === "") throw new AgentError("blank", "the prompt is blank: pipe the brief on the standard input");
		const { link, cut } = this.s.promptLink(vault, prompt.trim());
		return { link, ...(cut && { cut: true as const }) };
	}

	/** The tasks file is there (`tasksFileMissing` without it), its refs made. */
	ready(): Promise<void> {
		return this.needFile();
	}

	/**
	 * The key a ref names in the file as it reads now: `unknownTask` for text not of a ref's shape, `staleTask` for a ref of
	 * no task of the file (its line, its section or a parent's line changed since the read).
	 */
	async keyOfRef(ref: string): Promise<TaskKey> {
		await this.needFile();
		const text = ref.trim();
		if (!isRef(text)) throw new AgentError("unknownTask", `not a task's ref: ${JSON.stringify(ref)}; take one from an answer of the program`);
		const key = this.book.keyOf(text);
		const item = key === null ? null : await this.s.tasks.find(key, "");
		if (item === null) throw new AgentError("staleTask", "the task is no longer where the ref says: the file or the day changed, read again");
		return item.key;
	}

	/** The task the key names, whole, as `task` answers it; null when there is none. */
	async taskAt(key: TaskKey): Promise<WireTask | null> {
		await this.needFile();
		const item = await this.s.tasks.find(key, "");
		if (item === null) return null;
		return this.whole(item, await this.s.tasks.placeOf(item));
	}

	/** The task stored at that line of the text read, whole, as `task` answers it; null when there is none. */
	async taskStored(line: number): Promise<WireTask | null> {
		await this.needFile();
		const disk = await this.s.storedTasks();
		if (disk === null) return null;
		const raw = disk.split(/\r?\n/)[line];
		const items = [...(await this.s.tasks.openTasks()).map((t) => t.item), ...(await this.s.tasks.screen(this.s.days.today())).done];
		for (const item of [...items.filter((i) => i.key.raw === raw), ...items.filter((i) => i.key.raw !== raw)]) {
			if (this.s.tasks.storedLine(item, disk)?.line === line) return this.whole(item, await this.s.tasks.placeOf(item));
		}
		return null;
	}

	private async conflictCopy(copy: ConflictCopyName, text: string, now: string): Promise<WireConflictCopy> {
		const before = (days: number) => this.s.conflictFiles.versions(new Date(copy.at.getTime() - days * DAY_MS), copy.at);
		const base = this.s.conflictRules.baseOf(text, await before(BASE_WINDOW_DAYS)) ?? this.s.conflictRules.baseOf(text, await before(BASE_FAR_DAYS));
		const all = this.s.conflictRules.changes(base?.text ?? null, text, now);
		const later = base !== null && all.some((c) => c.verdict === "ask") ? await this.s.conflictFiles.versions(base.at, this.s.clock.now()) : [];
		const changes: ConflictChange[] = [];
		const changedAt = new Map<ConflictChange, Date | null>();
		for (const change of all) {
			if (change.verdict === "ask" && base !== null) {
				const file = this.s.conflictRules.fileChange(change, base, later);
				if (file.before >= copy.at) continue;
				changedAt.set(change, file.changedAt);
			}
			changes.push(change);
		}
		const readers = { base: base === null ? null : this.s.readerOf(base.text, base.at), copy: this.s.readerOf(text, copy.at) };
		const wired: WireConflictChange[] = [];
		for (const change of changes) {
			const wire = await this.conflictChange(change, readers);
			wired.push(changedAt.has(change) ? { ...wire, nowChangedAt: mapNull(changedAt.get(change), localMoment) ?? null } : wire);
		}
		return {
			file: copy.file,
			device: copy.device,
			at: localMoment(copy.at),
			base: base === null ? null : localMoment(base.at),
			stale: base !== null && this.s.conflictRules.apart(base.text, text) === 0,
			apply: wired.filter((_, i) => changes[i].verdict === "apply"),
			ask: wired.filter((_, i) => changes[i].verdict === "ask"),
		};
	}

	private async conflictChange(change: ConflictChange, readers: { readonly base: AgentReads | null; readonly copy: AgentReads }): Promise<WireConflictChange> {
		const side = async (reader: AgentReads | null, task: ConflictSide | null, own: boolean): Promise<WireTask | null> => {
			if (reader === null || task === null) return null;
			const found = own ? await reader.taskAt(task.key) : task.line === null ? null : await reader.taskStored(task.line);
			const wire = found ?? (present({ ref: "", title: task.title, status: STATUS[task.status] }) as WireTask);
			return own ? wire : withoutRefs(wire);
		};
		return {
			title: (change.copy ?? change.now ?? change.base)!.title,
			change: change.kinds.length === 1 ? change.kinds[0] : change.kinds,
			base: await side(readers.base, change.base, false),
			copy: await side(readers.copy, change.copy, false),
			now: await side(this, change.now, true),
			...(change.lines !== null && { lines: change.lines }),
		};
	}

	/** Where the task is on disk now: its line before the tidy the reads make in memory. */
	private async stored(item: TaskItem): Promise<WireTaskAnswer["stored"]> {
		const disk = await this.s.storedTasks();
		const line = disk === null ? null : this.s.tasks.storedLine(item, disk);
		if (line !== null) return { section: this.s.tasks.listName(line.section), line: line.raw };
		return { section: this.s.tasks.listName(item.key.section), line: item.key.raw, pending: true, note: PENDING_NOTE };
	}

	/** The commands, the words, and Max's labels in their order. */
	async help(): Promise<WireHelp> {
		const page = await this.s.assistant.page();
		const assistantLabels = page.prompts.flatMap((prompt) =>
			prompt.options.flatMap((row) => {
				const means = ASSISTANT_LABEL_MEANING[row.key];
				const chosen = row.choices.find((choice) => choice.value !== null && choice.value === row.value);
				return means === undefined ? [] : [{ action: prompt.title, option: row.label, label: chosen === undefined ? null : chosen.title, means }];
			}),
		);
		return {
			program:
				"obsidian-task-calendar: Max's tasks as the Task Calendar screen shows them, read and written through the plugin's own core. Every answer is one JSON object; a failure is { error: { code, message, candidates?, item?, step? } } with exit code 1.",
			commands: HELP_COMMANDS,
			options: HELP_OPTIONS,
			places: HELP_PLACES,
			statuses: HELP_STATUSES,
			labels: this.s.tasks.labelLevels().map((label) => labelTitle(label.name)),
			assistantLabels,
			notes: HELP_NOTES,
		};
	}

	/** The day's answer: its list and timeline (none for a past day), its meetings and the calendars' sources. */
	private async dayOf(date: LocalDate, node: ProjectsNodeId | null): Promise<WireDay> {
		const side = this.s.days.side(date);
		const relation = this.s.days.relation(date);
		const events = await this.eventsOf(date);
		const head = {
			date,
			weekday: this.s.days.weekday(date),
			relation: relation === "other" ? side : relation,
			dayStart: clockTime(this.s.days.boundary().startHour * 60),
			now: side === "today" ? localMoment(this.s.clock.now()) : undefined,
		};
		const meetings = { events: this.events(events), calendars: this.calendars(events) };
		const past = side === "past" ? { past: true as const, note: PAST_NOTE } : {};
		const screen = await this.s.tasks.screen(date, node);
		const list = this.s.tasks.columnView(screen, "day");
		return defined({ ...head, ...past, list: { sections: await this.sections(list.groups) }, timeline: await this.placed(screen.day.slotted, date), ...meetings });
	}

	/** A list in its sections; Soon split in its parts, the far one first, each in its sections. */
	private async list(list: "soon" | "inbox" | "backlog", filter: AgentFilter): Promise<WireList> {
		await this.needFile(filter.brief, filter.history);
		const screen = await this.s.tasks.screen(this.s.days.today(), await this.nodeOf(filter));
		const funnel = this.s.tasks.funnel();
		if (list !== "soon" || !funnel.split) return this.sourced({ list, sections: await this.sections(this.s.tasks.columnView(screen, list).groups) });
		const parts: WireSoonPart[] = [];
		for (const part of ["soonFar", "soonNear"] as const) parts.push({ name: funnel.names[part], sections: await this.sections(this.s.tasks.columnView(screen, part).groups) });
		return this.sourced({ list, parts });
	}

	private async sections(groups: readonly ListGroup[]): Promise<WireSection[]> {
		const sections: WireSection[] = [];
		for (const group of groups) {
			const tasks = await this.placed(group.items);
			sections.push(group.kind === "decideLater" ? { name: group.title, decideLater: true, tasks } : { name: group.name, tasks });
		}
		return sections;
	}

	private async parts(sections: readonly ProjectsSection[], done: boolean): Promise<WirePart[]> {
		const parts: WirePart[] = [];
		for (const section of sections) {
			const kind = done ? "done" : section.header ? "subproject" : "own";
			parts.push(defined({ kind, title: section.title, path: section.path, tasks: await this.placed(section.cards.map((card) => card.item)) }) as WirePart);
		}
		return parts;
	}

	/** A task at its place with every subtask at every depth, closed ones too. */
	private whole(item: TaskItem, place: TaskPlace): WireTask {
		return present({ ...this.wire(item, place), subtasks: this.subtask(item, item.card.step, true, "date" in place ? place.date : undefined).subtasks });
	}

	/** Tasks with where Max sees each (`placeOf`); `ridesOn`, the day whose timeline they are drawn on. */
	private async placed(items: readonly TaskItem[], ridesOn?: LocalDate): Promise<WireTask[]> {
		const tasks: WireTask[] = [];
		for (const item of items) tasks.push(this.wire(item, await this.s.tasks.placeOf(item), ridesOn));
		return tasks;
	}

	/** A task in the program's words, at its place. */
	private wire(item: TaskItem, place: TaskPlace, ridesOn?: LocalDate): WireTask {
		const date = "date" in place ? place.date : null;
		const step = item.card.step;
		const { ref, title, text, status, ...own } = this.subtask(item, step, false, ridesOn ?? date ?? undefined, true);
		const { description: _description, descHash: _descHash, subtasks: _subtasks, ...brief } = own;
		return present({
			ref,
			title,
			text,
			status,
			place: WIRE_PLACE[place.kind],
			date,
			due: cardDue(item, date)?.date,
			...(this.brief ? brief : own),
			part: mapNull(this.s.tasks.soonPart(item), (part) => this.s.tasks.listName(part)),
			projects: item.projects.map((project) => project.name),
			nextStep: mapNull(step, (s): WireStep => ({ ref: this.book.refOf(s.key), title: s.title, path: pathTo(item.subtasks, s.id) })),
			meta: this.joined.get(ref),
			history: this.historyOf(item),
		}) as WireTask;
	}

	/**
	 * A task's own fields, a subtask's all of them: `step`, the open subtask its card shows; `all`, closed subtasks too;
	 * `top`, a task, whose section it names (a subtask stands in its task's).
	 */
	private subtask(item: TaskItem, step: TaskItem | null, all: boolean, ridesOn?: LocalDate, top = false): WireTask {
		const subs = all ? item.allSubtasks : item.subtasks;
		return present({
			ref: this.book.refOf(item.key),
			title: item.title,
			text: item.text === item.title ? undefined : item.text,
			status: STATUS[item.status],
			closedOn: item.closedOn,
			time: mapNull(item.slot, (slot) =>
				defined({
					start: clockTime(slot.start),
					end: mapNull(slot.end, clockTime),
					startsAt: `${slot.date}T${clockTime(slot.start)}`,
					durationMin: item.durationMin,
					passed: this.s.tasks.ridesNow(item, ridesOn ?? slot.date),
				}),
			),
			reminder: mapNull(item.slot, () => REMINDER[item.reminder]),
			section: top ? item.group : null,
			labels: item.labels.map((label) => labelTitle(label.name)),
			repeat: mapNull(item.repeat, repeatSentence),
			decideLater: item.decideLater,
			description: item.description,
			trace: mapNull(this.s.traceOf(item.description), (trace) => trace),
			descHash: descHash(item.description ?? undefined),
			progress: item.progress,
			collapsed: item.collapsed,
			subtasks: subs.map((sub) => present({ ...this.subtask(sub, step, all, ridesOn), next: mapNull(step, (s) => s.id === sub.id) })),
		}) as WireTask;
	}

	private events(day: DayEvents): WireEvents {
		const timed = (e: CalendarEvent) => ({
			title: e.title,
			start: clockTime(e.start.getHours() * 60 + e.start.getMinutes()),
			end: clockTime(e.end.getHours() * 60 + e.end.getMinutes()),
			startsAt: localMoment(e.start),
			endsAt: localMoment(e.end),
			calendar: e.calendar,
			passed: this.s.calendars.isPast(e),
		});
		return { allDay: day.allDay.map((e) => ({ title: e.title, calendar: e.calendar })), timed: day.timed.map(timed) };
	}

	private calendars(day: DayEvents): WireCalendars {
		return { alert: day.alert, sources: day.statuses.map((s) => ({ source: s.source, tone: s.tone, words: s.words.sub, ...(s.words.time === "" ? {} : { updated: s.words.time }) })) };
	}

	/** The day's meetings: in a fresh run nothing is cached, so the files are read now; Google is never asked. */
	private async eventsOf(date: LocalDate): Promise<DayEvents> {
		const ask = this.s.calendars.events(date, "open");
		return ask.fresh ? ask.fresh() : (ask.cached ?? NO_DAY_EVENTS);
	}

	private dayNamed(words: string): LocalDate {
		const date = this.s.days.dayNamed(words);
		if (date === null) throw new AgentError("badArgument", `not a day: ${JSON.stringify(words)}; give YYYY-MM-DD, today, tomorrow, yesterday, +N or -N`);
		return date;
	}

	private async nodeOf(filter: AgentFilter): Promise<ProjectsNodeId | null> {
		if (filter.project !== undefined && filter.noProject) throw new AgentError("badArgument", "--project and --no-project together");
		if (filter.noProject) return "none";
		return filter.project === undefined ? null : this.projectNode(filter.project);
	}

	private async projectNode(name: string): Promise<ProjectsNodeId> {
		const match = await this.s.tasks.projectNodeNamed(name);
		if (match.node === null) throw new AgentError("unknownProject", `no project named ${JSON.stringify(name)}`, match.candidates);
		return match.node;
	}

	/** The tasks file is there: without it, every command says so (an empty file is no error). */
	private async needFile(brief = false, history = false): Promise<void> {
		this.brief = brief;
		this.withHistory = history;
		if (history) await this.readHistories();
		const screen = await this.s.tasks.screen(this.s.days.today());
		if (screen.missing) throw new AgentError("tasksFileMissing", `no tasks file at ${JSON.stringify(this.s.screenSettings.get().tasksFile)} in the vault`);
		const placed = await this.s.tasks.openTasks();
		const open = placed.map((t) => t.item);
		this.book = new RefBook(readTasks([...open, ...screen.done]));
		this.joined = new Map();
		const meta = await this.metaFile();
		if (meta !== null) this.joined = new AgentMeta(meta, this.s.titleKey).joined(placed.map(({ item, place }) => this.wire(item, place)));
	}

	/** The metadata as stored; none without the file, or when it is broken (the next `meta` command sets it aside). */
	private async metaFile(): Promise<MetaFile | null> {
		try {
			return metaFrom((await this.s.metaText?.()) ?? null);
		} catch {
			return null;
		}
	}
}

/**
 * Why `review` is rougher than usual: a stretch of more than a day in the window with no backup of the tasks file (or
 * none since the last one), where what changed is seen only in one step.
 */
function backupGaps(times: readonly Date[], now: Date, from: LocalDate): string | undefined {
	const moments = [...times, now];
	const gaps: string[] = [];
	for (let i = 1; i < moments.length; i++) {
		const [a, b] = [moments[i - 1], moments[i]];
		if (b.getTime() - a.getTime() <= DAY_MS || localDay(b) < from) continue;
		gaps.push(i === moments.length - 1 ? `none since ${localMoment(a)}` : `none from ${localMoment(a)} to ${localMoment(b)}`);
	}
	if (gaps.length === 0) return undefined;
	return `the vault's backups of the tasks file have gaps in the window (${gaps.join("; ")}): what changed in a gap is seen only in one step, so the days of adds, closes and moves there are rough, and a day carried over inside it is not seen`;
}

/** A moment the versions bound on the wire. */
function wireBetween(between: Between): WireBetween {
	return { after: mapNull(between.after, localMoment) ?? null, by: mapNull(between.by, localMoment) ?? null };
}

/** A history no saved version gives: only the day its line says it closed on; none without it. */
function closedOnly(closedOn: LocalDate | null): WireHistory | null {
	if (closedOn === null) return null;
	return { since: { after: null, by: null }, rolled: 0, slotPassed: 0, closed: wholeDay(closedOn), closedOn };
}

/** A day whole as a moment the wire bounds: from its start to its last minute. */
function wholeDay(day: LocalDate): WireBetween {
	return { after: `${day}T00:00`, by: `${day}T23:59` };
}

/** The last moment of a local day. */
function dayEnd(day: LocalDate): Date {
	return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), 23, 59);
}

/** The local day of a moment, `YYYY-MM-DD` (the calendar's, as a version's time is compared with a day asked). */
function localDay(at: Date): LocalDate {
	return localMoment(at).slice(0, 10);
}

/** Whole days from `from` to `to`, two local dates. */
function daysFrom(from: LocalDate, to: LocalDate): number {
	const [a, b] = [from, to].map((d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))));
	return Math.max(0, Math.round((b - a) / DAY_MS));
}

/** A task read from another text than the tasks file: its refs would name nothing there, so it has none. */
function withoutRefs(task: WireTask): WireTask {
	const { ref: _ref, nextStep, subtasks, ...rest } = task;
	return present({
		...rest,
		nextStep: mapNull(nextStep, ({ ref: _step, ...step }) => step as WireStep),
		subtasks: subtasks?.map(withoutRefs),
	}) as WireTask;
}

/** Every task and subtask of these, at every depth, closed ones too. */
/** Every task and subtask with its parents' lines as the read found them, the top-level task's first. */
function readTasks(items: readonly TaskItem[], parents: readonly string[] = []): ReadTask[] {
	return items.flatMap((item) => [{ key: item.key, parents }, ...readTasks(item.allSubtasks, [...parents, item.key.raw])]);
}

/** The titles from below a task down to its subtask `id`, that one last; none when it is not among them. */
function pathTo(subtasks: readonly TaskItem[], id: string): string[] {
	for (const sub of subtasks) {
		if (sub.id === id) return [sub.title];
		const below = pathTo(sub.subtasks, id);
		if (below.length > 0) return [sub.title, ...below];
	}
	return [];
}

const HELP_COMMANDS: WireHelp["commands"] = [
	{
		command: "start [--done]",
		answers:
			"the opening read of a conversation in one answer, fast (no git): date and now (the plugin's day and the moment), today (as today --brief), all (as all --brief), near: dates (today, tomorrow, the day after) and tasks, every open task dated on one of them or in Today's list, each whole as task <ref> gives it, its full description and every step included (no task call needed before a first reply); memory: Jarvis's files in the vault's Jarvis/ as text, folder (false: no Jarvis/ yet, the first run), profile, now, words (what his own words mean), archive (null when missing), log (the newest file of Jarvis/log/: name and text; null without one), earlierLogs (the other logs of the 14 days before date, newest first); done: null with doneLeftOut saying why (the closed tasks' dates come from git); --done: done as done --since -14 --limit 200 answers it (reads git, about a second or more). Writes nothing",
	},
	{ command: "today", answers: "the day as Max sees it at Now–calendar: the day's list in its sections (last, decideLater: true, the tasks put off to this day), the timeline, the day's meetings" },
	{ command: "day <date>", answers: "the same for one day; <date>: YYYY-MM-DD, today, tomorrow, yesterday, +N, -N" },
	{ command: "week [this | next | <date>] [--days N]", answers: "day for each day: this / next = Monday to Sunday of this / next week (no --days); a date = N days from it (7 by default); nothing = 7 days from today" },
	{ command: "soon", answers: "the Soon column in its sections; with Soon split in two (Max's setting), parts instead: This month then This week (their names as Max set them), each in its sections" },
	{ command: "inbox", answers: "Inbox in its sections" },
	{ command: "backlog", answers: "Backlog in its sections" },
	{ command: "all", answers: "every open task exactly once, flat, in funnel order: Inbox, Backlog, Soon, today, then later days by date" },
	{ command: "projects", answers: "the whole tree: every project with its path, folder or not, status, attached note" },
	{ command: "project <name> [--no-subprojects] [--done]", answers: "the project By project, exactly as the Projects screen orders it: its own tasks, then a part per subproject; in a part Inbox, Backlog, Soon (dated ones among them), Now, file order inside; each task with its place; --done: also its history, the closed tasks" },
	{ command: "search <text>", answers: "the plugin's search, Done included, best first" },
	{ command: "task <ref> [--history]", answers: "one task whole: description, every subtask at every depth (closed ones too), where it is stored" },
	{
		command: "history <ref> [--days N]",
		answers:
			"the task's history from the vault's git (its hourly backups of the tasks file), the last N days (60; at most 400): since (when it first appears: the task's AGE, never how long it lies in its present place), inPlace (since when it is in the place it is in now: since, days as whole days, atLeast: true when days is a lower bound: it already lay there in the first backup read, or the backups bounding the move are more than a day apart), path (every place it lay in, oldest first, the last one its place now: place, date for a later day, part for a list of Soon, decideLater: true when it waited there by Decide later, from = when it got there, how: dayCame when its day came and nobody moved it (from is then that day whole), timePassed when the time it had passed undone and it went to its due day or Today by itself, moved: later or sooner against the place before; farther is today, This week, This month, Backlog, and a later day by how far off it is (nearer than a week is sooner than This week, nearer than a month sooner than This month); a repeating task's day moving on to its next occurrence is no move; being carried over on Today is no move; at most the last 12, pathMore counts the rest; a subtask's path is its task's), later and sooner (how many moves of each kind), postponed (times it was put off; postponedDays, the last 10), changed (its last change of status, place, day, title or steps), rolled (how many days it stood open on the day's list and was carried over to the next; rolledDays, the last 10), slotPassed (times a time it had passed undone), closed (when it was done or Won't do; null while open; the day its line says, closedOn, whole when it says one), firstPlanned (the first day it was planned for). A moment is { after, by }: between two saved versions; after null: already so in the first version read (at least since by); by null: only in the file as it stands, after the last backup. source: the versions read; history null with note when the vault keeps no history or no version shows the task",
	},
	{ command: "done [--since <day>] [--limit N] [--days N]", answers: "the closed tasks of Done with when each was closed (closed, since as history gives them; closedOn, the day its line says, before git), newest first, at most N (20), closed on or after <day> (YYYY-MM-DD, yesterday, -N); unknown: how many closed with no day on the line before the history read begins (left out)" },
	{
		command: "review [--days N]",
		answers:
			"a look back over the last N days up to today (7), from the vault's git, counted the same way every time: window (from, to, days); closed: done and wontDo counts, byProject and byLabel ({ name, done, wontDo }, most first), tasks (newest first, closedOn), unknownDay (closed with no known day, not counted); added: count, from (where each first appeared: inbox, today = straight onto the day's list, thisWeek, thisMonth, soon, backlog), stillOpen, closed, tasks (addedOn, from); moves: carried (days tasks stood open on the day's list and went on to the next) and postponed (a day moved later, a later list: This week to This month to Backlog, or taken off the day's list), tasks most moves first, each with carried, postponed, movesEver (over the whole history read); stuck: open tasks of This week / This month (or Soon) not moved (status, place or day, title, steps; labels, projects and headings inside a list don't count) since before the window, longest first: list, unchangedSince, unchangedDays (atLeast: no move in the history read); drifting: open tasks moved to later twice or more over the whole history read (not only the window), most first: later, lists (how many of those moves were to a farther list, not to a later day), where it is now (place, date, part), inPlace and path as history gives them; raised: tasks moved to sooner in the window (out of Backlog, This month to This week, onto a day), newest first: from, to, on. Lists are cut, more counts the rest; note: a stretch of more than a day in the window without a backup. Writes nothing",
	},
	{
		command: "conflicts",
		answers:
			"the conflict copies Obsidian Sync left beside the tasks file, oldest first: each with its device and time (at), the saved version it started from (base, null without a history), stale when it changed nothing since; apply: its changes to tasks the file left alone since the base, ask: its changes to tasks the file changed too, or every difference when base is null; each change with the task's title, what changed (added, removed, done, reopened, moved, edited, subtasks), the task in base, copy and now (the tasks file) as task answers it or null, and the copy's lines",
	},
	{ command: "add <text…> [--to <place>] [--section <name>] [--under <ref>] [--time HH:MM[-HH:MM]] [--project <name>]… [--label <name>]… [--note <markdown>]", answers: "a new task where the quick entry puts it: the end of Inbox by default, of a section with --section; --under: the last subtask of a task; --time: on the timeline of --to's day (today when left out); the text is only text: a field's mark in it (a project, a label tag, a date, a time, a repeat, the fold mark, a leading checkbox) is refused, naming the option to use; --note takes no checkbox line" },
	{ command: "rename <ref> <text…>", answers: "the title as typed, labels kept; give text (the title with its links whole) to keep a link" },
	{ command: "first-step <ref> <text…>", answers: "a new first subtask; the task folds to show it" },
	{ command: "subtasks <ref> <text> [<text>…]", answers: "new last subtasks in order, each argument one; a folded task stays folded" },
	{ command: "fold <ref> / unfold <ref>", answers: "the card shows its next step / all its subtasks" },
	{ command: "move <ref> <place> [--section <name>]", answers: "a list (inbox, backlog, soon, soon-far, soon-near, a Soon part's name): there as it is, never a task on a time (time <ref> none first); a day: due that day, no time; --section: into that section's end" },
	{ command: "time <ref> HH:MM[-HH:MM] [--day <day>] / time <ref> none", answers: "on the timeline (the task's own day, else today; a time before dayStart is that day's night, after midnight) / off it, its date kept" },
	{ command: "undate <ref>", answers: "the due date goes (not today's)" },
	{ command: "status <ref> open|in-progress|done|wont-do", answers: "the status of exactly that task (a folded task's step: its nextStep.ref); a repeat's done writes its next copy" },
	{ command: "section <ref> <name>|none [--new]", answers: "into a section of its own list, or out of every one; a name the list lacks only with --new, which takes the section of that name in any case when there is one" },
	{ command: "label <ref> <name> [--off]", answers: "the label on / off" },
	{ command: "assign <ref> <project> [--off] [--new] / assign <ref> none", answers: "a project added / taken off / made and given / every one taken off" },
	{ command: "describe <ref> <markdown> --desc <hash>", answers: "the task's own description lines replaced (the work trace and Контекст lines kept); --desc: its descHash as last read" },
	{ command: "note <ref> <text…> [--desc <hash>]", answers: "one point added after the task's own description lines; a text of several lines (a block of code) stays one point with its lines as typed, blank ones left out" },
	{ command: "context <ref> <text…> [--desc <hash>]", answers: "a Контекст line, last" },
	{ command: "trace <ref> [--dialog <link>] [--result <note>] [--stopped <text> --desc <hash>]", answers: "the work trace of work-on-task-with-agent: a dialog link, a result note, where the work stopped" },
	{
		command: "nest <ref> <parent-ref> [--before <step-ref>]",
		answers:
			"the task, with its subtasks and description, becomes a step of the parent: last, or right before one of the parent's steps (--before); the screen's drag into a card, its check and its write. The core takes the task's own projects off its line (a step's projects are its task's: give a result task its project on add) and opens a folded parent (fold it after, in the same pack, to keep it folded); its date stays on its line. A step put under its own task again is a reorder. Refused (notAllowed) where the screen refuses: under itself or its own step, a closed task, a task on a time (time <ref> none first), a parent in Inbox or Backlog for a dated task, a closed parent. The answer carries the parent after it (parent) and effects: projectsRemoved, parentUnfolded, repeatRemoved (a step has no repeat of its own)",
	},
	{
		command: "lift <step-ref> <place> [--section <name>]",
		answers:
			"a step taken out of its task to a list or a day (<place> as move), at the end of the part without a section or of --section: the screen's drag of a step out of a card; it keeps its subtasks and description and takes its task's projects; refused (notAllowed) for a task (move it), a closed or timed step, or a list the screen refuses (Inbox and Backlog take only a step of a task in Inbox, Backlog or undated Soon)",
	},
	{
		command: "repeat <ref> <rule> / repeat <ref> none",
		answers:
			"the task menu's Repeat page: the task repeats by the rule (set or replaced), or no more; only a whole task repeats: on a step the rule is written to the task it belongs to, which the answer is then about (before, after, effects.wholeTask its title); a closed task doesn't repeat (notAllowed). The rule in the product's words: every day, every 3 days, every week, every week on Mon, Wed, every 2 weeks on Mon, Fri, every month, every month on the 5th, every 2 months on the 5th, every 3 days when done (after done: counted from the day it is done), daily, weekly, monthly, or as a task's repeat is answered (On the 5th, Every 3 weeks after done); a week or a month without its days takes the task's day's. The core anchors it at the task's day and dates an undated task to its first day. In a pack: { do: repeat, task, rule }, rule null to take it off. The answer's after.repeat says the rule; anything else is badArgument listing the forms",
	},
	{
		command: "decide-later <ref> [<day>]",
		answers:
			"the task menu's Decide later: a task Max can't decide about now is put off, out of sight until its day, then stands in that day's Decide later section, last. Without a day the core picks it: about 3 days away, then 7, then 14 (from the task's last interval), a little chance in each run, so a dry run's day is not the real run's; <day>: tomorrow or later, that very day. The whole task goes, a step named or not (effects.wholeTask); its time and section are left. Any move, time, section or date set ends it. Refused (notAllowed): a closed or a repeating task. In a pack: { do: decide-later, task, to? }",
	},
	{ command: "apply <file | -> [--skip-stale]", answers: "a pack: { steps: [ { do, task?, item?, as?, …the command's options by name } ] }, all written at once or not at all, one undo step; --skip-stale leaves out the items whose task changed since the read" },
	{ command: "undo <pack>", answers: "takes back that pack (the id a write answered), whatever came since kept; undoConflict when its lines changed since: nothing written" },
	{ command: "journal [--limit N]", answers: "the last packs the program wrote, newest first: id, time, what each item did, undone" },
	{ command: "meta sync [--limit N]", answers: "Jarvis's metadata brought up to the open tasks (Jarvis/meta.json): new titles registered (seen today), entries of titles no open task has removed; the tasks whose estimates are missing or stale (set for another step), at most N (15), in all's order; duplicates: titles two open tasks share, which get none" },
	{
		command: "meta set <ref> [--minutes N|unknown] [--energy low|medium|high|unknown] [--place home|computer|phone|city|anywhere|unknown] [--who max|agent|unknown] [--by max|jarvis] / meta set -",
		answers:
			"the next step's estimates on an open task, only the fields given (- reads a JSON list [{ task, minutes?, energy?, place?, who?, by? }], one save); unknown (null in the list) records that the field is not known: reads list it under meta.unknown, and meta sync no longer lists the task as missing for it. --by: who gave the values, jarvis (a guess, by default) or max (his word); a guess never replaces a value Max gave while it is fresh (not stale): the answer names those fields under kept; reads list Max's fields under meta.byMax",
	},
	{ command: "meta clear <ref>", answers: "the task's estimates gone, seen kept" },
	{ command: "claude-link", answers: "{ link, cut? }: the claude:// link that opens a new Claude Code dialog in this vault with the prompt read from the standard input; cut when the prompt was over the link's limit (shorten it and ask again)" },
	{ command: "help", answers: "this" },
];

const HELP_OPTIONS: WireHelp["options"] = [
	{ option: "--vault <path>", means: "the vault; by default the one the program sits in, else ~/Obsidian; the tasks file and calendars are found from the plugin's settings there" },
	{ option: "--project <name>", means: "on today, day, week, soon, inbox, backlog, all: the screen's project filter, subprojects included; an unknown name is unknownProject with the closest names" },
	{ option: "--no-subprojects", means: "with --project or project: the project's own tasks alone" },
	{ option: "--no-project", means: "the panel's No project: the tasks without a project" },
	{ option: "--brief", means: "on today, day, week, soon, inbox, backlog, all, project, search: each task without description and subtasks (labels, nextStep, progress, trace and meta stay)" },
	{ option: "--history", means: "on every read that lists tasks (today, day, week, soon, inbox, backlog, all, project, search, task): each task with its history (history <ref> says what it holds) and the answer with historySource (none: why there is no history; a task no saved version shows has no history field); it reads the vault's git, so ask it only when the age, the time in a place, the path or the carrying over matters" },
	{ option: "--dry-run", means: "on every write, apply and undo: answers what it would write, writes nothing" },
	{ option: "--pretty", means: "indented JSON" },
];

const HELP_PLACES: WireHelp["places"] = [
	{ place: "inbox", means: "Inbox" },
	{ place: "backlog", means: "Backlog" },
	{ place: "soon", means: "the Soon column: tasks without a date; with Soon split, the task's part names which of the two columns" },
	{ place: "today", means: "today's list or timeline (the screen's header says Today)" },
	{ place: "day", means: "a later day, given in date: Max sees the task only in that day's column, never in Soon; say «на четверг», not «в Soon»" },
	{ place: "done", means: "Done" },
];

const HELP_STATUSES: WireHelp["statuses"] = [
	{ status: "open", means: "to do" },
	{ status: "inProgress", means: "in progress" },
	{ status: "done", means: "done" },
	{ status: "wontDo", means: "given up (Won't do)" },
];

const HELP_NOTES: readonly string[] = [
	"date is the day the task stands on: its slot's day, else today for Now, else its due date; due is its due date, only when it differs. A date is a plan, not a deadline: nothing is overdue.",
	"A task with a due date and a slot on another day shows on both days, as the screen shows it: in the due day's list and on the slot day's timeline (date is the slot's day in both), so week lists it twice.",
	"time.startsAt is the full moment: a day runs from dayStart to dayStart next morning, so a slot after midnight belongs to the night before. time.passed: the task rides the now line (an open task of today whose start has passed).",
	"decideLater on a task: Max put the decision about it off, the last interval in days; it waits for its day and is seen there in the section Decide later. The days it waits or stands there are not carried or postponed in the history and the review.",
	"A folded task (collapsed) shows its nextStep on its card and its timeline block, the task's own title small above it; Done closes the step. subtasks lists the open subtasks, the step marked next.",
	"With Soon split in two, every task lying in Soon has part: This month (later, the left column) or This week (sooner, the right one), a dated one too; a task the plugin dates into Soon goes to This week unless it is in This month.",
	"A ref names a task by its line, its section and its parents' lines: it survives other tasks' changes and goes stale when its own task (or a parent) changed: read again.",
	"Never parse or edit the tasks file: read and write by the program. A write answers pack (the id undo takes), and for each step what changed with the task before and after (after carries the fresh ref).",
	"In a pack, each step finds its task by the step before: one task may be named in any number of steps; @name names a task an earlier add made (as).",
	"Every write writes today's tidy too (tidied), as the plugin does.",
	"How long a task has been around, since when it lies where it lies and where it lay before, how often it was carried over and when it was closed: the tasks file keeps only the close's day (closedOn, written by the plugin since 0.4.247; none on older lines) and nothing else (no creation date, the day's tidy moves a past date to today); history, done and --history read them from the vault's git (its hourly backups), bounded by two backups, never guessed. history.since is the task's age; how long it has been in Backlog (or any place) is history.inPlace, and where it came from is history.path: never say the age as the time in a place. Without a git history they answer null and say so; a title rewritten by hand while the task moved starts a new history. meta.seen is only the day meta sync first registered the title: never an age.",
];
