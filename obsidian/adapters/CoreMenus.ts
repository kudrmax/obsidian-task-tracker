import { keyId, listCardMenuFrom, RepeatPage as CoreRepeatPage, type RepeatRule, sectionNameEnd, StaleTaskError, type TaskItem } from "../../core/application/contracts";
import type { ListId, MenuAction, MenuFrom, MenuModel, MenuPort, RepeatChange, RepeatPage, ScreenData, SectionNameEnd, TaskMenuModel } from "../ui/engine/port";
import type { CoreScreen } from "./CoreScreen";
import { bulkMenuModelOf, menuModelOf, repeatPageEdited } from "./menuModel";

/** The Repeat page's rule written as the menu closes, as the core's `RepeatPage` says: once, never the task's own rule again. */
async function repeatWrite(item: TaskItem, rule: RepeatRule | null, write: (rule: RepeatRule | null) => Promise<void>): Promise<void> {
	let written: Promise<void> = Promise.resolve();
	const page = new CoreRepeatPage(item, (end) => (written = write(end)));
	if (rule === null) page.remove();
	else page.change(rule);
	page.close();
	await written;
}

/** Whose menu a tap came from: one task's (its Repeat page writes as the core's `RepeatPage` says) or the picked tasks' (the core's `setRepeatAll`, one write). */
type MenuOf = "one" | "picked";

/**
 * The screen's port for a task's, a section's and the picked tasks' menu (`MenuPort`): the core's menu models in the
 * engine's words, what a tap in them writes (one write, in the one queue), First step, folding, a section's name, and the
 * picked tasks a lifted one carries along.
 */
export class CoreMenus implements MenuPort {
	constructor(private readonly screen: CoreScreen) {}

	repeatEdit(page: RepeatPage, change: RepeatChange): RepeatPage | null {
		return repeatPageEdited(page, change);
	}

	menu(id: string, from: MenuFrom, dayOffset: number): MenuModel {
		const { screen } = this;
		const event = screen.shared.eventNamed(id);
		if (event) return { kind: "event", title: event.title };
		const item = screen.itemOf(id);
		const row = screen.projectsList()?.rowOf(id);
		const model = screen.reader.menu(item.id, row?.card?.menuFrom ?? screen.coreFrom(item, from), screen.dateOf(dayOffset));
		if (!model) throw new Error(`no task ${id}`);
		return menuModelOf(item, model, from === "calendar" ? item.subtasks.map((sub) => sub.id) : [], (list) => screen.core.tasks.listName(list), screen.core.days.today(), screen.core.days.firstDueDay());
	}

	/** The core's ids stay through every write it makes (`TaskItem.id`): the task's own id, null once it is gone. */
	async act(id: string, action: MenuAction, from: MenuFrom, dayOffset: number): Promise<string | null> {
		const item = this.screen.item(id);
		if (action.kind === "row") return this.open(id, item, action.id);
		const model = item && this.screen.reader.menu(id, this.screen.coreFrom(item, from), this.screen.dateOf(dayOffset));
		const [after] = await this.write(item ? [item] : [], model?.statusTasks ?? (item ? [item] : []), action, "one");
		return after ?? null;
	}

	bulkMenu(ids: readonly string[], dayOffset: number): TaskMenuModel {
		const items = this.screen.items(ids);
		const { core } = this.screen;
		return bulkMenuModelOf(items.length, this.coreBulkMenu(items, dayOffset), (list) => core.tasks.listName(list), core.days.today(), core.days.firstDueDay());
	}

	async actAll(ids: readonly string[], action: MenuAction, dayOffset: number): Promise<readonly (string | null)[]> {
		const items = this.screen.items(ids);
		return this.write(items, this.coreBulkMenu(items, dayOffset).statusTasks, action, "picked");
	}

	firstStepView(id: string, dayOffset: number): ScreenData {
		const item = this.screen.item(id);
		const date = this.screen.dateOf(dayOffset);
		if (!item) return this.screen.read(dayOffset);
		return this.screen.draw(date, this.screen.core.tasks.firstStepScreen(this.screen.reader.screen(date), item.key));
	}

	firstStep(id: string, text: string): Promise<void> {
		const item = this.screen.item(id);
		return this.screen.written(async () => {
			if (item) await this.screen.core.tasks.firstStep(item.key, text);
		}, undefined);
	}

	fold(id: string): Promise<void> {
		const item = this.screen.item(id);
		if (!item) return Promise.resolve();
		return this.screen.written(() => this.screen.core.tasks.toggleCollapsed(item.key), undefined);
	}

	sectionNameEnd(how: SectionNameEnd, text: string): string | null {
		return sectionNameEnd(false, how, text).end?.name ?? null;
	}

	renameSection(list: ListId, dayOffset: number, section: string, name: string): Promise<void> {
		const found = this.sectionOf(list, dayOffset, section);
		const menu = found?.group.menu;
		if (!found || !menu?.rename) return Promise.resolve();
		return this.screen.written(async () => void (await this.screen.core.tasks.renameGroup(found.list, menu.section, name)), undefined);
	}

	removeSection(list: ListId, dayOffset: number, section: string): Promise<void> {
		const found = this.sectionOf(list, dayOffset, section);
		const menu = found?.group.menu;
		if (!found || !menu?.remove) return Promise.resolve();
		return this.screen.written(() => this.screen.core.tasks.removeGroup(found.list, menu.section), undefined);
	}

	/** The picked tasks that go along with `lifted` carried (the core's `carried`, F149): none when it is not picked. */
	carriedWith(lifted: string, picked: readonly string[]): readonly string[] {
		const item = this.screen.item(lifted);
		if (!item) return [];
		const byKey = new Map(
			picked.flatMap((id) => {
				const found = this.screen.item(id);
				return found ? [[keyId(found.key), id] as const] : [];
			}),
		);
		return this.screen.core.tasks.carried(item.key, picked.flatMap((id) => this.screen.item(id)?.key ?? [])).flatMap((key) => byKey.get(keyId(key)) ?? []);
	}

	/** The group of `list` whose header is `section`, and its grouped list. */
	private sectionOf(list: ListId, dayOffset: number, section: string) {
		const found = this.screen.columnOf(list, dayOffset);
		const group = found?.column.groups.find((g) => g.header && g.id === section);
		return found && group ? { list: found.list, group } : null;
	}

	/**
	 * What a tap in a menu writes on its tasks `items` (one task's or the picked ones'), one write: a status on the tasks the
	 * core's menu names for it (`statusTasks`: a folded card's shown step, never the folded task with its open subtasks),
	 * anything else on the tasks themselves, in the one write queue (`written`); none left to write on (changed or gone from
	 * outside since the menu opened) is the core's refusal. Resolves to their ids as the file now has them, null for one gone.
	 */
	private async write(items: readonly TaskItem[], statusTasks: readonly TaskItem[], action: MenuAction, menu: MenuOf): Promise<readonly (string | null)[]> {
		await this.screen.written(() => this.writeOn(items, statusTasks, action, menu), undefined);
		return items.map((item) => (this.screen.reader.item(item.id) ? item.id : null));
	}

	private async writeOn(items: readonly TaskItem[], statusTasks: readonly TaskItem[], action: MenuAction, menu: MenuOf): Promise<void> {
		if (items.length === 0) throw new StaleTaskError();
		const tasks = this.screen.core.tasks;
		const keys = items.map((item) => item.key);
		switch (action.kind) {
			case "row":
				return;
			case "status":
				await tasks.pickStatus(statusTasks.map((task) => task.key), action.id);
				break;
			case "priority":
				await tasks.togglePriority(keys, action.prefix);
				break;
			case "label":
				await tasks.toggleLabel(keys, action.name);
				break;
			case "date":
				await (action.date === null ? tasks.removeDue(keys) : tasks.postponeAll(keys, action.date));
				break;
			case "sendTo":
				await tasks.sendTo(keys, { kind: action.list });
				break;
			case "reminder":
				for (const key of keys) await tasks.setReminder(key, action.reminder);
				break;
			case "section":
				await tasks.toSection(keys, action.name);
				break;
			case "repeat":
				await (menu === "one" ? repeatWrite(items[0], action.rule, (rule) => tasks.setRepeat(items[0].key, rule)) : tasks.setRepeatAll(keys, action.rule));
				break;
			case "project":
				await (action.name === null ? tasks.setProject(keys, null) : tasks.toggleProject(keys, action.name));
				break;
			case "newProject":
				await tasks.newProject(action.name, keys);
				break;
			case "delete":
				await tasks.removeAll(keys);
		}
	}

	/** The core's menu for the picked `items` over the screen of the day `dayOffset`, each from the column its card stands in. */
	private coreBulkMenu(items: readonly TaskItem[], dayOffset: number) {
		const day = this.screen.dateOf(dayOffset);
		const screen = this.screen.reader.screen(day);
		return this.screen.core.tasks.bulkMenu(items.map((item) => ({ item, from: listCardMenuFrom(item) })), { today: this.screen.core.days.today(), day, offer: screen.offer, projects: screen.projectTree });
	}

	/** A row that leaves the screen: the tasks file at the task's line, Apple's Calendar at the event. */
	private async open(id: string, item: TaskItem | null, row: string): Promise<string | null> {
		const { core } = this.screen;
		const event = this.screen.shared.eventNamed(id);
		if (row === "calendar" && event) core.opens.event(event);
		if (row === "openInObsidian" && item) {
			try {
				await core.opens.line(await core.tasks.lineOf(item.key));
			} catch (error) {
				core.onError(error);
			}
		}
		return item ? id : null;
	}
}
