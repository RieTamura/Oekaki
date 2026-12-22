import { App, Modal, Setting } from "obsidian";
import { t } from "../core";

export type OverwriteChoice = "overwrite" | "rename" | "cancel";

/** 同じ名前のファイルがあるとき、確かめずに上書きしないための確認 */
export function askOverwrite(app: App, path: string): Promise<OverwriteChoice> {
	return new Promise((resolve) => new OverwriteModal(app, path, resolve).open());
}

class OverwriteModal extends Modal {
	private choice: OverwriteChoice = "cancel";

	constructor(app: App, private path: string, private resolve: (c: OverwriteChoice) => void) {
		super(app);
	}

	onOpen(): void {
		this.setTitle(t().overwriteTitle);
		this.contentEl.createEl("p", { text: t().overwriteText(this.path) });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText(t().cancel).onClick(() => this.pick("cancel")))
			.addButton((b) => b.setButtonText(t().saveAsNew).onClick(() => this.pick("rename")))
			.addButton((b) => b.setButtonText(t().overwrite).setDestructive().onClick(() => this.pick("overwrite")));
	}

	private pick(c: OverwriteChoice) {
		this.choice = c;
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
		this.resolve(this.choice);
	}
}
