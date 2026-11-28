import { describe, expect, it } from "vitest";
import { firstDueDay } from "../../core/application/dayWords";

/**
 * The acceptance pass (step 9): Pick a date offered past days as tappable, and the core wrote today for them, an open
 * task's past due date becoming today's as the file is read (Decision 184). The core names the first day it can be put on.
 */
describe("Pick a date's first day", () => {
	it("is today: a day before it would write today", () => {
		expect(firstDueDay("2026-11-28")).toBe("2026-11-28");
	});
});
