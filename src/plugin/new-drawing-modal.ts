import { App, Modal, Setting, type ButtonComponent } from "obsidian";
import { isPaperSide, PAPER_MAX, PAPER_MIN, PAPER_ORDER, paperSize, t, type PaperChoice, type PaperId, type PaperSize } from "../core";

/** 選ぶ所に出す、紙の名前の一覧（"横長（1500×1000）" など） */
export function paperOptions(): Record<string, string> {
	return Object.fromEntries(
		PAPER_ORDER.map((id) => {
			if (id === "custom") return [id, t().paperCustom];
			const { width, height } = paperSize({ paper: id, customWidth: 0, customHeight: 0 });
			return [id, t().paperOption(t().papers[id], width, height)];
		}),
	);
}

/** 新しい絵の紙の大きさを選んでもらう。やめたときは null */
export function askPaperSize(app: App, initial: PaperChoice): Promise<PaperSize | null> {
	return new Promise((resolve) => new NewDrawingModal(app, initial, resolve).open());
}

class NewDrawingModal extends Modal {
	private choice: PaperChoice;
	private result: PaperSize | null = null;
	private customEls: HTMLElement[] = [];
	private errorEl!: HTMLElement;
	private createBtn!: ButtonComponent;

	constructor(app: App, initial: PaperChoice, private resolve: (s: PaperSize | null) => void) {
		super(app);
		this.choice = { ...initial };
	}

	onOpen(): void {
		this.setTitle(t().newDrawing);
		new Setting(this.contentEl).setName(t().paperSize).addDropdown((d) =>
			d
				.addOptions(paperOptions())
				.setValue(this.choice.paper)
				.onChange((v) => {
					this.choice.paper = v as PaperId;
					this.sync();
				}),
		);
		this.sideInput(t().paperWidth, "customWidth");
		this.sideInput(t().paperHeight, "customHeight");
		this.errorEl = this.contentEl.createEl("p", { cls: "oekaki-paper-error", attr: { role: "status" } });
		new Setting(this.contentEl)
			.addButton((b) => b.setButtonText(t().cancel).onClick(() => this.close()))
			.addButton((b) => {
				this.createBtn = b.setButtonText(t().create).setCta().onClick(() => this.submit());
			});
		this.sync();
		// いつもの大きさでよければ、Enter ですぐ描きはじめられる
		this.createBtn.buttonEl.focus();
	}

	onClose(): void {
		this.contentEl.empty();
		this.resolve(this.result);
	}

	private sideInput(name: string, key: "customWidth" | "customHeight") {
		const row = new Setting(this.contentEl).setName(name).addText((text) => {
			text.inputEl.type = "number";
			text.inputEl.min = String(PAPER_MIN);
			text.inputEl.max = String(PAPER_MAX);
			text.setValue(String(this.choice[key])).onChange((v) => {
				this.choice[key] = v.trim() ? Number(v) : NaN;
				this.sync();
			});
			text.inputEl.addEventListener("keydown", (e) => {
				if (e.key !== "Enter" || e.isComposing) return;
				e.preventDefault();
				this.submit();
			});
		});
		this.customEls.push(row.settingEl);
	}

	private isValid(): boolean {
		const c = this.choice;
		return c.paper !== "custom" || (isPaperSide(c.customWidth) && isPaperSide(c.customHeight));
	}

	private sync() {
		const valid = this.isValid();
		for (const el of this.customEls) el.toggle(this.choice.paper === "custom");
		this.errorEl.setText(valid ? "" : t().paperSideError(PAPER_MIN, PAPER_MAX));
		this.createBtn.setDisabled(!valid);
	}

	private submit() {
		if (!this.isValid()) return;
		this.result = paperSize(this.choice);
		this.close();
	}
}
