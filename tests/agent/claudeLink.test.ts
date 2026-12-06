import { describe, expect, it } from "vitest";
import { PROMPT_LIMIT } from "../../core/application/discussInClaude";
import { makeVault, NOW, run } from "./vault";

/** `claude-link`: the brief read from stdin, the link Discuss in Claude makes, cut as it cuts. */
describe("claude-link", () => {
	it("opens a new dialog in the vault with the prompt; a long one is cut and says so; a blank one is blank", async () => {
		const vault = makeVault();
		const { answer } = await run(vault, ["claude-link"], NOW, { stdin: "Задача в Task Calendar: «Find a gift»\n" });
		expect(answer).toEqual({ link: `claude://code/new?folder=${encodeURIComponent(vault)}&q=${encodeURIComponent("Задача в Task Calendar: «Find a gift»")}` });
		const long = await run(vault, ["claude-link"], NOW, { stdin: "x".repeat(PROMPT_LIMIT + 10) });
		expect(long.answer.cut).toBe(true);
		expect(decodeURIComponent(long.answer.link.split("&q=")[1])).toHaveLength(PROMPT_LIMIT);
		expect((await run(vault, ["claude-link"], NOW, { stdin: "  " })).answer.error.code).toBe("blank");
	});
});
