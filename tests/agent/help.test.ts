import { describe, expect, it } from "vitest";
import { PROGRAM_COMMANDS } from "../../agent/main";
import { makeVault, run } from "./vault";

/** `help` lists every command the program runs, and nothing else. */
describe("help", () => {
	it("names each command main.ts runs, once", async () => {
		const { answer } = await run(makeVault(), ["help"]);
		const named = (answer.commands as { command: string }[]).flatMap((c) => c.command.split(" / ").map((part) => part.split(" ")[0]));
		expect([...new Set(named)].sort()).toEqual([...PROGRAM_COMMANDS].sort());
	});
});
