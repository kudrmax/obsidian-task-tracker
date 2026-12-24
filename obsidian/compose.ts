import { FileSystemAdapter, Notice, Platform, type App } from "obsidian";
import { calendarPath } from "../core/application/calendarFile";
import { composeCore, type Core } from "../core/application/composeCore";
import { tasksFilePath } from "../core/application/documentText";
import type { CalendarSource, GoogleAccount, HostModels, TransportLoader, WorkCalendarSetup } from "../core/application/contracts";
import { GoogleAccountService } from "../core/application/GoogleAccountService";
import { systemClock, systemRandom, type Clock, type SettingsStore, type Ticker, type Timers } from "../core/application/ports";
import { CalendarFileSource } from "./infrastructure/CalendarFileSource";
import { GoogleAuth } from "./infrastructure/GoogleAuth";
import { GoogleCalendarApi } from "./infrastructure/GoogleCalendarApi";
import { GoogleCalendarFeed } from "./infrastructure/GoogleCalendarFeed";
import { browserLoginDeps, GoogleRedirectLogin } from "./infrastructure/GoogleRedirectLogin";
import { requestToken } from "./infrastructure/GoogleToken";
import { obsidianHttp } from "./infrastructure/ObsidianHttp";
import { ObsidianSync } from "./infrastructure/ObsidianSync";
import { PhoneCalendarRefresh } from "./infrastructure/PhoneCalendarRefresh";
import { SyncRoundTrip } from "./infrastructure/SyncRoundTrip";
import { SyncCaughtUp, type ShowSignal } from "./infrastructure/SyncCaughtUp";
import { SyncWait, type LeaveSignal } from "./infrastructure/SyncWait";
import { VaultPathWatcher } from "./infrastructure/VaultPathWatcher";
import { VaultTaskFileStore } from "./infrastructure/VaultTaskFileStore";
import { LocalProjectsScreenStore } from "./infrastructure/LocalProjectsScreenStore";
import { ObsidianNoteIndex, VaultProjects } from "./infrastructure/VaultProjects";
import { WorkCalendarExportScript } from "./infrastructure/WorkCalendarExportScript";
import { WorkCalendarShortcut, type WorkCalendarShortcutHost } from "./infrastructure/WorkCalendarShortcut";

export interface Services extends Core {
	readonly google: GoogleAccount;
	readonly work: WorkCalendarSetup;
	/** Google's answer from the obsidian:// handler, turned into the refresh token. */
	receiveLogin(params: Record<string, string>): Promise<void>;
	/** Keeps the work calendar export in the plugin's folder for Scriptable. Returns the unsubscribe. */
	keepWorkExportInstalled(): () => void;
	/** The iPhone app's Sync button: runs Obsidian Sync and, on the phone, hands back to the app with the result. */
	syncForApp(): void;
	/** Drops a wait under way, when the plugin unloads. */
	stopSyncForApp(): void;
	/** Stops watching Sync for the day's tidy (#124), when the plugin unloads. */
	stopWatchingSync(): void;
}

export interface ServicesHost {
	readonly pluginDir: string;
	readonly shortcuts: WorkCalendarShortcutHost;
}

export function createServices(app: App, host: ServicesHost, settings: SettingsStore, clock: Clock = systemClock): Services {
	const token = (fields: Record<string, string>) => requestToken(obsidianHttp, settings.get().google.clientId, settings.get().google.clientSecret, fields);
	const login = new GoogleRedirectLogin(browserLoginDeps(token));
	const auth = new GoogleAuth(settings, login, token, clock);
	const googleApi = new GoogleCalendarApi(auth, settings, clock, obsidianHttp);
	const watcher = new VaultPathWatcher(app.vault);
	const calendarFile = (source: CalendarSource) => new CalendarFileSource(source, () => calendarPath(source, settings.get()), app.vault.adapter, watcher);
	const calendarFiles = { google: calendarFile("google"), iphone: calendarFile("iphone"), work: calendarFile("work") };
	const googleFeed = new GoogleCalendarFeed(googleApi, auth, app.vault.adapter, settings, clock);
	const workExport = new WorkCalendarExportScript(app.vault.adapter, host.pluginDir, settings);
	const workShortcut = new WorkCalendarShortcut(host.shortcuts);
	const phoneRefresh = new PhoneCalendarRefresh({ host: host.shortcuts, readIphone: () => calendarFiles.iphone.read().catch(() => null), shortcut: workShortcut, clock, timers: windowTimers });
	const sync = new ObsidianSync(app);
	const syncRoundTrip = new SyncRoundTrip({ host: { ...host.shortcuts, notice: showNotice }, sync, wait: new SyncWait(sync, windowTimers, documentHidden) });
	const caughtUp = new SyncCaughtUp(sync, windowTimers, documentShown, clock, windowTicker, () => void core.tasks.normalize().catch((e: unknown) => console.error(e)));
	const work: WorkCalendarSetup = { scriptableLoader: () => workExport.loader, export: () => phoneRefresh.export() };
	const tasksPath = () => tasksFilePath(settings.get()) ?? "";
	const projects = new VaultProjects(new ObsidianNoteIndex(app, tasksPath), () => settings.get().projectTag, (listener) => settings.onChange(listener));
	const core = composeCore({
		tasksFile: new VaultTaskFileStore(app, tasksPath),
		settings,
		clock,
		random: systemRandom,
		ticker: windowTicker,
		timers: windowTimers,
		calendarFiles,
		feeds: [googleFeed],
		work,
		isPhone: () => host.shortcuts.isPhone,
		vaultFolder: () => (Platform.isDesktopApp && app.vault.adapter instanceof FileSystemAdapter ? app.vault.adapter.getBasePath() : null),
		projects,
		projectsScreen: new LocalProjectsScreenStore(app),
		models: hostModels(app, host.pluginDir),
		drawsRows: false,
		fileFresh: () => caughtUp.fresh(),
	});
	return {
		...core,
		google: new GoogleAccountService(auth),
		work,
		receiveLogin: (params) => login.receive(params),
		keepWorkExportInstalled: () => workExport.keepInstalled(),
		syncForApp: () => syncRoundTrip.run(),
		stopSyncForApp: () => syncRoundTrip.stop(),
		stopWatchingSync: () => caughtUp.dispose(),
	};
}

/**
 * The models this host asks: Claude on the Mac only (its SDK needs Node's child_process, which the phone lacks). The SDK
 * loads at the first question or the first look at the Assistant page, never at the plugin's start.
 */
function hostModels(app: App, pluginDir: string): HostModels {
	const mac = Platform.isDesktopApp && Platform.isMacOS;
	const transports: Record<string, TransportLoader> = {
		/** A model every platform reaches (a local one over HTTP) goes here, outside the Mac's part. */
		...(mac ? { claude: () => import("./infrastructure/assistant/ClaudeTransport").then((m) => new m.ClaudeTransport(absolute(app, pluginDir))) } : {}),
	};
	return { ids: Object.keys(transports), transport: (id) => transports[id] };
}

/** A vault path as the file system has it: the desktop's adapter knows the vault's folder. */
function absolute(app: App, path: string): string {
	const adapter = app.vault.adapter as { getBasePath?: () => string };
	return adapter.getBasePath ? `${adapter.getBasePath()}/${path}` : path;
}

/** The window's interval timer. */
const windowTicker: Ticker = {
	every: (ms, tick) => {
		const id = window.setInterval(tick, ms);
		return () => window.clearInterval(id);
	},
};

/** A notice kept until hidden. */
function showNotice(text: string): () => void {
	const notice = new Notice(text, 0);
	return () => notice.hide();
}

/** iOS hides the page when Obsidian leaves the screen: back to the app, home or another app. */
const documentHidden: LeaveSignal = {
	onLeave: (listener) => {
		const changed = () => {
			if (document.hidden) listener();
		};
		document.addEventListener("visibilitychange", changed);
		return () => document.removeEventListener("visibilitychange", changed);
	},
};

const documentShown: ShowSignal = {
	onShow: (listener) => {
		const changed = () => {
			if (!document.hidden) listener();
		};
		document.addEventListener("visibilitychange", changed);
		return () => document.removeEventListener("visibilitychange", changed);
	},
};

/** The window's one-shot timers. */
const windowTimers: Timers = { set: (fn, ms) => window.setTimeout(fn, ms), clear: (id) => window.clearTimeout(id) };
