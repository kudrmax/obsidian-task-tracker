import { ProjectsList } from "./ProjectsList";
import { type AssistantTarget, keyId, listCardMenuFrom, RepeatPage as CoreRepeatPage, type RepeatRule, sectionNameEnd, StaleTaskError, type TaskActionId, type TaskItem, type TaskMenuModel as CoreMenuModel } from "../../core/application/contracts";
import type { ListId, MenuAction, MenuHandoff, MenuHandoffRow, MenuFrom, MenuModel, MenuPort, MoreRow, RepeatChange, RepeatPage, ScreenData, SectionNameEnd, TaskMenuModel } from "../ui/engine/port";
import type { CoreScreen } from "./CoreScreen";
import { bulkMenuModelOf, menuModelOf, repeatPageEdited } from "./menuModel";

/** The row of the table of task actions each tap of a menu stands for: its `writes` tells which tasks it writes. */
const ACTION_OF: Readonly<Record<MenuAction["kind"], TaskActionId>> = {
	status: "done",
	label: "label",
	date: "pickDate",
	sendTo: "pickDate",
	reminder: "reminder",
	section: "section",
	repeat: "repeat",
	decideLater: "decideLater",
	project: "project",
	newProject: "project",
	delete: "delete",
	row: "openInObsidian",
	assistant: "aiFirstStep",
};

/** The action writes the menu's shown tasks (`statusTasks`), as its row of the core's layout says. */
function shownWrites(model: CoreMenuModel, action: MenuAction): boolean {
	const id = ACTION_OF[action.kind];
	return model.layout.some((group) => group.actions.some((offered) => offered.id === id && offered.writes === "shown"));
}

/** The Repeat page's rule written as the menu closes, as the core's `RepeatPage` says: once, never the whole task's own rule again. */
async function repeatWrite(item: TaskItem, rule: RepeatRule | null, write: (rule: RepeatRule | null) => Promise<void>): Promise<void> {
	let written: Promise<void> = Promise.resolve();
	const page = new CoreRepeatPage(item.whole, (end) => (written = write(end)));
	if (rule === null) page.remove();
	else page.change(rule);
	page.close();
	await written;
}

/** Where the assistant's row of a menu was pressed, and on which tasks. */
function targetOf(items: readonly TaskItem[], many: boolean): AssistantTarget & { readonly place: "task" | "selection" } {
	return { place: many ? "selection" : "task", taskIds: items.map((item) => item.id) };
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
		const model = this.coreMenu(id, item, from, dayOffset);
		if (!model) throw new Error(`no task ${id}`);
		const drawn = menuModelOf(item, model, from === "calendar" ? item.subtasks.map((sub) => sub.id) : [], (list) => screen.core.tasks.listName(list), screen.core.days.today(), screen.core.days.firstDueDay());
		return { ...drawn, assistant: this.assistantRows(model.statusTasks, false), ...(model.handoffs.length > 0 && { handoffs: model.handoffs }) };
	}

	/** The core's ids stay through every write it makes (`TaskItem.id`): the task's own id, null once it is gone. */
	async act(id: string, action: MenuAction, from: MenuFrom, dayOffset: number): Promise<string | null> {
		const item = this.screen.item(id);
		const model = item && this.screen.reader.menu(id, this.screen.coreFrom(item, from), this.screen.dateOf(dayOffset));
		if (action.kind === "row") return this.open(id, item && (model?.statusTasks[0] ?? item), action.id);
		if (action.kind === "assistant") return this.ask(item, action.id);
		const [after] = await this.write(item ? [item] : [], model, action, "one");
		return after ?? null;
	}

	bulkMenu(ids: readonly string[], dayOffset: number): TaskMenuModel {
		const items = this.screen.items(ids);
		const { core } = this.screen;
		const model = this.coreBulkMenu(items, dayOffset);
		const drawn = bulkMenuModelOf(items.length, model, (list) => core.tasks.listName(list), core.days.today(), core.days.firstDueDay());
		return { ...drawn, assistant: this.assistantRows(model.statusTasks, true), ...(model.handoffs.length > 0 && { handoffs: model.handoffs }) };
	}

	/** The run's tasks are the menu's shown ones, as its rows were offered with (`statusTasks`: a folded card's step; Max, issue #71). */
	pressAssistant(id: string, ids: readonly string[], many: boolean, from: MenuFrom, dayOffset: number): void {
		const items = many ? this.coreBulkMenu(this.screen.items(ids), dayOffset).statusTasks : this.shownOf(ids[0], from, dayOffset);
		if (items.length > 0) this.screen.core.more?.tap(id, targetOf(items, many));
	}

	handoff(handoff: MenuHandoff, row: MenuHandoffRow["id"]): void {
		const { opens } = this.screen.core;
		if (row === "open" && handoff.link !== null) opens.link?.(handoff.link);
		if (row === "copy") opens.copy?.(handoff.prompt, handoff.copied);
	}

	/** The core's menu of one task opened from `from` (a task drawn in two parts By project goes by its row's card). */
	private coreMenu(id: string, item: TaskItem, from: MenuFrom, dayOffset: number) {
		const row = this.screen.projectsList()?.rowOf(id);
		return this.screen.reader.menu(item.id, row?.card?.menuFrom ?? this.screen.coreFrom(item, from), this.screen.dateOf(dayOffset));
	}

	/** The tasks one task's menu shows (a folded card's step), none once it is gone. */
	private shownOf(id: string, from: MenuFrom, dayOffset: number): readonly TaskItem[] {
		const item = this.screen.item(id);
		return item ? (this.coreMenu(id, item, from, dayOffset)?.statusTasks ?? [item]) : [];
	}

	/** The assistant's rows the core offers for these tasks: a task's menu's (`task`), the picked tasks' (`selection`). */
	private assistantRows(items: readonly TaskItem[], many: boolean): readonly MoreRow[] {
		return (this.screen.core.more?.menuRows(targetOf(items, many), items) ?? []).map((offer) => ({ id: offer.actionId, label: offer.label, icon: offer.icon, running: offer.running, asks: offer.input?.placeholder ?? null }));
	}

	async actAll(ids: readonly string[], action: MenuAction, dayOffset: number): Promise<readonly (string | null)[]> {
		const items = this.screen.items(ids);
		return this.write(items, this.coreBulkMenu(items, dayOffset), action, "picked");
	}

	firstStepView(id: string, dayOffset: number, under = false): ScreenData {
		const item = this.screen.item(id);
		const date = this.screen.dateOf(dayOffset);
		if (!item) return this.screen.read(dayOffset);
		const drawn = this.screen.draw(date, this.screen.core.tasks.firstStepScreen(this.screen.reader.screen(date), item.key, under));
		const list = this.screen.projectsList();
		return list ? this.screen.withProjects(drawn, new ProjectsList(this.screen.core.tasks.firstStepProjects(list.view, item.key, under))) : drawn;
	}

	firstStep(id: string, text: string): Promise<void> {
		const item = this.screen.item(id);
		return this.screen.written(async () => {
			if (item) await this.screen.core.tasks.firstStep(item.key, text);
		}, undefined);
	}

	stepSubtask(id: string, text: string): Promise<void> {
		const item = this.screen.item(id);
		return this.screen.written(async () => {
			if (item) await this.screen.core.tasks.stepSubtask(item.key, text);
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
		return this.screen.written(async () => void (await this.screen.core.tasks.renameGroup(found.list, menu.section, name, found.day)), undefined);
	}

	removeSection(list: ListId, dayOffset: number, section: string): Promise<void> {
		const found = this.sectionOf(list, dayOffset, section);
		const menu = found?.group.menu;
		if (!found || !menu?.remove) return Promise.resolve();
		return this.screen.written(() => this.screen.core.tasks.removeGroup(found.list, menu.section, found.day), undefined);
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
		return found && group ? { list: found.list, group, day: found.column.sections?.date ?? undefined } : null;
	}

	/**
	 * What a tap in a menu writes, one write: on the tasks the core's menu `model` says the action writes (`writes`), the
	 * shown ones (`statusTasks`: a folded card's shown step) or the menu's own `items` (one task's or the picked ones'),
	 * in the one write queue (`written`); none left to write on (changed or gone from outside since the menu opened) is the
	 * core's refusal. Resolves to the ids of `items` as the file now has them, null for one gone.
	 */
	private async write(items: readonly TaskItem[], model: CoreMenuModel | null, action: MenuAction, menu: MenuOf): Promise<readonly (string | null)[]> {
		await this.screen.written(() => this.writeOn(model && shownWrites(model, action) ? model.statusTasks : items, items, action, menu), undefined);
		return items.map((item) => (this.screen.reader.item(item.id) ? item.id : null));
	}

	private async writeOn(targets: readonly TaskItem[], items: readonly TaskItem[], action: MenuAction, menu: MenuOf): Promise<void> {
		if (items.length === 0 || targets.length === 0) throw new StaleTaskError();
		const tasks = this.screen.core.tasks;
		const keys = targets.map((item) => item.key);
		switch (action.kind) {
			case "row":
			case "assistant":
				return;
			case "status":
				await tasks.pickStatus(keys, action.id);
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
			case "decideLater":
				await tasks.decideLater(keys, action.date);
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

	/** A task's AI row: the host runs it on the menu's own task and shows a failure when it comes; the answer writes itself. */
	private ask(item: TaskItem | null, actionId: string): string | null {
		if (item) this.screen.core.more?.onTask(actionId, item.id);
		return item?.id ?? null;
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
