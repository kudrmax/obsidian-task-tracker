import { Modal, Setting, type App } from "obsidian";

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
		let why: HTMLElement | null = null;
		const submit = async () => {
			const refusal = this.ask.refused(name);
			if (why) why.textContent = refusal ?? "";
			if (refusal) return;
			await this.ask.rename(name);
			this.close();
		};
		new Setting(this.contentEl).addText((t) => {
			t.setValue(name).onChange((value) => {
				name = value;
				if (why) why.textContent = "";
			});
			t.inputEl.addEventListener("keydown", (e) => {
				if (e.key === "Enter") void submit();
			});
			window.setTimeout(() => t.inputEl.select(), 0);
		});
		why = this.contentEl.createDiv("mod-warning");
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
			.addButton((b) => b.setButtonText("Rename").setCta().onClick(() => void submit()));
	}

	override onClose(): void {
		this.contentEl.empty();
	}
}
