import { Modal, Setting, TextComponent, type App } from "obsidian";

/** What a rename asks for: the name now, why a typed one is refused (null: it isn't), and the rename itself. */
export interface RenameAsk {
	readonly title: string;
	readonly name: string;
	refused(name: string): string | null;
	rename(name: string): Promise<void>;
}

/** A name typed anew in a window of its own, written only on Rename: a rename that changes more than the setting. */
export class RenameModal extends Modal {
	constructor(
		app: App,
		private readonly ask: RenameAsk,
	) {
		super(app);
	}

	override onOpen(): void {
		this.setTitle(this.ask.title);
		let name = this.ask.name;
		const submit = async () => {
			const refusal = this.ask.refused(name);
			why.textContent = refusal ?? "";
			if (refusal) return;
			await this.ask.rename(name);
			this.close();
		};
		const field = new TextComponent(this.contentEl).setValue(name).onChange((value) => {
			name = value;
			why.textContent = "";
		});
		field.inputEl.addClass("tc-rename-field");
		field.inputEl.setAttribute("aria-label", this.ask.title);
		field.inputEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter") void submit();
		});
		window.setTimeout(() => field.inputEl.select(), 0);
		const why = this.contentEl.createDiv("tc-rename-refusal mod-warning");
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) => b.setButtonText("Rename").setCta().onClick(() => void submit()));
	}

	override onClose(): void {
		this.contentEl.empty();
	}
}
