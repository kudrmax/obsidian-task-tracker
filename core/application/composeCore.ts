import { CalendarServiceImpl } from "./CalendarServiceImpl";
import { CALENDAR_SOURCES } from "./calendarFile";
import { AssistantServiceImpl } from "./assistant/AssistantServiceImpl";
import type { HostModels } from "./assistant/model";
import type { AssistantService, CalendarService, CalendarSource, DayService, SettingsService, TaskService, UndoService, UndoState, WorkCalendarSetup } from "./contracts";
import { descriptionTrace } from "../domain/description";
import { titleKey } from "./taskKeys";
import { repeatNamed } from "./repeatWords";
import { typedStructure } from "./typedText";
import { promptLink } from "./discussInClaude";
import { SettingsServiceImpl } from "./SettingsServiceImpl";
import { DayServiceImpl } from "./DayServiceImpl";
import { AgentReads } from "./agent/AgentReads";
import { AgentWrites } from "./agent/AgentWrites";
import { type ConflictFiles, NO_CONFLICT_FILES } from "./agent/conflictWire";
import { ScreenSettingsImpl } from "./ScreenSettingsImpl";
import type { EventFeed, EventFile } from "./EventSource";
import { type Clock, NO_PROJECTS, type Projects, type ProjectsScreenStore, type Random, type SettingsStore, type TaskFileStore, type Ticker, type Timers } from "./ports";
import { SyncConflicts } from "./syncConflicts";
import { TaskHistories } from "./taskHistory";
import { AGENT_DROPS } from "./agentDrops";
import { TaskRules } from "./TaskRules";
import { TextTaskFile } from "./TextTaskFile";
import { TaskServiceImpl } from "./TaskServiceImpl";
import { UndoHistory } from "./UndoHistory";
import { TaskIdentity } from "./TaskIdentity";

/** What a host gives the core: its files, its settings, its time. */
export interface CorePorts {
	readonly tasksFile: TaskFileStore;
	readonly settings: SettingsStore;
	readonly clock: Clock;
	readonly random: Random;
	readonly ticker: Ticker;
	readonly timers: Timers;
	/** Each calendar's file, at the path `calendarPath` gives it. */
	readonly calendarFiles: Readonly<Record<CalendarSource, EventFile>>;
	/** What writes the files from elsewhere: Google's API. */
	readonly feeds: readonly EventFeed[];
	/** Asks the phone for fresh work events. */
	readonly work: Pick<WorkCalendarSetup, "export">;
	/** The host is the phone: only there do the phone's and Google's files meet, so only there the old choice of calendars is carried over. */
	readonly isPhone: () => boolean;
	/** The notes that had the project tag, which the one move to projects attaches; none when left out. */
	readonly projects?: Projects;
	/** What this device keeps of the Projects screen; kept in memory when left out. */
	readonly projectsScreen?: ProjectsScreenStore;
	/** The tasks file as it stands, before the reads tidy it: what the agents' program edits by; left out, the file as read. */
	readonly storedTasks?: () => Promise<string | null>;
	/** The models this host serves and how it asks them; none when left out (the door, the phone plugin). */
	readonly models?: HostModels;
	/** The host draws the Rows view mode: offered and kept only where it does (Decision 176): the iPhone app, not the plugin. */
	readonly drawsRows: boolean;
	/**
	 * The vault's absolute folder, where Discuss in Claude opens a Claude Code session (Obsidian's file system adapter's
	 * base path); null or left out for a vault without one, as on the phone: only Copy prompt (issue #103).
	 */
	readonly vaultFolder?: () => string | null;
	/** The conflict copies Sync left beside the tasks file and the file's saved history; none when left out. */
	readonly conflictFiles?: ConflictFiles;
	/** The undo steps a host kept, to start from (the agents' program's journaled pack, as the door's context); none when left out. */
	readonly history?: UndoState;
	/** `Jarvis/meta.json` as stored, which the agents' program's reads join on the tasks; none when left out. */
	readonly agentMeta?: () => Promise<string | null>;
	/**
	 * The tasks file has caught up with the other devices (Obsidian Sync's first run since the start or the return ended),
	 * so the day's tidy may write it (#124); always, when left out.
	 */
	readonly fileFresh?: () => boolean;
}

/** The services every frontend talks to. */
export interface Core {
	readonly tasks: TaskService;
	readonly days: DayService;
	readonly undo: UndoService;
	readonly calendars: CalendarService;
	readonly assistant: AssistantService;
	/** The settings tab's service: a Soon part renamed renames its heading in the tasks file too. */
	readonly settings: SettingsService;
	/** The agents' program's answers, over these very services. */
	readonly agent: AgentReads;
	/** The agents' program's writes, through these very services. */
	readonly agentWrites: AgentWrites;
	/** The undo steps as plain data, for a host that keeps them between runs. */
	undoState(): UndoState;
}

/** The services over a host's ports: the one place they are put together, the calendars in the order they are read. */
export function composeCore(ports: CorePorts): Core {
	const identity = new TaskIdentity();
	const undo = new UndoHistory(ports.tasksFile, identity, ports.history);
	/** A task's menu offers AI first step while the assistant serves a model for it: asked of the assistant made below. */
	const servesTask = (): boolean => assistant.offers("task").length > 0;
	const tasks = new TaskServiceImpl(ports.tasksFile, ports.settings, ports.clock, undo, ports.projects, ports.projectsScreen, identity, ports.drawsRows, servesTask, () => ({ folder: ports.vaultFolder?.() ?? null }), ports.random, ports.fileFresh);
	const files = CALENDAR_SOURCES.map((source) => ports.calendarFiles[source]);
	const days = new DayServiceImpl(ports.clock, ports.settings, tasks, ports.ticker, ports.timers);
	const calendars = new CalendarServiceImpl(files, ports.feeds, ports.clock, ports.settings, ports.timers, ports.work, { canMigrate: ports.isPhone });
	const assistant = new AssistantServiceImpl({ tasks, steps: undo, settings: ports.settings, timers: ports.timers, models: ports.models });
	const legacy = ports.projects ?? NO_PROJECTS;
	const readingRules = new TaskRules(ports.settings, ports.clock, null, false, { list: () => legacy.list(), ready: () => legacy.ready?.() ?? true });
	const conflictRules = new SyncConflicts(readingRules);
	const readerOf = (text: string, at: Date) => composeCore({ ...ports, tasksFile: new TextTaskFile(text), storedTasks: async () => text, clock: { now: () => at }, conflictFiles: undefined, agentMeta: undefined }).agent;
	const agent = new AgentReads({
		tasks,
		days,
		calendars,
		assistant,
		screenSettings: new ScreenSettingsImpl(ports.settings),
		clock: ports.clock,
		storedTasks: ports.storedTasks ?? (() => ports.tasksFile.read()),
		conflictFiles: ports.conflictFiles ?? NO_CONFLICT_FILES,
		conflictRules,
		historyRules: new TaskHistories(readingRules),
		readerOf,
		traceOf: descriptionTrace,
		promptLink,
		titleKey,
		...(ports.agentMeta && { metaText: ports.agentMeta }),
	});
	const settings = new SettingsServiceImpl(ports.settings, tasks);
	const agentWrites = new AgentWrites({ tasks, days, undo, reads: agent, clock: ports.clock, text: () => ports.tasksFile.read(), undoState: () => undo.state, titleKey, drops: AGENT_DROPS, typedStructure: (text, as) => typedStructure(text, ports.settings.get(), as), repeatNamed });
	return { tasks, days, undo, calendars, assistant, settings, agent, agentWrites, undoState: () => undo.state };
}
