import { Notice, TextFileView, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import { OekakiEditor, OekakiFormatError, parseDocument, serializeDocument } from "../core";
import type OekakiPlugin from "./main";
import { askOverwrite } from "./overwrite-modal";
import { availablePath, errorText, joinPath } from "./paths";

export const VIEW_TYPE = "oekaki-view";

/**
 * .oekaki ファイルを開くお絵描き画面。
 * 読み込み中や、読めなかったファイルのときは、元の中身をそのまま返して上書きしない。
 */
export class OekakiView extends TextFileView {
	private editor: OekakiEditor | null = null;
	private state: "loading" | "ready" | "broken" = "loading";
	/** ファイルから読んだままの中身 */
	private raw = "";
	private loadToken = 0;
	private errorEl: HTMLElement | null = null;
	/** このファイルの PNG を上書きしてよいと確かめ済み */
	private pngApproved = false;

	constructor(leaf: WorkspaceLeaf, private plugin: OekakiPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getIcon(): string {
		return "brush";
	}

	getDisplayText(): string {
		return this.file?.basename ?? "Oekaki";
	}

	async onOpen(): Promise<void> {
		this.ensureEditor();
	}

	async onClose(): Promise<void> {
		this.editor?.destroy();
		this.editor = null;
	}

	private ensureEditor(): OekakiEditor {
		if (this.editor) return this.editor;
		this.contentEl.addClass("oekaki-view");
		const editor = new OekakiEditor(this.contentEl, {
			settings: this.plugin.settings.tools,
			onChange: () => {
				if (this.state === "ready") this.requestSave();
			},
			onSettingsChange: (s) => this.plugin.saveToolSettings(s),
			setIcon: (el, name) => setIcon(el, name),
		});
		const png = editor.actionsEl.createEl("button", { text: "画像で保存", attr: { type: "button", title: "完成画像（PNG）を、同じフォルダに保存します" } });
		png.addEventListener("click", () => void this.savePng());
		this.editor = editor;
		return editor;
	}

	setViewData(data: string, clear: boolean): void {
		const editor = this.ensureEditor();
		const token = ++this.loadToken;
		this.raw = data;
		if (clear) this.pngApproved = false;
		this.showError(null);

		if (!data.trim()) {
			// 作ったばかりの空のファイル。白紙から始めて、すぐ中身を書き込む
			editor.newDrawing();
			this.state = "ready";
			this.requestSave();
			return;
		}
		let doc;
		try {
			doc = parseDocument(data);
		} catch (e) {
			this.fail(e);
			return;
		}
		this.state = "loading";
		editor.load(doc).then(
			() => {
				if (token !== this.loadToken) return;
				this.state = "ready";
				editor.focus();
			},
			(e) => {
				if (token === this.loadToken) this.fail(e);
			},
		);
	}

	getViewData(): string {
		if (this.state !== "ready" || !this.editor) return this.raw;
		this.raw = serializeDocument(this.editor.toDocument());
		return this.raw;
	}

	clear(): void {
		this.loadToken++;
		this.state = "loading";
		this.raw = "";
		this.showError(null);
	}

	private fail(e: unknown) {
		this.state = "broken";
		const message = e instanceof OekakiFormatError ? e.message : "この絵を開けませんでした：" + errorText(e);
		this.showError(message);
	}

	private showError(message: string | null) {
		this.contentEl.toggleClass("is-broken", message !== null);
		this.errorEl?.remove();
		this.errorEl = null;
		if (message === null) return;
		this.errorEl = this.contentEl.createDiv({ cls: "oekaki-error" });
		this.errorEl.createEl("p", { text: message });
		this.errorEl.createEl("p", { text: "ファイルを守るため、このファイルには何も書き込みません。", cls: "oekaki-error-sub" });
	}

	/** 見えているレイヤーを1枚にまとめた PNG を、.oekaki と同じフォルダに保存する */
	private async savePng(): Promise<void> {
		const file = this.file;
		const editor = this.editor;
		if (!file || !editor || this.state !== "ready") return;
		try {
			const data = await (await editor.toPNG()).arrayBuffer();
			const folder = file.parent?.path ?? "";
			let path = joinPath(folder, `${file.basename}.png`);
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile && !this.pngApproved) {
				const choice = await askOverwrite(this.app, path);
				if (choice === "cancel") return;
				if (choice === "rename") path = availablePath(this.app, folder, file.basename, "png");
				else this.pngApproved = true;
			} else if (existing && !(existing instanceof TFile)) {
				path = availablePath(this.app, folder, file.basename, "png");
			}
			const target = this.app.vault.getAbstractFileByPath(path);
			if (target instanceof TFile) await this.app.vault.modifyBinary(target, data);
			else await this.app.vault.createBinary(path, data);
			new Notice(`「${path}」を保存しました`);
		} catch (e) {
			new Notice("画像を保存できませんでした：" + errorText(e), 0);
		}
	}
}
