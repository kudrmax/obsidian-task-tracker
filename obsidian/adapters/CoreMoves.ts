import { type DroppedTask, type DropTo, groupPlaceOf, type ListPlace, type LocalDate, originOf, type ProjectsDrop, projectsTakes, sameSlot, screenListColumn, StaleTaskError, type TaskItem } from "../../core/application/contracts";
import type { Destination, DragPort, Edge, ListId, ScreenData } from "../ui/engine/port";
import type { CoreScreen } from "./CoreScreen";
import { ListCards } from "./ListCards";
import { ProjectsList } from "./ProjectsList";

/**
 * A move as the core takes it: a drop (the task and where it was dragged from, where it is let go, the screen's day), a
 * time written as it is (a let-go dot's `at` and `end`), or none at all (let go where it was lifted).
 */
type CoreMove =
	| { readonly kind: "drop"; readonly tasks: readonly DroppedTask[]; readonly to: DropTo; readonly day: LocalDate }
	| { readonly kind: "slot"; readonly key: TaskItem["key"]; readonly slot: NonNullable<TaskItem["slot"]>; readonly day: LocalDate }
	| { readonly kind: "projects"; readonly cards: readonly ProjectsDrop[]; readonly place: ListPlace }
	| { readonly kind: "home" };

/** A card and its place, as one key. */
const readyKey = (id: string, to: Destination): string => JSON.stringify([id, to.before, to.depth ?? null, to.section ?? null, to.along ?? []]);

/**
 * The screen's port for what the finger carries (`DragPort`): a card's or a stack's place previewed, refused or taken and
 * written in one drop, a block stretched by a dot, a section lifted between the others. It turns the engine's places (a
 * list, the card a place goes before, a depth, a minute) into the core's moves and decides nothing of its own.
 */
export class CoreMoves implements DragPort {
	/** By project's drops as they will stand, asked while carried (`ready`), by the card and its place. */
	private readonly readied = new Map<string, ScreenData>();

	constructor(private readonly screen: CoreScreen) {}

	/** The read changed: what was readied stands no more. */
	forget(): void {
		this.readied.clear();
	}

	preview(id: string, to: Destination): ScreenData {
		const { screen } = this;
		if (screen.changedOutside(id)) return screen.lastRead(to.dayOffset);
		const move = this.moveOf(id, to);
		const date = screen.dateOf(to.dayOffset);
		if (!move || move.kind === "home") return screen.read(to.dayOffset);
		if (move.kind === "projects") return this.readied.get(readyKey(id, to)) ?? screen.read(to.dayOffset);
		if (move.kind === "slot") return screen.drawn(date, { id, ...screen.core.days.boundary().spanOf(move.slot, date) });
		return screen.draw(date, screen.reader.dropPreview(move.tasks, move.to, move.day).screen);
	}

	/**
	 * By project's drop as it will stand (`projectsDropPreview`, which reads the file) asked while the card is carried, so
	 * the drop draws it at once (`preview`); a funnel's preview needs no asking. A place the core finds stale readies nothing.
	 */
	ready(id: string, to: Destination): void {
		const move = this.moveOf(id, to);
		const key = readyKey(id, to);
		if (move?.kind !== "projects" || this.readied.has(key)) return;
		const day = to.dayOffset;
		void this.screen.core.tasks.projectsDropPreview(move.cards, move.place, this.screen.node()).then((ahead) => {
			if (this.readied.size > 16) this.readied.clear();
			this.readied.set(key, this.screen.withProjects(this.screen.read(day), new ProjectsList(ahead.view)));
		}, () => undefined);
	}

	/** Nothing changes where the core leaves the task as it is: a card let go where it was lifted (`placeOfDrop`), a time it has already (`sameSlot`). */
	changes(id: string, to: Destination): boolean {
		if (this.screen.changedOutside(id)) return true;
		const move = this.moveOf(id, to);
		const item = this.screen.item(id);
		if (!move || !item || move.kind === "home") return false;
		if (move.kind === "projects") return true;
		if (move.kind === "slot") return !sameSlot(item.slot, move.slot);
		if (move.to.kind !== "time") return true;
		const landed = this.screen.reader.dropPreview(move.tasks, move.to, move.day).landings[0];
		return !(landed?.kind === "timeline" && sameSlot(landed.item.slot, item.slot));
	}

	/** A task changed from outside while it is carried is taken anywhere: its drop is the core's to refuse, with its notice. */
	takes(id: string, to: Destination): boolean {
		if (this.screen.changedOutside(id)) return true;
		const move = this.moveOf(id, to);
		if (!move) return false;
		if (move.kind === "projects") return projectsTakes(this.screen.projectsList()!.view, move.cards, move.place);
		return move.kind !== "drop" || this.screen.reader.takes(move.tasks.map((task) => task.from), move.to);
	}

	stretched(id: string, dayOffset: number, edge: Edge, minute: number): ScreenData {
		const date = this.screen.dateOf(dayOffset);
		const span = this.screen.reader.stretch(id, date, edge, minute);
		return this.screen.drawn(date, span && { id, start: span.start, end: span.end > span.start ? span.end : null });
	}

	resized(id: string, dayOffset: number, edge: Edge, minute: number, least: number): Destination | null {
		const date = this.screen.dateOf(dayOffset);
		const slot = this.screen.reader.resizedSlot(id, date, edge, minute, least);
		if (!slot) return null;
		const span = this.screen.core.days.boundary().spanOf(slot, date);
		return { list: "day", before: null, dayOffset, at: span.start, end: span.end };
	}

	move(id: string, to: Destination): Promise<void> {
		const { screen } = this;
		return screen.written(async () => {
			if (screen.changedOutside(id)) throw new StaleTaskError();
			const move = this.moveOf(id, to);
			if (!move || move.kind === "home") return;
			if (move.kind === "slot") await screen.core.tasks.setSlot(move.key, move.slot);
			else if (move.kind === "projects") await screen.core.tasks.dropInProjects(move.cards, move.place, screen.node());
			else await screen.core.tasks.drop(move.tasks, move.to, move.day, screen.filter()?.node ?? null);
		}, undefined);
	}

	sectionMoves(list: ListId, dayOffset: number, section: string, before: string | null): boolean {
		return this.groupMove(list, dayOffset, section, before) !== null;
	}

	moveSection(list: ListId, dayOffset: number, section: string, before: string | null): Promise<void> {
		const move = this.groupMove(list, dayOffset, section, before);
		if (!move) return Promise.resolve();
		return this.screen.written(() => this.screen.core.tasks.moveGroup(move.list, move.name, move.place), undefined);
	}

	previewSection(list: ListId, dayOffset: number, section: string, before: string | null): ScreenData {
		const move = this.groupMove(list, dayOffset, section, before);
		if (!move) return this.screen.read(dayOffset);
		const date = this.screen.dateOf(dayOffset);
		return this.screen.draw(date, this.screen.reader.groupPreview(move.list, move.name, move.place, date));
	}

	/** Where the section lifted goes let go before `before` (the core's `groupPlaceOf` over the headers the column draws, Decide later's their end); null at its own place. */
	private groupMove(list: ListId, dayOffset: number, section: string, before: string | null) {
		const found = this.screen.columnOf(list, dayOffset);
		if (!found) return null;
		const headers = found.column.groups.filter((g) => g.header);
		const groups = headers.filter((g) => g.kind !== "decideLater");
		const lifted = groups.findIndex((g) => g.id === section);
		const slot = before === null ? groups.length : headers.findIndex((g) => g.id === before);
		if (lifted < 0 || slot < 0) return null;
		const place = groupPlaceOf(groups.map((g) => g.name), lifted, slot);
		return place && { list: found.list, name: groups[lifted].name, place };
	}

	/**
	 * What the core takes for the task `id` let go at `to`: a time written as it is (a let-go dot), a minute of a day's
	 * calendar, or a list's gap; none for a task it can't carry or a place that is gone (`ListCards.gapOf`).
	 */
	private moveOf(id: string, to: Destination): CoreMove | null {
		const { screen } = this;
		const item = screen.item(id);
		const from = item && originOf(item);
		if (!item || !from) return null;
		const day = screen.dateOf(to.dayOffset);
		if (to.at === undefined && screen.projectsList()?.rowOf(id)) return this.projectsMove(id, to);
		if (to.at !== undefined && to.end !== undefined) return { kind: "slot", key: item.key, slot: screen.core.days.boundary().slotAt(day, to.at, to.end), day };
		const tasks = [{ key: item.key, from }, ...this.droppedAlong(to.along ?? [])];
		if (to.at !== undefined) return { kind: "drop", tasks, to: { kind: "time", start: to.at }, day };
		const column = screenListColumn(to.list);
		if (!column) return null;
		if (to.title) return { kind: "drop", tasks, to: screen.reader.screen(day).titleDrops[column], day };
		if (!screen.core.tasks.opensGaps(tasks.map((task) => task.from), column, day)) return { kind: "drop", tasks, to: { kind: "place", column, place: null }, day };
		const place = new ListCards(screen.drawing.column(screen.reader.screen(day), column), id).dropOf(to);
		if (place === null) return null;
		return place === "home" ? { kind: "home" } : { kind: "drop", tasks, to: { kind: "place", column, place }, day };
	}

	/** A card of By project let go at `to` (F235, F236), the picked ones carried along with it: their rows' drops at the gap the core's nesting finds; home where it was lifted; none for a part that is gone. */
	private projectsMove(id: string, to: Destination): CoreMove | null {
		const list = this.screen.projectsList();
		const row = list?.rowOf(id);
		if (!list || !row) return null;
		const place = list.cards(id).dropOf(to);
		if (place === null) return null;
		return place === "home" ? { kind: "home" } : { kind: "projects", cards: [row.drop, ...(to.along ?? []).flatMap((other) => list.rowOf(other)?.drop ?? [])], place };
	}

	/** The picked tasks carried along with another (F149), each from where it stands. */
	private droppedAlong(ids: readonly string[]): DroppedTask[] {
		return ids.flatMap((id) => {
			const item = this.screen.item(id);
			const from = item && originOf(item);
			return item && from ? [{ key: item.key, from }] : [];
		});
	}
}
