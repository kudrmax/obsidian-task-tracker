// The only way to put a release into Max's Obsidian: `npm run install-mac`, from the main clone on master after `npm run release`.
// It updates this one plugin through BRAT, never BRAT's update-all (`checkForUpdatesAndUpdate`): that updates every plugin of Max's
// and runs into GitHub's API limit.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const REPO = "kudrmax/obsidian-task-tracker";
const ID = "task-calendar";
const ASSETS = ["main.js", "manifest.json", "styles.css"];
const INSTALLED = path.join(homedir(), "Obsidian", ".obsidian", "plugins", ID);

function fail(reason) {
	console.error(`\nInstall stopped: ${reason}`);
	process.exit(1);
}

function installedVersion() {
	const manifest = JSON.parse(readFileSync(path.join(INSTALLED, "manifest.json"), "utf8")).version;
	const banner = readFileSync(path.join(INSTALLED, "main.js"), "utf8").split("\n", 1)[0];
	return { manifest, banner };
}

function updateThroughBrat(version) {
	const code = `(async()=>{const brat=app.plugins.plugins['obsidian42-brat'];await brat.betaPlugins.updatePlugin('${REPO}',false,false);await app.plugins.disablePlugin('${ID}');await app.plugins.enablePlugin('${ID}');return app.plugins.manifests['${ID}'].version})()`;
	try {
		const answer = execFileSync("obsidian", ["eval", `code=${code}`], { cwd: homedir(), encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 150_000 });
		process.stdout.write(answer);
		return answer.includes(version);
	} catch {
		return false;
	}
}

const version = JSON.parse(readFileSync("manifest.json", "utf8")).version;

if (!updateThroughBrat(version)) {
	console.log(`The obsidian CLI can't reach Max's Obsidian: copying the files of the release ${version} from GitHub instead; the plugin reloads itself when they change.`);
	const release = mkdtempSync(path.join(tmpdir(), `${ID}-${version}-`));
	execFileSync("gh", ["release", "download", version, "--repo", REPO, "--dir", release, ...ASSETS.flatMap((asset) => ["--pattern", asset])], { stdio: "inherit" });
	for (const asset of ASSETS) copyFileSync(path.join(release, asset), path.join(INSTALLED, asset));
}

const { manifest, banner } = installedVersion();
if (manifest !== version) fail(`the installed manifest.json says ${manifest}, not ${version}`);
if (banner !== `// ${ID} ${version}`) fail(`the installed main.js starts with «${banner}»`);
console.log(`\nInstalled ${version} in ${INSTALLED}.`);
