import type { AssistantContext, AssistantOffer, AssistantOutcome, AssistantService, AssistantTarget, TaskItem } from "../../core/application/contracts";
import type { CorePort, MoreAssistant } from "../adapters/CorePort";
import { type AnswerHost, showAnswer } from "../ui/engine/mount";
import type { AnswerField } from "../ui/engine/port";

/** What an answer is drawn with once it comes: the port that turns it into the engine's words, the host's parts, the window it shows in. */
export interface AnswerPlace {
	readonly port: CorePort;
	readonly host: AnswerHost;
	readonly doc: Document;
}

/**
 * The plugin's side of the assistant's runs (F261–F266, F312): «⋯»'s rows as the core offers them, and each run's outcome
 * shown when it comes, wherever Max is by then: it outlives the view, so an answer that comes after the view was closed
 * still shows. A press that joins a run under way gets that run's outcome once; Stop shows nothing, nor does an answer already on the screen (Find by topic's filter); an outcome's detail
 * (a failure's, a write that failed while an answer was marked) goes to the console once.
 */
export class AssistantAnswers implements MoreAssistant {
	private readonly awaited = new Set<Promise<AssistantOutcome>>();

	constructor(
		private readonly service: AssistantService,
		private readonly place: () => Promise<AnswerPlace>,
		private readonly log: (detail: string) => void = (detail) => console.warn(`Task Calendar assistant: ${detail}`),
	) {}

	offers(target: AssistantTarget): readonly AssistantOffer[] {
		return this.service.offers(target.place, target);
	}

	menuRows(target: AssistantTarget & { readonly place: "task" | "selection" }, tasks: readonly TaskItem[]): readonly AssistantOffer[] {
		return this.service.menuRows(target.place, target, tasks);
	}

	get busy(): boolean {
		return this.service.busy;
	}

	onChange(listener: () => void): () => void {
		return this.service.onChange(listener);
	}

	tap(actionId: string, target: AssistantTarget, input?: string): void {
		const run = this.service.tap(actionId, target, input);
		if (run) this.follow(run, actionId, target);
	}

	onTask(actionId: string, taskId: string): void {
		const target: AssistantTarget = { place: "task", taskIds: [taskId] };
		this.follow(this.service.press(actionId, target), actionId, target);
	}

	acceptsInput(actionId: string, text: string): boolean {
		return this.service.acceptsInput(actionId, text);
	}

	private press(actionId: string, target: AssistantTarget): void {
		this.follow(this.service.press(actionId, target), actionId, target);
	}

	/** A run's outcome shown once it comes, however many taps joined it; an action no button has shows nothing. */
	private follow(run: Promise<AssistantOutcome>, actionId: string, target: AssistantTarget): void {
		if (this.awaited.has(run)) return;
		this.awaited.add(run);
		void run.then(
			(outcome) => {
				this.awaited.delete(run);
				void this.show(outcome, actionId, target);
			},
			() => void this.awaited.delete(run),
		);
	}

	private async show(outcome: AssistantOutcome, actionId: string, target: AssistantTarget): Promise<void> {
		if (outcome.kind === "stopped") return;
		if (outcome.detail !== null) this.log(outcome.detail);
		const { port, host, doc } = await this.place();
		showAnswer(doc, host, port.answerOf(outcome, outcome.kind === "task" ? this.field(outcome.context, actionId, target) : null));
	}

	/** The answer's field: its text written to the task the model chose, and the same button pressed again after it. */
	private field(context: AssistantContext | null, actionId: string, target: AssistantTarget): AnswerField | null {
		if (context === null) return null;
		const { words, taskId } = context;
		return {
			placeholder: words.placeholder,
			save: words.save,
			saveAndAsk: words.saveAndAsk,
			write: async (text) => {
				const result = await this.service.addContext(taskId, text);
				if (result.ok) return null;
				this.log(result.detail);
				return result.words;
			},
			again: () => this.press(actionId, target),
		};
	}
}
