import { Notice, TextFileView, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import { OekakiEditor, OekakiFormatError, paperSize, parseDocument, serializeDocument, t, type ToolId } from "../core";
import type OekakiPlugin from "./main";
import { askOverwrite } from "./overwrite-modal";
import { availablePath, errorText, joinPath } from "./paths";
import { findPostToBluesky } from "./post-to-bluesky";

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
			dom: {
				el: (tag, parent) => parent.createEl(tag),
				canvas: () => createEl("canvas"),
				fragment: () => createFragment(),
			},
			settings: this.plugin.settings.tools,
			hiddenTools: this.plugin.settings.hiddenTools,
			onChange: () => {
				if (this.state === "ready") this.requestSave();
			},
			onSettingsChange: (s) => this.plugin.saveToolSettings(s),
			setIcon: (el, name) => setIcon(el, name),
		});
		const png = editor.actionsEl.createEl("button", { text: t().savePng, attr: { type: "button", title: t().savePngTitle } });
		png.addEventListener("click", () => void this.savePng());
		// Post To Bluesky が入っているときだけ、投稿のボタンを出す
		if (findPostToBluesky(this.app)) {
			const post = editor.actionsEl.createEl("button", {
				text: t().postToBluesky,
				attr: { type: "button", title: t().postToBlueskyTitle },
			});
			post.addEventListener("click", () => void this.postToBluesky());
		}
		this.editor = editor;
		return editor;
	}

	setHiddenTools(hidden: ToolId[]): void {
		this.editor?.setHiddenTools(hidden);
	}

	setViewData(data: string, clear: boolean): void {
		const editor = this.ensureEditor();
		const token = ++this.loadToken;
		this.raw = data;
		if (clear) this.pngApproved = false;
		this.showError(null);

		if (!data.trim()) {
			// 作ったばかりの空のファイル。白紙から始めて、すぐ中身を書き込む
			editor.newDrawing((this.file && this.plugin.newSizes.get(this.file)) ?? paperSize(this.plugin.settings));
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
		const message = e instanceof OekakiFormatError ? e.message : t().openFailed(errorText(e));
		this.showError(message);
	}

	private showError(message: string | null) {
		this.contentEl.toggleClass("is-broken", message !== null);
		this.errorEl?.remove();
		this.errorEl = null;
		if (message === null) return;
		this.errorEl = this.contentEl.createDiv({ cls: "oekaki-error" });
		this.errorEl.createEl("p", { text: message });
		this.errorEl.createEl("p", { text: t().fileProtected, cls: "oekaki-error-sub" });
	}

	/** 画像を保存して、Post To Bluesky の投稿画面に添付して開く */
	private async postToBluesky(): Promise<void> {
		const ptb = findPostToBluesky(this.app);
		if (!ptb) {
			new Notice(t().ptbMissing);
			return;
		}
		const png = await this.savePng();
		if (!png) return;
		try {
			ptb.openPostModal("", null, [png]);
		} catch (e) {
			new Notice(t().ptbFailed(errorText(e)), 0);
		}
	}

	/** 見えているレイヤーを1枚にまとめた PNG を、.oekaki と同じフォルダに保存する。保存した画像を返す */
	private async savePng(): Promise<TFile | null> {
		const file = this.file;
		const editor = this.editor;
		if (!file || !editor || this.state !== "ready") return null;
		try {
			const data = await (await editor.toPNG()).arrayBuffer();
			const folder = file.parent?.path ?? "";
			let path = joinPath(folder, `${file.basename}.png`);
			const existing = this.app.vault.getAbstractFileByPath(path);
			if (existing instanceof TFile && !this.pngApproved) {
				const choice = await askOverwrite(this.app, path);
				if (choice === "cancel") return null;
				if (choice === "rename") path = availablePath(this.app, folder, file.basename, "png");
				else this.pngApproved = true;
			} else if (existing && !(existing instanceof TFile)) {
				path = availablePath(this.app, folder, file.basename, "png");
			}
			const target = this.app.vault.getAbstractFileByPath(path);
			let saved: TFile;
			if (target instanceof TFile) {
				await this.app.vault.modifyBinary(target, data);
				saved = target;
			} else {
				saved = await this.app.vault.createBinary(path, data);
			}
			new Notice(t().saved(path));
			return saved;
		} catch (e) {
			new Notice(t().saveFailed(errorText(e)), 0);
			return null;
		}
	}
}
