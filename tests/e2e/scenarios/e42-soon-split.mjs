import { carry, cardBy } from "../lib/carry.mjs";

/** A person aims at a card as they saw it before the cards parted: the place under it, once. */
const once = (find) => {
	let aim = null;
	return async () => (aim ??= await find());
};

/** Soon's two parts of the made-up file, each a list of titles: This week's lines under `### This week`, This month's under `### This month`. */
const partsOf = (text) => {
	const parts = { "This week": [], "This month": [] };
	let soon = false;
	let part = null;
	for (const line of text.split("\n")) {
		if (line.startsWith("## ")) soon = line === "## Soon";
		else if (soon && line.startsWith("### ")) part = line.slice(4).trim();
		else if (soon && part) {
			const m = /^- \[.\] (.*)$/.exec(line);
			if (m) parts[part]?.push(m[1].split(/ (?:📅|📌|🗂️)/u)[0]);
		}
	}
	return parts;
};

/** The middle of a part column's title, as a person aims at the word. */
const titleOf = (t, list) =>
	t.cdp.eval(`(() => {
		const r = document.querySelector('.tc-stage-col.is-${list} > .tc-stage-head .tc-head-title')?.getBoundingClientRect();
		return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
	})()`);

/** The wheel's icons as a person reads them: their names in the window, and those in sight on the track. */
const wheelNow = (t) =>
	t.cdp.eval(`(() => {
		const wheel = document.querySelector(".task-calendar > .tc-seg");
		if (!wheel) return null;
		const pill = wheel.querySelector(".tc-seg-pill").getBoundingClientRect();
		const track = wheel.getBoundingClientRect();
		const icons = [...wheel.querySelectorAll(".tc-seg-view .tc-seg-icon")].map((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; return { name: e.getAttribute("aria-label"), x, y: r.top + r.height / 2, seen: x > track.left && x < track.right, inWindow: x > pill.left && x < pill.right }; });
		return { all: icons.map((i) => i.name), window: icons.filter((i) => i.inWindow).map((i) => i.name), seen: icons.filter((i) => i.seen).map((i) => i.name), icons };
	})()`);

/**
 * Soon in two (spec 2026-11-30; `docs/plugin/screen.md`, «Soon в двух частях»): with Split Soon on, the ribbon stands at
 * four places, Inbox–This month, This month–This week, This week–the day, the day–its calendar, one swipe one place from
 * the very first, each place of lists split in half; the wheel has an icon for each part; a card carried between the parts
 * moves its line from one `###` to the other; a card let go on a part's title goes to that part; All columns shows four
 * lists side by side and nothing past the window.
 */
export default {
	name: "e42-soon-split",
	features: ["Soon in two: the ribbon, the wheel, drops and All columns with Split Soon on"],
	cases: ["ribbon", "wheel", "drop between parts", "title drops", "all columns", "off again", "plus at every place"],
	async run(t, item) {
		await t.cdp.eval(`(async () => { await window.__tcStand.step("step-split-soon"); await new Promise((r) => setTimeout(r, 700)); return 1; })()`);
		const view = await t.oracle.rect(".task-calendar");
		const columns = async () => {
			await t.sleep(700);
			return (await t.oracle.columns()).filter((title) => title !== "");
		};
		const is = async (want, what) => {
			const got = await columns();
			t.expect(JSON.stringify(got) === JSON.stringify(want), `${what}: ${JSON.stringify(got)}`);
		};
		/** One swipe on (1) or back (-1): a finger's flick on the phone, two fingers' stroke on the trackpad. */
		const swipe = async (dir) => {
			const y = view.top + view.height * 0.3;
			if (t.platform === "phone") {
				const head = await t.oracle.rect(".tc-stage-col .tc-stage-head");
				const at = head.y;
				await t.input.swipe({ x: view.left + view.width * (dir > 0 ? 0.75 : 0.25), y: at }, { x: view.left + view.width * (dir > 0 ? 0.25 : 0.75), y: at + 2 }, { steps: 6, stepMs: 14 });
			} else await t.input.stroke(view.left + view.width * 0.5, y, dir);
			await t.sleep(700);
		};

		if (item === "ribbon") {
			await t.setStop("calendar");
			await is(["Today"], "the screen at the day and its calendar");
			const halves = async (stop) => {
				const widths = await t.cdp.eval(`[...document.querySelectorAll(".tc-ribbon-track > .tc-stage-col:not(.is-done)")].map((e) => { const r = e.getBoundingClientRect(); return { right: r.right, left: r.left, w: r.width }; }).filter((r) => r.right > ${view.left + 2} && r.left < ${view.right - 2}).map((r) => Math.round(r.w))`);
				t.expect(widths.length === 2 && widths.every((w) => Math.abs(w - view.width / 2) <= 2), `at ${stop} the two columns split the screen in half: ${JSON.stringify(widths)}`);
			};
			await swipe(-1);
			await is(["This week", "Today"], "the first swipe back from the calendar: This week and the day, one place");
			await halves("This week");
			await swipe(-1);
			await is(["This month", "This week"], "one more: This month and This week");
			await halves("This month");
			await t.shot("this-month-this-week");
			await swipe(-1);
			await is(["Inbox", "This month"], "one more: Inbox and This month");
			await halves("Inbox");
			await swipe(-1);
			await is(["Inbox", "This month"], "past Inbox the screen springs back");
			await swipe(1);
			await is(["This month", "This week"], "on: This month and This week");
			await swipe(1);
			await is(["This week", "Today"], "on: This week and the day");
			await swipe(1);
			await is(["Today"], "on: the day and its calendar");
		}

		if (item === "wheel") {
			await t.setStop("calendar");
			await t.sleep(400);
			const at = await wheelNow(t);
			t.expect(JSON.stringify(at.all) === JSON.stringify(["Inbox", "This month", "This week", "Now", "Calendar"]), `the wheel has an icon for each part, the core's names: ${JSON.stringify(at.all)}`);
			t.expect(JSON.stringify(at.window) === JSON.stringify(["Now", "Calendar"]) && JSON.stringify(at.seen) === JSON.stringify(["This week", "Now", "Calendar"]), `at the calendar: ${JSON.stringify(at)}`);
			const tap = async (name) => {
				const icon = (await wheelNow(t)).icons.find((i) => i.name === name);
				if (t.platform === "phone") await t.input.tap(icon.x, icon.y);
				else await t.input.click(icon.x, icon.y);
			};
			await tap("This week");
			await is(["This week", "Today"], "a tap on This week from the calendar: This week and the day");
			const near = await wheelNow(t);
			t.expect(JSON.stringify(near.window) === JSON.stringify(["This week", "Now"]) && JSON.stringify(near.seen) === JSON.stringify(["This month", "This week", "Now", "Calendar"]), `the window on This week and Now, a neighbour either side: ${JSON.stringify(near)}`);
			await tap("This month");
			await is(["This month", "This week"], "a tap on This month: This month and This week");
			await tap("Inbox");
			await is(["Inbox", "This month"], "a tap on Inbox: Inbox and This month");
			await t.shot("wheel-inbox");
			await tap("This week");
			await is(["This month", "This week"], "a tap on This week from Inbox: the nearest place showing it");
			await tap("Now");
			await is(["This week", "Today"], "a tap on Now from This month: the nearest place showing the day");
			await tap("Calendar");
			await is(["Today"], "a tap on the calendar");
		}

		if (item === "drop between parts") {
			await t.setStop("soonFar");
			await t.sleep(500);
			const before = partsOf(await t.file());
			const title = "Разобрать шкаф";
			const target = before["This week"][2];
			const card = await cardBy(t, title, "soonFar");
			const faults = await t.frames(
				() => carry(t, card, once(async () => {
					const under = await cardBy(t, target, "soonNear");
					return { x: under.x, y: under.top + 4 };
				})),
				{ maxStep: 80, carried: { id: card.id, from: 0, until: 1500 } },
			);
			await t.sleep(600);
			const after = partsOf(await t.file());
			t.expect(!after["This month"].includes(title) && after["This week"].indexOf(title) === after["This week"].indexOf(target) - 1, `This month → This week: the line stands before «${target}» under ### This week: ${JSON.stringify(after)}`);
			t.expect((await t.oracle.cards("soonNear")).includes(title) && !(await t.oracle.cards("soonFar")).includes(title), "the screen shows it in This week");
			t.expect(faults.length === 0, `frames of the carry: ${JSON.stringify(faults.slice(0, 4))}`);
			const back = "Сдать отчёт";
			const into = await cardBy(t, back, "soonNear");
			await carry(t, into, once(async () => {
				const under = await cardBy(t, "Починить кран", "soonFar");
				return { x: under.x, y: under.top + 4 };
			}));
			await t.sleep(600);
			const again = partsOf(await t.file());
			t.expect(again["This month"].indexOf(back) === again["This month"].indexOf("Починить кран") - 1 && !again["This week"].includes(back), `This week → This month: ${JSON.stringify(again)}`);
		}

		if (item === "title drops") {
			await t.setStop("soonFar");
			await t.sleep(500);
			const title = "Начать блог";
			const card = await cardBy(t, title, "soonFar");
			let hot = null;
			await carry(t, card, () => titleOf(t, "soonNear"), { during: async () => (hot = await t.cdp.eval(`!!document.querySelector(".tc-stage-col.is-soonNear > .tc-stage-head .tc-head-title.is-hot")`)) });
			await t.sleep(600);
			const near = partsOf(await t.file())["This week"];
			t.expect(hot === true, `This week's title lights while the card is over it: ${hot}`);
			t.expect(near.includes(title) && !partsOf(await t.file())["This month"].includes(title), `let go on This week's title, «${title}» lies under ### This week: ${JSON.stringify(near)}`);
			const other = "Купить подарок";
			const from = await cardBy(t, other, "soonNear");
			await carry(t, from, () => titleOf(t, "soonFar"));
			await t.sleep(600);
			const far = partsOf(await t.file())["This month"];
			t.expect(far.includes(other), `let go on This month's title, «${other}» lies under ### This month: ${JSON.stringify(far)}`);
		}

		if (item === "all columns") {
			if (t.platform === "phone") return;
			const press = async (selector) => {
				const r = await t.oracle.rect(selector);
				await t.input.click(r.left + r.width / 2, r.top + r.height / 2);
				await t.sleep(450);
			};
			await press(".tc-view-btn");
			const rows = await t.cdp.eval(`[...document.querySelectorAll(".tc-panel.is-view .tc-menu-row")].map((el) => el.textContent.trim())`);
			await press(`.tc-panel.is-view .tc-menu-row:nth-child(${rows.indexOf("All columns") + 1})`);
			await t.sleep(500);
			const heads = await columns();
			t.expect(["Inbox", "This month", "This week", "Today"].every((title) => heads.includes(title)), `All columns: Inbox, This month, This week and the day side by side: ${JSON.stringify(heads)}`);
			const boxes = await t.cdp.eval(`[...document.querySelectorAll(".tc-all-columns > .tc-stage-col")].map((e) => { const r = e.getBoundingClientRect(); return { id: e.className, w: Math.round(r.width), right: Math.round(r.right) }; })`);
			const lists = boxes.filter((b) => !b.id.includes("is-timeline")).map((b) => b.w);
			t.expect(lists.length === 4 && Math.max(...lists) - Math.min(...lists) <= 1, `four lists of one width: ${JSON.stringify(boxes)}`);
			t.expect(boxes.every((b) => b.right <= view.right + 1), `nothing past the window: ${JSON.stringify(boxes)}`);
			const middle = boxes.map((b) => b.w);
			t.expect(Math.max(...middle) - Math.min(...middle) <= 2, `at the divider's middle all five columns are equal: ${JSON.stringify(middle)}`);
			await t.shot("all-columns");
			await press(".tc-view-btn");
			const again = await t.cdp.eval(`[...document.querySelectorAll(".tc-panel.is-view .tc-menu-row")].map((el) => el.textContent.trim())`);
			await press(`.tc-panel.is-view .tc-menu-row:nth-child(${again.indexOf("Two columns") + 1})`);
		}

		if (item === "plus at every place") {
			const plus = await t.cdp.eval(`(() => { const r = document.querySelector(".task-calendar button.tc-plus").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
			const tap = async () => {
				if (t.platform === "phone") await t.input.tap(plus.x, plus.y);
				else await t.input.click(plus.x, plus.y);
				await t.sleep(700);
			};
			/** Where the field opened: its list and whether a person sees it, inside the screen. */
			const field = () =>
				t.cdp.eval(`(() => {
					const el = document.querySelector(".task-calendar .tc-entry");
					if (!el) return null;
					const r = el.getBoundingClientRect();
					const box = document.querySelector(".task-calendar").getBoundingClientRect();
					return { list: el.closest("[data-list]")?.getAttribute("data-list") ?? null, seen: r.left >= box.left - 1 && r.right <= box.right + 1 && r.width > 0 };
				})()`);
			const escape = async () => {
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
				await t.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
				await t.sleep(500);
			};
			const places = {
				true: [["inbox", "inbox"], ["soonFar", "soonFar"], ["soonNear", "day"], ["calendar", "day"]],
				false: [["inbox", "inbox"], ["soon", "day"], ["calendar", "day"]],
			};
			for (const on of [true, false]) {
				await t.stand(`setSoonSplit(${on})`);
				await t.sleep(500);
				for (const [stop, list] of places[on]) {
					await t.setStop(stop);
					await t.sleep(400);
					await tap();
					const at = await field();
					t.expect(at && at.list === list && at.seen, `split ${on ? "on" : "off"}, at ${stop}: the plus opens the field in ${list}, on the screen: ${JSON.stringify(at)}`);
					await escape();
				}
			}
		}

		if (item === "off again") {
			await t.setStop("soonNear");
			await is(["This week", "Today"], "split: This week and the day");
			await t.stand("setSoonSplit(false)");
			await is(["Soon", "Today"], "Split Soon off: Soon whole, where This week stood");
			const icons = (await wheelNow(t)).all;
			t.expect(JSON.stringify(icons) === JSON.stringify(["Inbox", "Soon", "Now", "Calendar"]), `the wheel's four icons again: ${JSON.stringify(icons)}`);
			const soon = await t.oracle.cards("soon");
			t.expect(soon.includes("Начать блог") && soon.includes("Купить подарок"), `Soon whole shows both parts' tasks: ${JSON.stringify(soon)}`);
			await t.stand("setSoonSplit(true)");
			await is(["This week", "Today"], "on again: This week, where Soon stood");
		}
	},
};
