import { Notice, Plugin, TFolder, debounce, type TFile, getLanguage } from "obsidian";
import { FILE_EXTENSION, setLocale, t, type PaperSize, type ToolId, type ToolSettings } from "../core";
import { askPaperSize } from "./new-drawing-modal";
import { availablePath, drawingName, errorText } from "./paths";
import { DEFAULT_PLUGIN_SETTINGS, OekakiSettingTab, type OekakiPluginSettings } from "./settings";
import { OekakiView, VIEW_TYPE } from "./view";

export default class OekakiPlugin extends Plugin {
	settings: OekakiPluginSettings = { ...DEFAULT_PLUGIN_SETTINGS };
	/** 作ったばかりで、まだ中身のない絵の大きさ。お絵描き画面が白紙を用意するときに使う */
	readonly newSizes = new WeakMap<TFile, PaperSize>();

	async onload(): Promise<void> {
		// Obsidian の表示言語が日本語なら日本語、それ以外は英語で出す
		setLocale(getLanguage());
		await this.loadSettings();
		this.registerView(VIEW_TYPE, (leaf) => new OekakiView(leaf, this));
		// .oekaki をクリックすると、お絵描き画面で開く
		this.registerExtensions([FILE_EXTENSION], VIEW_TYPE);
		this.addRibbonIcon("brush", t().newDrawing, () => void this.createDrawing());
		this.addCommand({ id: "new-drawing", name: t().newDrawing, callback: () => void this.createDrawing() });
		this.addSettingTab(new OekakiSettingTab(this.app, this));
	}

	async createDrawing(): Promise<void> {
		const size = await askPaperSize(this.app, this.settings);
		if (!size) return;
		try {
			const folder = this.settings.folder;
			if (folder) {
				const found = this.app.vault.getAbstractFileByPath(folder);
				if (!found) await this.app.vault.createFolder(folder);
				else if (!(found instanceof TFolder)) throw new Error(t().notAFolder(folder));
			}
			const path = availablePath(this.app, folder, drawingName(), FILE_EXTENSION);
			const file = await this.app.vault.create(path, "");
			this.newSizes.set(file, size);
			await this.app.workspace.getLeaf("tab").openFile(file);
		} catch (e) {
			new Notice(t().newDrawingFailed(errorText(e)), 0);
		}
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<OekakiPluginSettings> | null;
		this.settings = { ...DEFAULT_PLUGIN_SETTINGS, ...saved };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** 並べない道具を変えて、開いているお絵描き画面にもすぐ効かせる */
	async setHiddenTools(hidden: ToolId[]): Promise<void> {
		this.settings.hiddenTools = hidden;
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof OekakiView) leaf.view.setHiddenTools(hidden);
		}
		await this.saveSettings();
	}

	private saveToolsLater = debounce(() => void this.saveSettings(), 1000, true);

	saveToolSettings(tools: ToolSettings): void {
		this.settings.tools = tools;
		this.saveToolsLater();
	}
}
