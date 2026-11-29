/**
 * The trackpad's self-test module (native/trackpad-selftest/selftest.m) built into a universal (arm64 and x64)
 * selftest.node beside it, with selftest.node.json naming the source's hash: both are committed, scripts/trackpad-selftest.mjs
 * loads the binary into a test Obsidian's main process, and tests/infrastructure/trackpadSelftest.test.ts fails when the
 * source changed without a rebuild. Never part of the plugin's builds.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const native = path.resolve("native/trackpad-selftest");
const source = path.join(native, "selftest.m");
const out = path.join(native, "selftest.node");
const headers = path.resolve(path.dirname(process.execPath), "..", "include", "node");
const sha256 = createHash("sha256").update(await readFile(source)).digest("hex");

execFileSync(
	"xcrun",
	["clang", "-bundle", "-undefined", "dynamic_lookup", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=10.15", "-O2", "-fobjc-arc", "-Wall", "-Werror", "-Wno-unused-parameter", `-I${headers}`, "-DNODE_GYP_MODULE_NAME=task_calendar_trackpad_selftest", `-DSELFTEST_BUILD="${sha256.slice(0, 12)}"`, "-framework", "AppKit", "-framework", "Foundation", source, "-o", out],
	{ stdio: "inherit" },
);
execFileSync("codesign", ["--force", "--sign", "-", out], { stdio: "inherit" });
await writeFile(path.join(native, "selftest.node.json"), `${JSON.stringify({ source: "selftest.m", sha256 }, null, "\t")}\n`);
console.log(`selftest.node built from selftest.m ${sha256.slice(0, 12)}`);
