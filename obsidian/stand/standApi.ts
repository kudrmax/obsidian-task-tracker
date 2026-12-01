import type { MountedScreen } from "../ui/engine/mount";
import type { Stop } from "../ui/engine/store";
import type { ListKey } from "./mockData";
import type { MemoryModel } from "../memoryCore";
import type { StandSource, WriteDelay } from "./standSource";

/** What the checks and a person debugging reach on `window.__tcStand`: the made-up tasks' file and the stand's switches; never the screen's own state. */
export interface StandApi {
	fileText(): string;
	/** What the screen opened elsewhere (`StandSource.opened`). */
	opened(): readonly string[];
	reset(): void;
	setDelay(delay: WriteDelay): void;
	addFromOutside(list: ListKey, title: string): void;
	moveFromOutside(title: string, list: ListKey, before: string | null): void;
	removeFromOutside(title: string): void;
	setLabels(names: readonly string[]): Promise<void>;
	/** The settings' Split Soon turned on or off: every open screen draws Soon as one column or two. */
	setSoonSplit(on: boolean): Promise<void>;
	/** Puts every open screen's ribbon at `stop`, as a scenario's setup. */
	setStop(stop: Stop): void;
	/** Chooses a made-up project in the device's filter (null: none): a change of context on every main screen, as the projects panel makes it. */
	setProject(project: string | null): Promise<void>;
	/** The assistant's question waiting answered with the task titled `title` and `reason`, or failed (null): the stand's model in memory (F262–F265). */
	answerAssistant(title: string | null, reason?: string): void;
	/** Find by topic's question waiting answered with the tasks titled `titles`: the stand's model in memory. */
	answerTopic(titles: readonly string[]): void;
	/** Rephrase's question waiting answered: each task titled as a key gets the key's value as its new title. */
	answerRephrase(titles: Readonly<Record<string, string>>): void;
	/** Split into subtasks' question waiting answered: each task titled as a key gets the key's subtasks. */
	answerSplit(subtasks: Readonly<Record<string, readonly string[]>>): void;
	/** Whether the assistant's question waits for its answer. */
	assistantAsked(): boolean;
	/** The titles the assistant's waiting question offers. */
	assistantCandidates(): readonly string[];
	/** Each open screen's stop, gesture slot, carried task, layer and the task its menu is open over (a check reads `menuOf` alone: whose menu a tap opened). */
	debug(): readonly object[];
}

/** The stand's reach over `source` and the screens open now: one for the stand plugin and the checks' page. */
export function standApi(source: StandSource, screens: () => readonly MountedScreen[], model: MemoryModel | null = null): StandApi {
	return {
		answerAssistant: (title, reason = "It changes the most.") => (title === null ? model?.fail() : model?.answer(title, reason)),
		answerTopic: (titles) => model?.answerTopic(titles),
		answerRephrase: (titles) => model?.answerRephrase(titles),
		answerSplit: (subtasks) => model?.answerSplit(subtasks),
		assistantAsked: () => model?.asked ?? false,
		assistantCandidates: () => model?.candidates() ?? [],
		fileText: () => source.fileText(),
		opened: () => source.opened(),
		reset: () => source.reset(),
		setDelay: (delay) => source.setDelay(delay),
		addFromOutside: (list, title) => source.addFromOutside(list, title),
		moveFromOutside: (title, list, before) => source.moveFromOutside(title, list, before),
		removeFromOutside: (title) => source.removeFromOutside(title),
		setLabels: (names) => source.setLabels(names),
		setSoonSplit: (on) => source.setSoonSplit(on),
		setStop: (stop) => screens().forEach((screen) => screen.store.getState().setStop(stop)),
		setProject: (project) => source.port.chooseProject(project),
		debug: () =>
			screens().map((screen) => {
				const { stop, gesture, lifted, layers, entry, pending, dayOffset, menuLifted, selected } = screen.store.getState();
				const menu = layers.find((layer) => layer.kind === "menu");
				return { stop, gesture, lifted, layer: layers[layers.length - 1]?.kind ?? null, menuOf: menu?.kind === "menu" ? menu.id : null, entry, pending, dayOffset, menuLifted, selected };
			}),
	};
}
