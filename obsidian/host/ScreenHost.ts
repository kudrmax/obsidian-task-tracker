import { type App, Component, MarkdownRenderer, Notice, Platform, type Plugin, type WorkspaceLeaf } from "obsidian";
import type { CalendarPoll, ScreenSettingsStore } from "../../core/application/contracts";
import type { CorePort } from "../adapters/CorePort";
import type { DeviceSettings } from "../adapters/DeviceSettings";
import type { TrackpadFingers } from "../ui/engine/gestures/trackpadFollow";
import { trackpadFingers } from "../infrastructure/trackpad";
import { KEYS } from "../ui/engine/keys";
import type { MountedScreen } from "../ui/engine/mount";
import { clearPriorityColors } from "../ui/paint/priorityColors";
import { showScreenPaint } from "../ui/paint/screenPaint";
import { addWindowDocument } from "../ui/paint/windowDocuments";
import type { AnswerPlace } from "./AssistantAnswers";
import { detectHaptics, type HapticsHost } from "./haptics";
import { type LeafLook, leafFor, ScreenLeaf } from "./ScreenLeaf";
import { ScreenMounts } from "./ScreenMounts";
import { vaultNotes } from "./vaultNotes";

/** What a host's screens draw from: the port and what the device keeps, opened once, at the first screen. */
export interface ScreenSource {
	readonly port: CorePort;
	readonly device: DeviceSettings;
}

export interface ScreenHostOptions {
	readonly look: LeafLook;
	readonly source: () => Promise<ScreenSource>;
	/** The labels and card size painted on every window's body. */
	readonly paint: ScreenSettingsStore;
	/** Each leaf's screen once mounted: the stand stands it at its step. */
	readonly opened?: (screen: MountedScreen) => void;
}

/**
 * The host, assembled once (Decision 142): everything the screen needs from Obsidian, for the plugin and the stand alike.
 * It registers the leaf, the key table as commands, the paint on every window (pop-outs too), macOS's fingers on the
 * trackpad and their end, and mounts every screen (`ScreenMounts`) over the one source; all of it ends with the plugin.
 */
export class ScreenHost {
	readonly look: LeafLook;
	private ready: Promise<ScreenMounts> | null = null;
	private assembled: ScreenMounts | null = null;
	private fingers: TrackpadFingers & { dispose(): void } | null = null;
	private poll: CalendarPoll | null = null;
	private ended = false;

	constructor(
		private readonly plugin: Plugin,
		private readonly options: ScreenHostOptions,
	) {
		this.look = options.look;
	}

	load(): void {
		const plugin = this.plugin;
		this.paint();
		this.followWindows();
		const Leaf = leafFor(this.look);
		plugin.registerView(this.look.type, (leaf) => new Leaf(leaf, this));
		for (const key of KEYS) plugin.addCommand({ id: key.id, name: key.name, checkCallback: (checking) => this.onActiveLeaf(checking, (leaf) => leaf.runKey(key.id)) });
		plugin.register(() => this.end());
	}

	/** Obsidian's app the host serves. */
	get app(): App {
		return this.plugin.app;
	}

	/** The screens' mounts, once the source is open and the fingers are heard (or known not to be); never, once the plugin ended before they were. */
	mounts(): Promise<ScreenMounts> {
		this.ready ??= this.assemble();
		return this.ready;
	}

	/** Where the assistant's answer is drawn once it comes (F264): the window in front, over the host's port and parts. */
	async answerPlace(): Promise<AnswerPlace> {
		const mounts = await this.mounts();
		return { port: mounts.parts.port, host: mounts.answerHost(), doc: activeDocument };
	}

	/** Every screen open now, in a leaf or a note's block. */
	openScreens(): readonly MountedScreen[] {
		return this.assembled?.open ?? [];
	}

	/** A leaf's screen just mounted. */
	opened(screen: MountedScreen): void {
		this.options.opened?.(screen);
	}

	unmount(screen: MountedScreen | null): void {
		if (!screen) return;
		void this.ready?.then((mounts) => mounts.unmount(screen));
	}

	/** The leaf, revealed: the one already open (F2), or a new one; in a new window when asked. */
	async open(popout = false): Promise<WorkspaceLeaf> {
		const workspace = this.plugin.app.workspace;
		const leaf = popout ? workspace.openPopoutLeaf() : (workspace.getLeavesOfType(this.look.type)[0] ?? workspace.getLeaf(true));
		await leaf.setViewState({ type: this.look.type, active: true });
		await workspace.revealLeaf(leaf);
		return leaf;
	}

	/** Every open leaf draws its screen anew. */
	async redrawLeaves(): Promise<void> {
		await Promise.all(this.plugin.app.workspace.getLeavesOfType(this.look.type).map((leaf) => (leaf.view instanceof ScreenLeaf ? leaf.view.remount() : undefined)));
	}

	private async assemble(): Promise<ScreenMounts> {
		const [source, fingers] = await Promise.all([this.options.source(), trackpadFingers(this.plugin.app, this.plugin), stylesLaid(document)]);
		if (this.ended) {
			fingers?.dispose();
			source.port.dispose();
			return new Promise<ScreenMounts>(() => undefined);
		}
		this.fingers = fingers;
		const app = this.plugin.app;
		const mounts = new ScreenMounts({
			port: source.port,
			device: source.device,
			app,
			haptics: detectHaptics(window as unknown as HapticsHost),
			markdown: (text, el, sourcePath) => {
				const component = new Component();
				component.load();
				void MarkdownRenderer.render(app, text, el, sourcePath, component);
				/** A note's link opens in a new tab, as a link in a note does; an address goes to the browser by itself. */
				const openLink = (event: MouseEvent) => {
					const link = (event.target as Element | null)?.closest?.("a.internal-link");
					const target = link?.getAttribute("data-href") ?? link?.getAttribute("href");
					if (!target) return;
					event.preventDefault();
					void app.workspace.openLinkText(target, sourcePath, "tab");
				};
				el.addEventListener("click", openLink);
				return () => {
					el.removeEventListener("click", openLink);
					component.unload();
					el.empty();
				};
			},
			notice: (text) => new Notice(text),
			desk: !Platform.isMobile,
			fingers: this.fingers,
			notes: vaultNotes(app),
		});
		this.assembled = mounts;
		this.keepCalendarsFresh(source.port, mounts);
		return mounts;
	}

	/**
	 * The calendars' events kept fresh while a screen is in sight (F109, Decision 170): the core's polling at the settings'
	 * refresh interval; woken when a window gets the focus or Obsidian comes back, a tick missed off screen caught up when
	 * a leaf comes to the front.
	 */
	private keepCalendarsFresh(port: CorePort, mounts: ScreenMounts): void {
		const poll = port.keepFresh(() => !mounts.anyShown);
		this.poll = poll;
		const { workspace } = this.plugin.app;
		const wakeOn = (win: Window) => {
			this.plugin.registerDomEvent(win, "focus", () => poll.wake());
			this.plugin.registerDomEvent(win.document, "visibilitychange", () => {
				if (!win.document.hidden) poll.wake();
			});
		};
		wakeOn(window);
		this.plugin.registerEvent(workspace.on("window-open", (win) => wakeOn(win.win)));
		this.plugin.registerEvent(workspace.on("active-leaf-change", () => poll.catchUp()));
	}

	private end(): void {
		this.ended = true;
		this.poll?.stop();
		this.poll = null;
		void this.ready?.then((mounts) => {
			mounts.dispose();
			mounts.parts.port.dispose();
		});
		this.fingers?.dispose();
		this.fingers = null;
	}

	/** The settings' labels on every window's body, as they change. */
	private paint(): void {
		const show = () => showScreenPaint(this.options.paint.get());
		show();
		this.plugin.register(this.options.paint.onChange(show));
		this.plugin.register(clearPriorityColors);
	}

	/** A pop-out window gets the paint the main one has: a leaf or a note's block moved there draws as here (F5). */
	private followWindows(): void {
		const { workspace } = this.plugin.app;
		const closings = new Map<Document, () => void>();
		const open = (doc: Document) => {
			if (doc !== document && !closings.has(doc)) closings.set(doc, addWindowDocument(doc));
		};
		workspace.iterateAllLeaves((leaf) => open(leaf.view.containerEl.ownerDocument));
		this.plugin.registerEvent(workspace.on("window-open", (win) => open(win.doc)));
		this.plugin.registerEvent(
			workspace.on("window-close", (win) => {
				closings.get(win.doc)?.();
				closings.delete(win.doc);
			}),
		);
		this.plugin.register(() => closings.forEach((close) => close()));
	}

	private onActiveLeaf(checking: boolean, run: (leaf: ScreenLeaf) => void): boolean {
		const leaf = this.plugin.app.workspace.getActiveViewOfType(ScreenLeaf);
		if (!leaf || leaf.getViewType() !== this.look.type) return false;
		if (!checking) run(leaf);
		return true;
	}
}

/** A token of the stylesheet's (`styles.css`, the `body` block): set on the body once Obsidian has laid the stylesheet in. */
const STYLE_TOKEN = "--tc-card-h";
/** How many frames the first screen waits for the stylesheet, about two seconds: past that it mounts as it is. */
const STYLE_WAIT_FRAMES = 120;

/**
 * Resolves once the plugin's stylesheet is on the page (#164): a plugin turned off and on again (every update) is loaded
 * before Obsidian lays its stylesheet in, and a screen drawn then opened its calendar at the day's first hour, its one
 * scroll to the now line made before the rules placed it.
 */
function stylesLaid(doc: Document): Promise<void> {
	const view = doc.defaultView;
	return new Promise((resolve) => {
		const look = (left: number) => {
			if (!view || left <= 0 || view.getComputedStyle(doc.body).getPropertyValue(STYLE_TOKEN).trim() !== "") return resolve();
			view.requestAnimationFrame(() => look(left - 1));
		};
		look(STYLE_WAIT_FRAMES);
	});
}
