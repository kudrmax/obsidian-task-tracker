import { type AssistantOutcome, foundDrawsDone, searchShowsPaths } from "../../core/application/contracts";
import type { Answer, AnswerField, FindPort, FoundGroup, MoreRow, Revealed } from "../ui/engine/port";
import { EVERY, type MorePlace } from "./CoreReads";
import type { CoreScreen } from "./CoreScreen";

/** No filter: every task's context. */
const NO_FILTER = { node: null, project: null } as const;

/**
 * The screen's port for finding a task (`FindPort`, F250–F256) and for «⋯»'s assistant (F261–F266): the search's finds in
 * the engine's words, a found task brought into sight, the assistant's rows and its answer.
 */
export class CoreFind implements FindPort {
	constructor(
		private readonly screen: CoreScreen,
		/** Every filter of the device taken off, the topic's and the node's: a found task they hide is shown (Decision 162). */
		private readonly clearFilter: () => Promise<void>,
	) {}

	async search(query: string): Promise<readonly FoundGroup[]> {
		const groups = await this.screen.core.tasks.search(query);
		const paths = searchShowsPaths(this.screen.node() ?? null);
		return groups.map((group) => ({
			title: this.screen.core.tasks.listName(group.list),
			hits: group.hits.map((hit) => ({
				id: hit.item.id,
				face: this.screen.drawing.face(hit.item, null),
				title: hit.title,
				line: hit.project ? { kind: "project", parts: hit.project } : hit.description ? { kind: "notes", parts: hit.description } : null,
				path: paths ? hit.projectPath : null,
			})),
		}));
	}

	async reveal(id: string): Promise<Revealed | null> {
		const item = this.screen.reader.item(id) ?? this.screen.shared.reader(EVERY).item(id);
		if (!item) return null;
		const filter = this.screen.filter();
		const found = await this.screen.shared.write(() => this.screen.core.tasks.foundAt(item, { node: filter?.node ?? null, wide: this.screen.place.wide, note: this.screen.place.note !== null }), null);
		if (!found) return null;
		const kept = filter ? { node: filter.node, project: filter.project } : NO_FILTER;
		if (found.kind === "full") {
			await this.screen.refresh();
			return { list: "done", day: null, context: kept, full: true };
		}
		/** A main screen follows the device's filter (Decision 162): a found task it hides takes the filter off there. */
		if (found.clearsFilter && !this.screen.fixed) await this.clearFilter();
		await this.screen.refresh();
		const context = found.clearsFilter ? NO_FILTER : kept;
		const screen = found.screen;
		if (screen.kind === "day") return { list: "day", day: this.screen.core.days.offset(this.screen.core.days.today(), screen.date), context, full: false };
		return { list: screen.list, day: null, context: { ...context, done: foundDrawsDone(screen) }, full: false };
	}

	moreRows(): readonly MoreRow[] {
		return (this.screen.core.more?.offers({ place: this.place() }) ?? []).map((offer) => ({ id: offer.actionId, label: offer.label, icon: offer.icon, running: offer.running, asks: offer.input?.placeholder ?? null }));
	}

	busy(): boolean {
		return this.screen.core.more?.busy ?? false;
	}

	pressMore(id: string, input?: string): void {
		this.screen.core.more?.tap(id, { place: this.place() }, input);
	}

	acceptsInput(id: string, text: string): boolean {
		return this.screen.core.more?.acceptsInput(id, text) ?? false;
	}

	/** Which «⋯» this screen's is: a project note's block has its own rows (no Find by topic, its filter being the main screen's). */
	private place(): MorePlace {
		return this.screen.place.note === null ? "more" : "note";
	}

	/** What an assistant's run came to in the engine's words (F264, F265): the chosen task's card as the list draws it; `field`, the answer's field for what the model missed. */
	answerOf(outcome: Exclude<AssistantOutcome, { kind: "stopped" }>, field: AnswerField | null): Answer {
		if (outcome.kind === "failed") return { kind: "failed", title: outcome.title, words: outcome.words };
		if (outcome.kind === "note") return { kind: "note", title: outcome.title, words: outcome.note };
		const face = this.screen.drawing.face(outcome.task, null);
		const { over, title } = outcome.card;
		return { kind: "task", title: outcome.title, face: { ...face, title: over ?? title, step: over === null ? null : title }, notice: outcome.notice, note: outcome.note, field };
	}
}
