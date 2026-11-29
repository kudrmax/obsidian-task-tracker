import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NATIVE = join(__dirname, "..", "..", "native", "trackpad-selftest");

describe("the trackpad's self-test module (Decision 194)", () => {
	it("is the build of the source beside it: rebuild with `npm run build:trackpad-selftest` after changing selftest.m", () => {
		const { sha256 } = JSON.parse(readFileSync(join(NATIVE, "selftest.node.json"), "utf8")) as { sha256: string };
		expect(createHash("sha256").update(readFileSync(join(NATIVE, "selftest.m"))).digest("hex")).toBe(sha256);
		expect(readFileSync(join(NATIVE, "selftest.node")).includes(Buffer.from(sha256.slice(0, 12)))).toBe(true);
	});

	it("is one file for both Macs, Apple's chips and Intel's", () => {
		const binary = readFileSync(join(NATIVE, "selftest.node"));
		expect(binary.readUInt32BE(0)).toBe(0xcafebabe);
		const archs = Array.from({ length: binary.readUInt32BE(4) }, (_, i) => binary.readUInt32BE(8 + i * 20));
		expect(archs.sort()).toEqual([0x01000007, 0x0100000c]);
	});
});
