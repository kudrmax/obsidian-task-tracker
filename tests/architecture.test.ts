import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { doorMethods } from "../core/application/PhoneCalls";

const ROOT = resolve(__dirname, "..");

type Layer = "domain" | "application" | "infrastructure" | "ui" | "phone" | "settings" | "root" | "stand" | "host" | "adapters" | "agentReads" | "agentMain";

/** Obsidian's own packages: the app provides them at run time (`external` in esbuild.config.mjs). */
const OBSIDIAN_PACKAGES = ["obsidian", "@codemirror/state", "@codemirror/view"];

/**
 * The view's libraries, the stack the UI is built on (docs/superpowers/specs/2026-11-16-ui-standard-stack.md, «The
 * stack»): drawing and gestures only, no layer of ours. Named one by one, by the exact entry the UI imports.
 */
const UI_PACKAGES = ["react", "react/jsx-runtime", "react-dom", "react-dom/client", "zustand", "zustand/vanilla", "zustand/react/shallow", "motion/react", "@use-gesture/react", "@tanstack/react-virtual", "@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities", "@floating-ui/react"];

/**
 * The engine's port over the core (`CorePort`, the plan's step 5): its own layer between the two, which turns the engine's
 * words into the core's and back and decides nothing.
 */
const ADAPTERS = "obsidian/adapters/";
/** The core over a tasks file in memory: the stand's and the checks' composition, as `obsidian/compose.ts` is the plugin's. */
const MEMORY_CORE = "obsidian/memoryCore.ts";
/** The engine's port, the one file of the engine the adapters see. */
const ENGINE_PORT = "obsidian/ui/engine/port.ts";
/**
 * The host (Decision 142): what the screen needs from Obsidian, assembled once for the plugin and the stand; it may reach
 * the engine, the adapters and the trackpad's module, and of the core the contract alone.
 */
const HOST = "obsidian/host/";

/** The agents' program (`agent/`): its composition over Node's files, as `obsidian/compose.ts` is the plugin's. */
const AGENT_ROOT = ["agent/compose.ts", "agent/nodePorts.ts"];

function layerOf(file: string): Layer | null {
	if (["obsidian/main.ts", "obsidian/compose.ts", "obsidian/settingsFile.ts", MEMORY_CORE, ...AGENT_ROOT].includes(file)) return "root";
	if (file === "agent/main.ts") return "agentMain";
	if (file.startsWith("core/application/agent/")) return "agentReads";
	if (file === "core/settings.ts") return "settings";
	if (file.startsWith("obsidian/stand/")) return "stand";
	if (file.startsWith(HOST)) return "host";
	if (file.startsWith(ADAPTERS)) return "adapters";
	const m = /^(?:core|obsidian)\/(domain|application|infrastructure|ui|phone)\//.exec(file);
	return m ? (m[1] as Layer) : null;
}

/** The folder each layer lives in: the core (`core/`) or the Obsidian frontend (`obsidian/`). */
const HOME: Readonly<Record<string, string>> = { domain: "core", application: "core", phone: "core", ui: "obsidian", infrastructure: "obsidian", stand: "obsidian" };

const under = (target: string, dir: string): boolean => target.startsWith(`${HOME[dir]}/${dir}/`);

/** What the iOS app's entry may use besides the contract: the door, which reaches the same rules the services write with. */
const PHONE_DOOR = "core/application/PhoneDoor.ts";

/** The trackpad's native module (Decision 126): it reads nothing of the core, so the stand takes it too. */
const STAND_TRACKPAD = "obsidian/infrastructure/trackpad/";

/** What a layer may import: a path in the repository, or a package's name. */
const MAY_IMPORT: Readonly<Record<Layer, (target: string) => boolean>> = {
	domain: (t) => under(t, "domain"),
	application: (t) => under(t, "domain") || under(t, "application") || t === "core/settings.ts",
	infrastructure: (t) => !under(t, "ui") && !under(t, "phone") && layerOf(t) !== "root",
	ui: (t) => under(t, "ui") || t === "core/application/contracts.ts" || OBSIDIAN_PACKAGES.includes(t) || UI_PACKAGES.includes(t),
	phone: (t) => under(t, "phone") || t === "core/application/contracts.ts" || t === PHONE_DOOR,
	/** The program's answers map the screens' reads into its words: the contract only, and their own wire. */
	agentReads: (t) => t === "core/application/contracts.ts" || t.startsWith("core/application/agent/"),
	/** argv in, the answer out: the contract only, as a frontend talks to the core. */
	agentMain: (t) => t === "core/application/contracts.ts",
	settings: (t) => under(t, "domain"),
	root: (t) => !under(t, "stand"),
	/** `CorePort`: the contract and the engine's port; nothing else of the core or the engine. */
	adapters: (t) => t.startsWith(ADAPTERS) || t === "core/application/contracts.ts" || t === ENGINE_PORT,
	/** The host: the engine and the rest of the plugin's UI, the adapters, the trackpad's module, the contract; nothing of the stand. */
	host: (t) => t.startsWith(HOST) || under(t, "ui") || t.startsWith(ADAPTERS) || t.startsWith(STAND_TRACKPAD) || t === "core/application/contracts.ts" || OBSIDIAN_PACKAGES.includes(t),
	/**
	 * The stand (`obsidian/stand`, docs/superpowers/specs/2026-11-18-ui-engine.md): the engine mounted by the plugin's host
	 * (Decision 142) over `CorePort` and the core over its made-up file in memory (Decision 143), never a module of the core
	 * itself; nothing imports it. Of the infrastructure only the trackpad's native module, as the plugin gets it (Decision 126).
	 */
	stand: (t) => under(t, "stand") || under(t, "ui") || t.startsWith(HOST) || t.startsWith(STAND_TRACKPAD) || t.startsWith(ADAPTERS) || t === MEMORY_CORE || OBSIDIAN_PACKAGES.includes(t) || UI_PACKAGES.includes(t),
};

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const DECLARATION = /\.d\.[cm]?ts$/;

function files(dir: string): string[] {
	return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
		const path = `${dir}/${entry.name}`;
		return entry.isDirectory() ? files(path) : [path];
	});
}

const isSource = (file: string): boolean => SOURCE.test(file) && !DECLARATION.test(file);

const IMPORT_FORMS = [
	/\b(?:import|export)\b[^"'`;]*?\bfrom\s*["']([^"']+)["']/g,
	/^\s*import\s*["']([^"']+)["']/gm,
	/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
];

function withoutComments(text: string): string {
	return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** The import as the rule reads it: a repository path for a relative one, the package's name otherwise. */
function target(file: string, specifier: string): string {
	if (!specifier.startsWith(".")) return specifier;
	const path = relative(ROOT, resolve(ROOT, dirname(file), specifier.replace(/\?raw$/, "")));
	if (/\.\w+$/.test(path)) return path;
	const candidates = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"].flatMap((ext) => [`${path}.${ext}`, `${path}/index.${ext}`]);
	return candidates.find((c) => existsSync(join(ROOT, c))) ?? `${path}.ts`;
}

function importsOf(file: string): string[] {
	const text = withoutComments(readFileSync(join(ROOT, file), "utf8"));
	const found = IMPORT_FORMS.flatMap((form) => [...text.matchAll(form)].map((m) => target(file, m[1])));
	return [...new Set(found)];
}

/** The sources: the core but its build (`core/build.mjs`, `core/task-calendar-phone.js`), and the Obsidian frontend. */
const SOURCE_DIRS = ["core/domain", "core/application", "core/phone", "obsidian"];
/** The program's sources: everything in `agent/` but its build script and its build. */
const AGENT_BUILD = ["agent/build.mjs", "agent/obsidian-task-calendar.mjs"];
const AGENT_FILES = files("agent").filter((file) => !AGENT_BUILD.includes(file));
const FILES = [...SOURCE_DIRS.flatMap(files), ...AGENT_FILES, "core/settings.ts"].filter(isSource);

function violations(): string[] {
	return FILES.flatMap((file) => {
		const layer = layerOf(file)!;
		return importsOf(file)
			.filter((t) => !MAY_IMPORT[layer](t))
			.map((t) => `${file} → ${t}`);
	});
}

describe("the layers", () => {
	it("knows the layer of every source file", () => {
		expect(FILES.filter((file) => layerOf(file) === null)).toEqual([]);
	});

	it("reads every form of import it guards", () => {
		expect(importsOf("core/application/contracts.ts")).toContain("core/domain/Repeat.ts");
		expect(importsOf("obsidian/main.ts")).toEqual(expect.arrayContaining(["obsidian", "obsidian/ui/settings/SettingsTab.ts", "obsidian/host/ScreenHost.ts"]));
		expect(importsOf("obsidian/infrastructure/WorkCalendarExportScript.ts")).toContain("scriptable/work-calendar-export.js");
	});

	it("crosses no layer", () => {
		expect(violations()).toEqual([]);
	});
});

describe("the guard itself", () => {
	it("scans every file of the sources: a source of a known layer, or a declaration", () => {
		expect([...SOURCE_DIRS.flatMap(files), ...AGENT_FILES, "core/settings.ts"].filter((file) => !isSource(file) && !DECLARATION.test(file))).toEqual([]);
		expect(AGENT_FILES.sort()).toEqual(["agent/compose.ts", "agent/main.ts", "agent/nodePorts.ts"]);
	});

	it("writes Max's files only by the tasks file's Replace ways and the program's JsonFile (Jarvis spec, guard a)", () => {
		const WRITES = /\b(?:writeFile|writeFileSync|rename|renameSync|appendFile|appendFileSync|createWriteStream|copyFile|copyFileSync|unlink|unlinkSync|rm|rmSync|mkdir|mkdirSync)\s*\(/;
		for (const file of AGENT_FILES.filter((f) => f !== "agent/nodePorts.ts")) {
			const text = withoutComments(readFileSync(join(ROOT, file), "utf8"));
			expect({ file, writes: text.split("\n").filter((line) => WRITES.test(line)) }).toEqual({ file, writes: [] });
		}
		const ports = withoutComments(readFileSync(join(ROOT, "agent/nodePorts.ts"), "utf8")).split("\n");
		const owners: string[] = [];
		let owner = "";
		for (const line of ports) {
			const top = /^(?:export\s+)?(?:async\s+)?(?:const|class|function|interface)\s+(\w+)/.exec(line);
			if (top) owner = top[1];
			if (WRITES.test(line.replace(/\.write\(/g, ""))) owners.push(owner);
		}
		expect([...new Set(owners)].sort()).toEqual(["JsonFile", "renameReplace", "inPlaceReplace"].sort());
		const vaultWrite = /class VaultTaskFile[\s\S]*?\n\tasync write\(fn: \(text: string\) => string\): Promise<void> \{\n([\s\S]*?)\n\t\}/.exec(ports.join("\n"));
		expect(vaultWrite?.[1].split("\n").map((l) => l.trim())).toEqual(["const text = await this.read();", 'if (text === null) throw new TasksFileMissingError(this.path ?? "");', "this.text = Promise.resolve(fn(text));"]);
	});

	it("holds none of the file's syntax in the program or its core folder (Jarvis spec, guard b)", () => {
		const SYNTAX = ["- [", "📅", "⏰", "📌", "🚨", "🔕", "🔁", "🗂️", "🗃️", "📁", "#label/", "####", "Контекст:", "Остановился:"];
		const sources = [...AGENT_FILES, ...files("core/application/agent")].filter(isSource);
		const found = sources.flatMap((file) => {
			const text = readFileSync(join(ROOT, file), "utf8");
			return SYNTAX.filter((mark) => text.includes(mark)).map((mark) => `${file}: ${mark}`);
		});
		expect(found).toEqual([]);
	});

	it("deletes nothing: the program's writes call no remove of a task, a section or a project (Jarvis spec, guard c)", () => {
		const text = withoutComments(readFileSync(join(ROOT, "core/application/agent/AgentWrites.ts"), "utf8"));
		expect(text.match(/\.(?:remove|removeAll|removeGroup|deleteProject)\s*\(/g)).toBeNull();
	});

	it("keeps the agents' program a frontend: its answers and its argv read the contract alone", () => {
		expect(MAY_IMPORT.agentMain("core/application/composeCore.ts")).toBe(false);
		expect(MAY_IMPORT.agentMain("core/application/agent/AgentReads.ts")).toBe(false);
		expect(MAY_IMPORT.agentReads("core/application/TaskReads.ts")).toBe(false);
		expect(MAY_IMPORT.agentReads("core/domain/Days.ts")).toBe(false);
		expect(MAY_IMPORT.agentReads("core/application/agent/agentWire.ts")).toBe(true);
		expect(MAY_IMPORT.application("core/application/agent/AgentReads.ts")).toBe(true);
		expect(layerOf("core/application/agent/AgentReads.ts")).toBe("agentReads");
		expect(layerOf("agent/main.ts")).toBe("agentMain");
	});

	it("keeps the doors narrow", () => {
		expect(MAY_IMPORT.phone("core/application/TaskServiceImpl.ts")).toBe(false);
		expect(MAY_IMPORT.ui("react")).toBe(true);
		expect(MAY_IMPORT.stand("obsidian/ui/engine/mount.tsx")).toBe(true);
		expect(MAY_IMPORT.stand("core/application/contracts.ts")).toBe(false);
		expect(MAY_IMPORT.stand("tests/fakes/InMemoryTaskFileStore.ts")).toBe(false);
		expect(MAY_IMPORT.stand("core/application/TaskServiceImpl.ts")).toBe(false);
		expect(MAY_IMPORT.stand("obsidian/infrastructure/VaultTaskFileStore.ts")).toBe(false);
		expect(MAY_IMPORT.stand("obsidian/infrastructure/trackpad/MacTrackpadFingers.ts")).toBe(true);
		expect(MAY_IMPORT.root("obsidian/stand/main.ts")).toBe(false);
		expect(MAY_IMPORT.adapters("core/application/contracts.ts")).toBe(true);
		expect(MAY_IMPORT.adapters(ENGINE_PORT)).toBe(true);
		expect(MAY_IMPORT.adapters("core/application/TaskServiceImpl.ts")).toBe(false);
		expect(MAY_IMPORT.adapters("core/application/composeCore.ts")).toBe(false);
		expect(MAY_IMPORT.adapters("obsidian/ui/engine/store/index.ts")).toBe(false);
		expect(MAY_IMPORT.adapters("obsidian/ui/shared/design.ts")).toBe(false);
		expect(MAY_IMPORT.host("obsidian/adapters/CorePort.ts")).toBe(true);
		expect(MAY_IMPORT.host("core/application/TaskServiceImpl.ts")).toBe(false);
		expect(MAY_IMPORT.host("obsidian/stand/main.ts")).toBe(false);
		expect(MAY_IMPORT.ui("obsidian/host/ScreenHost.ts")).toBe(false);
		expect(MAY_IMPORT.adapters("obsidian/infrastructure/VaultTaskFileStore.ts")).toBe(false);
		expect(MAY_IMPORT.ui("obsidian/adapters/CorePort.ts")).toBe(false);
		expect(MAY_IMPORT.stand("obsidian/adapters/CorePort.ts")).toBe(true);
		expect(MAY_IMPORT.ui("obsidian/stand/main.ts")).toBe(false);
		expect(MAY_IMPORT.ui("@anthropic-ai/claude-agent-sdk")).toBe(false);
		expect(MAY_IMPORT.ui("core/application/TaskServiceImpl.ts")).toBe(false);
		expect(MAY_IMPORT.phone("core/settings.ts")).toBe(false);
		expect(MAY_IMPORT.phone("core/application/contracts.ts")).toBe(true);
		expect(MAY_IMPORT.phone("core/application/PhoneDoor.ts")).toBe(true);
		expect(MAY_IMPORT.phone("core/application/TaskRules.ts")).toBe(false);
		expect(MAY_IMPORT.phone("core/application/composeCore.ts")).toBe(false);
		expect(MAY_IMPORT.infrastructure("core/phone/main.ts")).toBe(false);
		expect(MAY_IMPORT.infrastructure("obsidian/compose.ts")).toBe(false);
		expect(MAY_IMPORT.infrastructure("obsidian/ui/engine/view/Card.tsx")).toBe(false);
		expect(target("obsidian/ui/engine/x.ts", "./mount")).toBe("obsidian/ui/engine/mount.tsx");
	});
});

/**
 * Host globals `domain` and `application` still use, each with the branch that removes it. Delete the line when that
 * branch lands: the test fails while a listed exception is no longer needed.
 */
const TEMPORARY_HOST_GLOBALS: readonly { readonly file: string; readonly name: string; readonly until: string }[] = [];

/** What `tsc -p core/tsconfig.json` reports: domain, application and settings without DOM and Node, one line per error. */
function coreErrors(): string[] {
	try {
		execFileSync(join(ROOT, "node_modules/.bin/tsc"), ["-p", "core/tsconfig.json", "--pretty", "false"], { cwd: ROOT, encoding: "utf8" });
		return [];
	} catch (error) {
		const out = (error as { stdout?: string }).stdout ?? String(error);
		return out.split("\n").filter((line) => line.trim() !== "");
	}
}

const excused = (line: string, e: (typeof TEMPORARY_HOST_GLOBALS)[number]): boolean => line.startsWith(`${e.file}(`) && line.includes(`Cannot find name '${e.name}'`);

describe("domain and application run on any host", () => {
	const errors = coreErrors();

	it("use no host global: no window, document, timers, storage or Node (the iOS app runs them in JavaScriptCore)", () => {
		expect(errors.filter((line) => !TEMPORARY_HOST_GLOBALS.some((e) => excused(line, e)))).toEqual([]);
	});

	it("still need every temporary exception", () => {
		expect(TEMPORARY_HOST_GLOBALS.filter((e) => !errors.some((line) => excused(line, e)))).toEqual([]);
	});
	it("read the device's own clock and nothing of its locale: no Intl, localeCompare or toLocale… (Electron and JavaScriptCore differ there)", () => {
		const core = [...files("core/domain"), ...files("core/application"), "core/settings.ts"].filter(isSource);
		const LOCALE = /\bIntl\b|\.localeCompare\s*\(|\.toLocale\w*\s*\(/;
		expect(core.filter((file) => LOCALE.test(withoutComments(readFileSync(join(ROOT, file), "utf8"))))).toEqual([]);
	});
	it("read no date from text the engine's own way: no Date.parse, no Date's toString or toDateString, new Date of one argument only of epoch ms (a text goes through isoMoment)", () => {
		const core = [...files("core/domain"), ...files("core/application"), "core/settings.ts"].filter(isSource);
		const ENGINE = /\bDate\.parse\s*\(|\.to(?:Date|Time|UTC|GMT)?String\s*\(\s*\)/;
		const found = core.flatMap((file) => {
			const text = withoutComments(readFileSync(join(ROOT, file), "utf8"));
			const engine = ENGINE.test(text) ? [`${file}: Date.parse or toString`] : [];
			return [...engine, ...oneArgumentDates(text).filter((arg) => !EPOCH_MS.test(arg)).map((arg) => `${file}: new Date(${arg})`)];
		});
		expect(found).toEqual([]);
	});
	it("tells a date read from text from one of epoch ms", () => {
		const args = oneArgumentDates("new Date(text); new Date(e.startMs); new Date(a, b); new Date(now.getTime() + f(1, 2)); new Date(); new Date(Number.NaN); new Date(Date.UTC(1, 2))");
		expect(args).toEqual(["text", "e.startMs", "now.getTime() + f(1, 2)", "Number.NaN", "Date.UTC(1, 2)"]);
		expect(args.filter((a) => !EPOCH_MS.test(a))).toEqual(["text"]);
	});
});

/** A single argument of `new Date(...)` that reads as epoch milliseconds: a …Ms or …ms value, a getTime(), Date.UTC, NaN. */
const EPOCH_MS = /(?:Ms|ms)\b|\.getTime\(\)|\bDate\.UTC\(|\bNumber\.NaN\b/;

/** The argument of each `new Date(...)` of exactly one argument in `text`. */
function oneArgumentDates(text: string): string[] {
	const found: string[] = [];
	for (const m of text.matchAll(/\bnew Date\(/g)) {
		let depth = 1;
		let commas = 0;
		let i = m.index! + m[0].length;
		const start = i;
		for (; i < text.length && depth > 0; i++) {
			const ch = text[i];
			if (ch === "(" || ch === "[" || ch === "{") depth++;
			else if (ch === ")" || ch === "]" || ch === "}") depth--;
			else if (ch === "," && depth === 1) commas++;
		}
		const arg = text.slice(start, i - 1).trim();
		if (arg !== "" && commas === 0) found.push(arg);
	}
	return found;
}

/**
 * The runtime values contracts.ts hands the UI, by where they come from. Anything else it re-exports is a type. A new
 * one is a choice: the Swift frontend gets it only through the phone door or as a copy, so prefer an answer from a service.
 */
const CONTRACT_RUNTIME: Readonly<Record<string, string>> = {
	sameSlot: "../domain/Task",
	sameRule: "../domain/Repeat",
	editRepeat: "../domain/RepeatDraft",
	repeatDraft: "../domain/RepeatDraft",
	DayBoundary: "../domain/DayBoundary",
	keyId: "./taskKeys",
	projectNodeOf: "./projectsScreen",
	projectsGap: "./projectsScreen",
	projectsTakes: "./projectsDrop",
	projectsLevels: "./projectsScreen",
	projectsDrop: "./projectsScreen",
	PROJECTS_HOVER_MS: "./projectsScreen",
	PROJECTS_INDENT: "./projectsScreen",
	fitLevel: "./nesting",
	gapAt: "./nesting",
	groupPlaceOf: "./nesting",
	placeOfDrop: "./nesting",
	sameGap: "./nesting",
	NO_DAY_EVENTS: "./calendarDay",
	QuickEntrySession: "./QuickEntrySession",
	RepeatPage: "./RepeatPage",
	DescriptionDraft: "./DescriptionDraft",
	cardDue: "./cardDue",
	textParts: "../domain/TaskText",
	undoNotice: "./undoNotice",
	labelTitle: "../domain/Label",
	prefixedTitle: "../domain/Label",
	CLEAR_COLOR: "../domain/Label",
	isPresetColor: "../domain/Color",
	usableColor: "../domain/Color",
	PRIORITY_COLORS: "../domain/Color",
	placesInGap: "./drops",
	bgAlphaFor: "./paints",
	eventColors: "./paints",
	eventHex: "./paints",
	inkOf: "./paints",
	shadesOf: "./paints",
	pastEventPaint: "./paints",
	DEFAULT_ZOOM_HOUR: "./timelineZoom",
	formatZoomLevels: "./timelineZoom",
	levelsFor: "./timelineZoom",
	gridAt: "./timelineZoom",
	gridMarks: "./timelineZoom",
	zoomAfterPinch: "./timelineZoom",
	zoomShown: "./timelineZoom",
	labelHidesNearNow: "./timelineZoom",
	levelAt: "./listDrop",
	carriedMiddle: "./listDrop",
	placeAt: "./listDrop",
	branchOf: "./listDrop",
	gapBranch: "./listDrop",
	dayTitle: "./dayLabels",
	dueLabel: "./dayLabels",
	eventLevels: "./eventLevels",
	stackTasks: "./timelineStack",
	overlayLeft: "./timelineStack",
	stackCorner: "./timelineStack",
	timeParts: "./timelineStack",
	durationParts: "./timelineStack",
	projectsEntryLook: "./projectsEntry",
	swipeLanding: "./screenPlaces",
	SWIPE_FLICK_SPEED: "./screenPlaces",
	funnelPlaceShowing: "./screenPlaces",
	endsSelection: "./projectsCarry",
	stackedLists: "./stackedRows",
	projectsPlusPlace: "./projectsDrop",
	layoutWidths: "./viewLayout",
	layoutShareAt: "./viewLayout",
	stepFunnel: "./screenPlaces",
	viewEntryLists: "./viewModes",
	wholeWidth: "./wholeCard",
	grownStart: "./wholeCard",
	LIST_WIDTHS: "./listWidth",
	listWidths: "./listWidth",
	listShareOf: "./listWidth",
	dividerAt: "./listWidth",
	CAREFUL_SPEED: "./listWidth",
	repeatSentence: "./repeatWords",
	onTheDay: "./repeatWords",
	REPEAT_WORDS: "./repeatWords",
	canPick: "./menus",
	tapPick: "./picks",
	setPicking: "./picks",
	pressedBeside: "./picks",
	liftedPicks: "./picks",
	NO_PICKS: "./picks",
	listCardMenuFrom: "./menus",
	originOf: "./projectsLift",
	levelsBetween: "./nesting",
	subtreeEnd: "./nesting",
	sectionNameEnd: "./SectionNameEntry",
	foundDrawsDone: "./screenLists",
	screenCardFrom: "./screenLists",
	screenListColumn: "./screenLists",
	screenListDoes: "./screenLists",
	searchShowsPaths: "./screenLists",
	missingFileWords: "./screenWords",
	pickedWords: "./screenWords",
	DEFAULT_LIST_SHARE: "./listWidth",
	treeWidths: "./listWidth",
	DESCRIPTION_PAUSE_MS: "./DescriptionDraft",
};

/**
 * Where the phone's door offers each runtime value: a function by its name among `rules.*`; a constant in `rules.constants`;
 * a class by the calls that stand for it. A new runtime value is listed here, or the
 * Swift frontend could not reach it.
 */
const DOOR_OF_RUNTIME: Readonly<Record<string, string>> = {
	...Object.fromEntries(Object.keys(CONTRACT_RUNTIME).map((name) => [name, `rules.${name}`])),
	NO_DAY_EVENTS: "rules.constants",
	PRIORITY_COLORS: "rules.constants",
	CLEAR_COLOR: "rules.constants",
	DEFAULT_ZOOM_HOUR: "rules.constants",
	SWIPE_FLICK_SPEED: "rules.constants",
	stepFunnel: "days.stepFunnel",
	PROJECTS_HOVER_MS: "rules.constants",
	PROJECTS_INDENT: "rules.constants",
	LIST_WIDTHS: "rules.constants",
	REPEAT_WORDS: "rules.constants",
	CAREFUL_SPEED: "rules.constants",
	NO_PICKS: "rules.constants",
	DayBoundary: "boundary.dayOf",
	QuickEntrySession: "entry.enter",
	sectionNameEnd: "sectionName.end",
	DEFAULT_LIST_SHARE: "rules.constants",
	DESCRIPTION_PAUSE_MS: "rules.constants",
	RepeatPage: "repeatPage.end",
	DescriptionDraft: "description.read",
};

/** Every runtime value contracts.ts re-exports, as `name ← module`: `export { … } from`, or a value imported and exported again. */
function contractRuntimeReexports(text: string): string[] {
	const code = withoutComments(text);
	const imported = new Map<string, string>();
	for (const m of code.matchAll(/^\s*import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/gm)) {
		if (m[1]) continue;
		for (const name of names(m[2])) imported.set(name, m[3]);
	}
	const found: string[] = [];
	for (const m of code.matchAll(/\bexport\s*\*[^;]*?from\s*["']([^"']+)["']/g)) found.push(`* ← ${m[1]}`);
	for (const m of code.matchAll(/\bexport\s+(type\s+)?\{([^}]*)\}(?:\s*from\s*["']([^"']+)["'])?/g)) {
		if (m[1]) continue;
		for (const name of names(m[2])) {
			const from = m[3] ?? imported.get(name);
			if (from) found.push(`${name} ← ${from}`);
		}
	}
	return found;
}

/** The value names in `{ a, type B, c as d }`: the names they are exported as, types left out. */
function names(list: string): string[] {
	return list
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part !== "" && !part.startsWith("type "))
		.map((part) => part.split(/\s+as\s+/).pop()!.trim());
}

describe("contracts.ts", () => {
	it("re-exports types, and only the runtime values listed on purpose", () => {
		const listed = Object.entries(CONTRACT_RUNTIME).map(([name, from]) => `${name} ← ${from}`);
		expect(contractRuntimeReexports(readFileSync(join(ROOT, "core/application/contracts.ts"), "utf8")).sort()).toEqual(listed.sort());
	});

	it("hands the UI nothing the phone's door does not offer", () => {
		const offered = new Set(doorMethods());
		expect(Object.entries(DOOR_OF_RUNTIME).filter(([, method]) => !offered.has(method))).toEqual([]);
	});

	it("reads every form of re-export it guards", () => {
		const sample = 'import { a } from "../domain/A";\nimport type { T } from "../domain/T";\nexport { a, type T };\nexport type { U } from "../domain/U";\nexport { b as c, type V } from "../domain/B";\nexport * from "../domain/D";';
		expect(contractRuntimeReexports(sample).sort()).toEqual(["* ← ../domain/D", "a ← ../domain/A", "c ← ../domain/B"]);
	});
});

/**
 * The engine's owners (docs/superpowers/specs/2026-11-18-ui-engine.md, «The owners» and «How the owners are kept one»):
 * every concern of the screen has one owner, a library used the documented way and wrapped once. The table is the spec's,
 * as data: a library is imported only by its owner, there is one `DndContext`, no component touches the page by hand, the
 * engine imports nothing from the core, the mounting place is read in the layout only, and the keys are the host's.
 */
const ENGINE = "obsidian/ui/engine/";
const STAND = "obsidian/stand/";

interface Owner {
	readonly concern: string;
	/** The imports only the owner may make: a package by its name, or a repository path. */
	readonly imports: (target: string) => boolean;
	readonly owners: readonly string[];
}

/** The one ribbon's landing: the only Motion spring started by hand, from where the fingers let the strip go (Decisions 64, 126). */
const RIBBON_LANDING = `${ENGINE}gestures/FollowRibbon.ts`;
/** The ribbon's files that draw with Motion: its landing, its strip and the calendar's quick day change (Decision 127). */
const RIBBON_MOTION = [RIBBON_LANDING, `${ENGINE}gestures/RibbonTrack.tsx`, `${ENGINE}gestures/dayChange.ts`];

const OWNERS: readonly Owner[] = [
	{ concern: "Screen state: Zustand", imports: (t) => t === "zustand" || t.startsWith("zustand/"), owners: [`${ENGINE}store/`] },
	{ concern: "Drag and drop: dnd-kit", imports: (t) => t.startsWith("@dnd-kit/"), owners: [`${ENGINE}drag/`] },
	{ concern: "Gestures that are not drag: @use-gesture", imports: (t) => t.startsWith("@use-gesture/"), owners: [`${ENGINE}gestures/`] },
	{ concern: "Layers and focus: Floating UI", imports: (t) => t.startsWith("@floating-ui/"), owners: [`${ENGINE}layers/`] },
	/** Motion: the rows that move and the regions that slide; of the gestures, only the ribbon's own files: its landing spring, its strip and the calendar's day change (the table's gestures row). */
	{ concern: "Rows that move, regions that slide: Motion", imports: (t) => t === "motion" || t.startsWith("motion/") || t === "framer-motion", owners: [`${ENGINE}view/MovingRow.tsx`, `${ENGINE}view/Slide.tsx`, ...RIBBON_MOTION] },
	/** The list, and where it stands scrolled as its rows change (Decision 211). */
	{ concern: "Long lists: TanStack Virtual", imports: (t) => t.startsWith("@tanstack/"), owners: [`${ENGINE}view/TaskList.tsx`, `${ENGINE}view/useListScroll.ts`] },
	{ concern: "Text fields: Obsidian's editor and its CodeMirror", imports: (t) => t === "obsidian/ui/shared/markdown/EmbeddedEditor.ts" || t.startsWith("@codemirror/"), owners: [`${ENGINE}view/ObsidianEditor.tsx`] },
	/** The overlay of a carried card goes in a portal (stage 0, «Integration findings» 1); the root is made by the mount. */
	{ concern: "Portals and roots: react-dom", imports: (t) => t === "react-dom" || t === "react-dom/client", owners: [`${ENGINE}drag/`, `${ENGINE}mount.tsx`] },
];

/**
 * The task actions spec (2026-11-20, «What the engine and MockPort change»): the port takes the task actions' ids and groups
 * from the contract, so a new action does not compile in the engine until it gets its look. Types only, in the port only.
 */
const CONTRACT_TYPES = { file: `${ENGINE}port.ts`, target: "core/application/contracts.ts" } as const;

/** What the engine may import besides itself, React's stack and Obsidian's packages: the design's icons and measures (`DESIGN`, which agrees with the CSS) and Obsidian's editor. */
/** What the engine takes from outside itself (Decision 141): one shared folder, `DESIGN`, the icons and the one editor with its `FieldScope`. */
const ENGINE_MAY_ALSO = "obsidian/ui/shared/";

/**
 * Touching the page by hand, each with where the standard puts it instead: a library measures and listens, Motion animates,
 * the store's minute tick is the one timer, the port's clock tells the time, the layers move the focus, TanStack Virtual
 * and the browser reveal.
 */
const BY_HAND: readonly { readonly name: string; readonly pattern: RegExp; readonly allowed: readonly string[] }[] = [
	{ name: "a listener added by hand", pattern: /\baddEventListener\s*\(/, allowed: [] },
	{ name: "a size read from the page", pattern: /\bgetBoundingClientRect\s*\(|\bgetClientRects\s*\(|\bgetComputedStyle\s*\(|\.(?:client|offset)(?:Width|Height|Top|Left)\b|\.scroll(?:Top|Left|Width|Height)\b(?!\s*=(?!=))/, allowed: [] },
	{ name: "an animation frame", pattern: /\brequestAnimationFrame\s*\(/, allowed: [] },
	{ name: "an animation by hand", pattern: /(?<![.\w])animate\s*\(|\.animate\s*\(/, allowed: [RIBBON_LANDING] },
	{ name: "a timer", pattern: /\bset(?:Timeout|Interval)\s*\(|\bqueueMicrotask\s*\(/, allowed: [] },
	{ name: "a clock read by hand", pattern: /\bDate\.now\s*\(|\bperformance\.now\s*\(|\bnew Date\s*\(\s*\)/, allowed: [] },
	{ name: "the focus moved outside the layers", pattern: /\.focus\s*\(/, allowed: [`${ENGINE}layers/`] },
	{ name: "an observer", pattern: /\b(?:Resize|Mutation|Intersection)Observer\b/, allowed: [] },
	{ name: "a scroll set by hand", pattern: /\.scrollTop\s*=(?!=)|\.scrollLeft\s*=(?!=)|\bscrollTo\s*\(|\bscrollBy\s*\(/, allowed: [] },
	{ name: "a reveal that is not TanStack Virtual's or the browser's", pattern: /\bscrollIntoView\s*\(/, allowed: [`${ENGINE}view/Timeline.tsx`, /** A field in a note's block, whose list is no scroller of its own (Decision 214). */ `${ENGINE}view/TaskList.tsx`] },
	{ name: "a key handled outside the host's key table", pattern: /\bonKey(?:Down|Up|Press)\b|["']key(?:down|up|press)["']|\bnew Scope\b|\baddCommand\s*\(/, allowed: [] },
];

/**
 * The only exceptions to `BY_HAND`, each named with why no library the engine owns does it, each counted in one file:
 * anything else of the same rule in that file, or one call more than counted, still fails. The calendar's zoom's three
 * were approved by Max in chat with the lead on 2026-11-19 (F97, F98); its two reads of its room's size and scroll are the
 * same zoom's measure (part 1's review, finding 12, Decision 139).
 */
const BY_HAND_EXCEPTIONS: readonly { readonly file: string; readonly rule: string; readonly call: RegExp; readonly most: number; readonly why: string }[] = [
	{ file: `${ENGINE}gestures/Zoom.ts`, rule: "a size read from the page", call: /\.getBoundingClientRect\s*\(\s*\)/g, most: 1, why: "the calendar's top on the page once a pinch, for the minute under the pointer (Max, F97)" },
	{ file: `${ENGINE}gestures/Zoom.ts`, rule: "a scroll set by hand", call: /\.scrollTop\s*=(?!=)/g, most: 1, why: "the minute under the pointer kept there as the zoom draws (Max, F97)" },
	{ file: `${ENGINE}gestures/Zoom.ts`, rule: "an observer", call: /\.ResizeObserver\s*\(/g, most: 1, why: "the whole day refitted to the calendar's height as it changes (Max, F98)" },
	{ file: `${ENGINE}gestures/Zoom.ts`, rule: "a size read from the page", call: /\.clientHeight\b/g, most: 3, why: "the room's height, its foot's and the foot's under the whole day (#61), for the whole day's fit, read by the observer above" },
	{ file: `${ENGINE}gestures/Zoom.ts`, rule: "a size read from the page", call: /\.scrollTop\b(?!\s*=(?!=))/g, most: 1, why: "the calendar's scroll as a pinch begins, for the minute under the pointer" },
	{ file: `${ENGINE}layout/columns.ts`, rule: "an observer", call: /\.ResizeObserver\s*\(/g, most: 1, why: "a drawn box as it changes (`useDrawnBox`): a still layout's width, for the core's widths of its columns (Decision 148); a list's foot, the room a revealed card keeps clear of (Decision 183)" },
	{ file: `${ENGINE}layout/columns.ts`, rule: "a size read from the page", call: /\.clientWidth\b/g, most: 2, why: "the ribbon's and its calendar's drawn widths as a gesture needs them, read in this one place (@use-gesture's pager example reads the window's)" },
	{ file: `${ENGINE}mount.tsx`, rule: "a timer", call: /\bqueueMicrotask\s*\(/g, most: 1, why: "the answer popup's root unmounted once React's render that let it go is over: React refuses to unmount a root from inside its own render" },
	{ file: `${ENGINE}drag/Drag.tsx`, rule: "a clock read by hand", call: /\bperformance\.now\s*\(\s*\)/g, most: 1, why: "a sideways swipe's pace (`SwipeLevel`), the gesture's own time: dnd-kit's move events carry none" },
];

/** The code a rule reads in `file`: its approved exception's one call taken out, unless there are more of them than approved. */
function withoutException(file: string, rule: string, code: string): string {
	return BY_HAND_EXCEPTIONS.filter((e) => e.file === file && e.rule === rule).reduce((text, e) => ((text.match(e.call) ?? []).length <= e.most ? text.replace(e.call, "") : text), code);
}

/** The mounting place (leaf, note) is read in the layout only; the screen hands it there. */
const PLACE_READERS = [`${ENGINE}layout/`, `${ENGINE}view/TaskScreen.tsx`, `${ENGINE}mount.tsx`];

const ownedBy = (file: string, owners: readonly string[]): boolean => owners.some((o) => (o.endsWith("/") ? file.startsWith(o) : file === o));
const engineFiles = (): string[] => FILES.filter((f) => f.startsWith(ENGINE));
const engineAndStand = (): string[] => FILES.filter((f) => f.startsWith(ENGINE) || f.startsWith(STAND));

function ownerViolations(files: readonly string[], importsOfFile: (file: string) => readonly string[]): string[] {
	return files.flatMap((file) =>
		importsOfFile(file).flatMap((t) => OWNERS.filter((o) => o.imports(t) && !ownedBy(file, o.owners)).map((o) => `${file} → ${t} (${o.concern}: only ${o.owners.join(", ")})`)),
	);
}

function byHandIn(file: string, text: string): string[] {
	const code = withoutComments(text);
	return BY_HAND.filter((rule) => rule.pattern.test(withoutException(file, rule.name, code)) && !ownedBy(file, rule.allowed)).map((rule) => `${file}: ${rule.name}`);
}

/** The word as a name in the code; a CSS class of the design that ends in it (`tc-bar-place`, `is-place`) names a button, not the mounting place. */
const readsPlace = (text: string): boolean => /(?<![\w-])place\b(?!-)/.test(withoutComments(text));

describe("the engine's owners", () => {
	const source = (file: string) => readFileSync(join(ROOT, file), "utf8");

	it("imports each library only in its owner", () => {
		expect(ownerViolations(engineAndStand(), importsOf)).toEqual([]);
	});

	/** One for the screen; the settings' reorderable rows are a surface of their own, on the same owner (F300, Decision 172). */
	it("has one DndContext for the screen and one for the settings' rows", () => {
		const contexts = engineFiles().flatMap((file) => [...withoutComments(source(file)).matchAll(/<DndContext\b/g)].map(() => file));
		expect(contexts.sort()).toEqual([`${ENGINE}drag/Drag.tsx`, `${ENGINE}drag/SortableRows.tsx`]);
	});

	it("touches the page by hand nowhere", () => {
		expect(engineFiles().flatMap((file) => byHandIn(file, source(file)))).toEqual([]);
	});

	/** The port over the core decides nothing and keeps no time of its own: its waits are the core's (`DayService.wait`), its clock the core's (issue #51). */
	it("leaves the adapters no timer, clock, listener, frame or observer of their own", () => {
		const kept = ["a timer", "a clock read by hand", "a listener added by hand", "an animation frame", "an observer"];
		const hits = FILES.filter((f) => f.startsWith(ADAPTERS)).flatMap((file) => byHandIn(file, source(file)));
		expect(hits.filter((hit) => kept.some((rule) => hit.endsWith(`: ${rule}`)))).toEqual([]);
	});

	it("imports nothing from the core, and of the rest of the plugin only the shared folder (the design, the icons, the editor)", () => {
		const outside = engineFiles().flatMap((file) => importsOf(file).filter((t) => (t.startsWith("core/") || t.startsWith("obsidian/") || t.startsWith("tests/")) && !t.startsWith(ENGINE) && !t.startsWith(ENGINE_MAY_ALSO) && !(file === CONTRACT_TYPES.file && t === CONTRACT_TYPES.target)).map((t) => `${file} → ${t}`));
		expect(outside).toEqual([]);
	});

	it("takes the contract's types in the port alone, as types: the task actions' ids and groups, no code of the core", () => {
		const takers = engineFiles().filter((file) => importsOf(file).includes(CONTRACT_TYPES.target));
		expect(takers.filter((file) => file !== CONTRACT_TYPES.file)).toEqual([]);
		const forms = [...withoutComments(source(CONTRACT_TYPES.file)).matchAll(/\b(import|export)\s+(type\s+)?\{[^}]*\}\s+from\s+["']([^"']+)["']/g)].filter((m) => m[3].endsWith("core/application/contracts"));
		expect(forms.length).toBeGreaterThan(0);
		expect(forms.filter((m) => !m[2]).map((m) => m[0])).toEqual([]);
	});

	it("reads the mounting place in the layout only", () => {
		expect(engineFiles().filter((file) => !ownedBy(file, PLACE_READERS) && readsPlace(source(file)))).toEqual([]);
	});

	it("leaves the key table to the host: registered once, as commands and on each screen's scope (the leaf's, a note's block's), for the plugin and the stand alike", () => {
		const registering = FILES.filter((file) => /\bKEYS\b/.test(withoutComments(source(file))) && !file.startsWith(`${ENGINE}keys.ts`));
		expect(registering).toEqual([`${HOST}ScreenHost.ts`, `${HOST}screenKeys.ts`]);
	});
});

describe("the owners' guard itself", () => {
	it("finds a library imported outside its owner", () => {
		const imports: Record<string, string[]> = { [`${ENGINE}view/Card.tsx`]: ["@dnd-kit/core", "motion/react", "react"], [`${ENGINE}drag/Sortable.tsx`]: ["@dnd-kit/sortable"], [`${ENGINE}view/MovingRow.tsx`]: ["motion/react"], [`${ENGINE}gestures/Zoom.ts`]: ["motion/react"] };
		expect(ownerViolations(Object.keys(imports), (f) => imports[f])).toEqual([
			`${ENGINE}view/Card.tsx → @dnd-kit/core (Drag and drop: dnd-kit: only ${ENGINE}drag/)`,
			`${ENGINE}view/Card.tsx → motion/react (Rows that move, regions that slide: Motion: only ${ENGINE}view/MovingRow.tsx, ${ENGINE}view/Slide.tsx, ${RIBBON_MOTION.join(", ")})`,
			`${ENGINE}gestures/Zoom.ts → motion/react (Rows that move, regions that slide: Motion: only ${ENGINE}view/MovingRow.tsx, ${ENGINE}view/Slide.tsx, ${RIBBON_MOTION.join(", ")})`,
		]);
	});

	it("finds the page touched by hand, and leaves each standard's own place alone", () => {
		expect(byHandIn(`${ENGINE}view/Card.tsx`, "el.addEventListener('x', f); const r = el.getBoundingClientRect(); requestAnimationFrame(f); animate(x, 1); setTimeout(f, 1); new ResizeObserver(f); el.scrollTop = 4; <div onKeyDown={f} />")).toEqual(
			["a listener added by hand", "a size read from the page", "an animation frame", "an animation by hand", "a timer", "an observer", "a scroll set by hand", "a key handled outside the host's key table"].map((name) => `${ENGINE}view/Card.tsx: ${name}`),
		);
		expect(byHandIn(RIBBON_LANDING, "animate(x, 1, spring)")).toEqual([]);
		expect(byHandIn(`${ENGINE}gestures/Zoom.ts`, "animate(x, 1, spring)")).toEqual([`${ENGINE}gestures/Zoom.ts: an animation by hand`]);
		expect(byHandIn(`${ENGINE}store/screenStore.ts`, "setTimeout(tick, 60000)")).toEqual([`${ENGINE}store/screenStore.ts: a timer`]);
		expect(byHandIn(`${ENGINE}view/Card.tsx`, "// el.addEventListener('x', f)\nconst a = el.scrollTop === 3;")).toEqual([`${ENGINE}view/Card.tsx: a size read from the page`]);
	});

	it("finds a size read, a timer, a clock and the focus by hand, and leaves a scroll set to its own rule (review of part 1, finding 12)", () => {
		const card = `${ENGINE}view/Card.tsx`;
		expect(byHandIn(card, "const w = el.clientWidth; const h = el.offsetHeight; const y = room.scrollTop + 1;")).toEqual([`${card}: a size read from the page`]);
		expect(byHandIn(card, "room.scrollTop = 4;")).toEqual([`${card}: a scroll set by hand`]);
		expect(byHandIn(`${ENGINE}store/screenStore.ts`, "window.setTimeout(next, 10);")).toEqual([`${ENGINE}store/screenStore.ts: a timer`]);
		expect(byHandIn(card, "const t = Date.now(); const p = performance.now(); const d = new Date();")).toEqual([`${card}: a clock read by hand`]);
		expect(byHandIn(card, "const day = new Date(2026, 10, 1);")).toEqual([]);
		expect(byHandIn(card, "el.focus({ preventScroll: true });")).toEqual([`${card}: the focus moved outside the layers`]);
		expect(byHandIn(`${ENGINE}layers/Layers.tsx`, "el.focus();")).toEqual([]);
		expect(byHandIn(`${ENGINE}store/screenStore.ts`, "wait = window.setTimeout(() => set({ scrollArmed: true }), 250); const ms = Date.now();")).toEqual([`${ENGINE}store/screenStore.ts: a timer`, `${ENGINE}store/screenStore.ts: a clock read by hand`]);
		expect(byHandIn(`${ENGINE}mount.tsx`, "queueMicrotask(() => root.unmount());")).toEqual([]);
		expect(byHandIn(`${ENGINE}view/Card.tsx`, "queueMicrotask(() => go());")).toEqual([`${ENGINE}view/Card.tsx: a timer`]);
		expect(byHandIn("obsidian/adapters/FullScreens.ts", "open.timer = setTimeout(() => save(), 600);")).toEqual(["obsidian/adapters/FullScreens.ts: a timer"]);
		expect(byHandIn(`${ENGINE}layout/columns.ts`, "a.clientWidth; b.clientWidth; c.clientHeight;")).toEqual([`${ENGINE}layout/columns.ts: a size read from the page`]);
	});

	it("finds CodeMirror taken outside the text fields' owner", () => {
		expect(ownerViolations([`${ENGINE}view/QuickAdd.tsx`, `${ENGINE}view/ObsidianEditor.tsx`], () => ["@codemirror/view"])).toEqual([`${ENGINE}view/QuickAdd.tsx → @codemirror/view (Text fields: Obsidian's editor and its CodeMirror: only ${ENGINE}view/ObsidianEditor.tsx)`]);
	});

	it("names why for every exception", () => {
		expect(BY_HAND_EXCEPTIONS.filter((e) => e.why.trim() === "")).toEqual([]);
	});

	it("lets the zoom have its one approved call of each kind and nothing more (Max, 2026-11-19)", () => {
		const zoom = `${ENGINE}gestures/Zoom.ts`;
		expect(byHandIn(zoom, "const top = room.getBoundingClientRect().top; room.scrollTop = 4; const o = new view.ResizeObserver(f);")).toEqual([]);
		expect(byHandIn(zoom, "a.getBoundingClientRect(); b.getBoundingClientRect(); room.scrollTop = 1; room.scrollTop = 2; new view.ResizeObserver(f); new view.ResizeObserver(g);")).toEqual(
			["a size read from the page", "an observer", "a scroll set by hand"].map((name) => `${zoom}: ${name}`),
		);
		expect(byHandIn(zoom, "getComputedStyle(room); room.scrollTo(0, 1); room.scrollLeft = 3; new MutationObserver(f); new ResizeObserver(f);")).toEqual(["a size read from the page", "an observer", "a scroll set by hand"].map((name) => `${zoom}: ${name}`));
		expect(byHandIn(`${ENGINE}view/Timeline.tsx`, "room.getBoundingClientRect(); room.scrollTop = 1; new view.ResizeObserver(f);")).toEqual(
			["a size read from the page", "an observer", "a scroll set by hand"].map((name) => `${ENGINE}view/Timeline.tsx: ${name}`),
		);
	});

	it("tells a word in a comment from the place read in code", () => {
		expect(readsPlace("/** the place it was mounted */ const x = 1;")).toBe(false);
		expect(readsPlace("const wide = place === 'leaf';")).toBe(true);
		expect(readsPlace("const at = { place };")).toBe(true);
		expect(readsPlace('<button className="tc-btn tc-bar-place" />; <div className="tc-menu-tiles is-place" />')).toBe(false);
	});
});
