import { App, Modal, Setting } from "obsidian";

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
		this.setTitle("同じ名前の画像があります");
		this.contentEl.createEl("p", { text: `「${this.path}」はもうあります。どうしますか？` });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText("やめる").onClick(() => this.pick("cancel")))
			.addButton((b) => b.setButtonText("別の名前で保存").onClick(() => this.pick("rename")))
			.addButton((b) => b.setButtonText("上書きする").setDestructive().onClick(() => this.pick("overwrite")));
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
