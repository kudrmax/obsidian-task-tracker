// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { takesKeys } from "../../../obsidian/ui/engine/keys";
import { createScreenStore } from "../../../obsidian/ui/engine/store";
import { standPort } from "./standPort";

const NOW = new Date(2026, 10, 18, 14, 20);

describe("the screen's keys wait for what stands over it (docs/plugin/screen.md «Клавиши на Mac»)", () => {
	it("are not the screen's while a project's menu, its name's field, a new project's name or the full screen is open", async () => {
		const { port } = await standPort(NOW);
		const store = createScreenStore(port);
		expect(takesKeys(store.getState())).toBe(true);
		const over = [{ layers: [{ kind: "project", asking: false }] }, { renamingProject: true }, { treeName: { gap: 0, shift: 0, depth: 0 } }, { layers: [{ kind: "full", ids: ["t1"], stood: [""], task: {}, notesFocus: 0 }] }];
		for (const state of over) {
			store.setState(state as never);
			expect(takesKeys(store.getState())).toBe(false);
			store.setState({ layers: [], renamingProject: false, treeName: null });
		}
		expect(takesKeys(store.getState())).toBe(true);
	});
});
