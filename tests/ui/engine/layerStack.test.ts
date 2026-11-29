// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { takesKeys } from "../../../obsidian/ui/engine/keys";
import { createScreenStore, layerOf } from "../../../obsidian/ui/engine/store";
import { type Layer, openLayer, restateLayer, shutLayer } from "../../../obsidian/ui/engine/store/layers";
import { standPort } from "./standPort";

const NOW = new Date(2026, 10, 18, 14, 20);

const VIEW: Layer = { kind: "view" };
const SOURCES: Layer = { kind: "sources" };
const SEARCH: Layer = { kind: "search" };
const PANEL: Layer = { kind: "panel", panel: "priority", repeat: null };

describe("the screen's one layer stack (issue #50; spec, «Layers and focus»)", () => {
	it("a layer opened takes the place of every layer at its level or over it and keeps the ones under it", () => {
		const full = { kind: "full", ids: ["a"], task: {} as never, notesFocus: 0 } as const;
		expect(openLayer([], VIEW)).toEqual([VIEW]);
		expect(openLayer([VIEW], SOURCES)).toEqual([SOURCES]);
		expect(openLayer([full, VIEW, PANEL], SEARCH)).toEqual([full, SEARCH]);
		expect(openLayer([full, SEARCH], PANEL)).toEqual([full, SEARCH, PANEL]);
		expect(openLayer([full, SEARCH, PANEL], full)).toEqual([full]);
	});

	it("a layer shut takes every layer over it along, and a shut or a restate of a layer not open changes nothing", () => {
		const layers: readonly Layer[] = [VIEW, PANEL];
		expect(shutLayer(layers, "view")).toEqual([]);
		expect(shutLayer(layers, "panel")).toEqual([VIEW]);
		expect(shutLayer(layers, "search")).toBe(layers);
		expect(restateLayer(layers, { kind: "panel", panel: "date", repeat: null })).toEqual([VIEW, { kind: "panel", panel: "date", repeat: null }]);
		expect(restateLayer(layers, SEARCH)).toBe(layers);
	});

	it("in the store every menu, popover and sheet is one entry of `layers`: one at a time, the keys the screen's only while none is open", async () => {
		const { port } = await standPort(NOW);
		const store = createScreenStore(port);
		const s = () => store.getState();
		s().setStop("calendar");
		s().openViewMenu();
		s().openSources();
		expect(s().layers.map((l) => l.kind)).toEqual(["sources"]);
		s().openSheet("search");
		expect(s().layers.map((l) => l.kind)).toEqual(["search"]);
		expect(takesKeys(s())).toBe(false);
		s().openSheet(null);
		expect([s().layers, takesKeys(s())]).toEqual([[], true]);
	});

	it("the bar's panel goes with its field: a field moved or closed opens with none", async () => {
		const { port } = await standPort(NOW);
		const store = createScreenStore(port);
		const s = () => store.getState();
		s().plusTap(["inbox"]);
		s().showEntryPanel("priority");
		expect(layerOf(s().layers, "panel")?.panel).toBe("priority");
		s().indentEntry(1);
		s().escapeEntry();
		s().showEntryPanel("priority");
		s().openEntry(null);
		expect(s().layers).toEqual([]);
	});

	it("a menu's anchor is written with its layer, in the same change, and another menu over it brings its own (#42, #50)", async () => {
		const { port } = await standPort(NOW);
		const store = createScreenStore(port);
		const s = () => store.getState();
		const first = document.createElement("div");
		const second = document.createElement("div");
		const id = Object.keys(s().shown.cards)[0];
		s().openMenu(id, "list", false, { element: first, look: null });
		expect(layerOf(s().layers, "menu")?.at.element).toBe(first);
		s().menuPage("picker");
		expect(layerOf(s().layers, "menu")?.at.element).toBe(first);
		s().openMenu(id, "list", false, { element: second, look: null });
		expect(layerOf(s().layers, "menu")?.at.element).toBe(second);
		expect(s().layers).toHaveLength(1);
	});
});
