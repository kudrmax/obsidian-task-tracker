import { describe, expect, it } from "vitest";
import { corePortOver, NOW } from "./standCore";

/** Issue #47: the full screen's title draws each link by its word, as a card does, so the accent reaches it. */
describe("the full screen's title", () => {
	it("carries its links as parts", async () => {
		const { port } = await corePortOver(["## Inbox", "", "- [ ] Read [[Plan]] and https://example.com", ""].join("\n"), NOW);
		const id = Object.keys(port.read(0).cards)[0]!;
		const kinds = port.full(id)?.titleParts.map((part) => part.kind);
		expect(kinds).toContain("note");
		expect(kinds).toContain("url");
	});
});
