import { Notice, Plugin, TFolder, debounce } from "obsidian";
import { FILE_EXTENSION, type ToolSettings } from "../core";
import { availablePath, drawingName, errorText } from "./paths";
import { DEFAULT_PLUGIN_SETTINGS, OekakiSettingTab, type OekakiPluginSettings } from "./settings";
import { OekakiView, VIEW_TYPE } from "./view";

export default class OekakiPlugin extends Plugin {
	settings: OekakiPluginSettings = { ...DEFAULT_PLUGIN_SETTINGS };

	async onload(): Promise<void> {
		await this.loadSettings();
		this.registerView(VIEW_TYPE, (leaf) => new OekakiView(leaf, this));
		// .oekaki をクリックすると、お絵描き画面で開く
		this.registerExtensions([FILE_EXTENSION], VIEW_TYPE);
		this.addRibbonIcon("brush", "新しい絵を描く", () => void this.createDrawing());
		this.addCommand({ id: "new-drawing", name: "新しい絵を描く", callback: () => void this.createDrawing() });
		this.addSettingTab(new OekakiSettingTab(this.app, this));
	}

	async createDrawing(): Promise<void> {
		try {
			const folder = this.settings.folder;
			if (folder) {
				const found = this.app.vault.getAbstractFileByPath(folder);
				if (!found) await this.app.vault.createFolder(folder);
				else if (!(found instanceof TFolder)) throw new Error(`「${folder}」はフォルダではありません。設定で保存先を直してください`);
			}
			const path = availablePath(this.app, folder, drawingName(), FILE_EXTENSION);
			const file = await this.app.vault.create(path, "");
			await this.app.workspace.getLeaf("tab").openFile(file);
		} catch (e) {
			new Notice("新しい絵を作れませんでした：" + errorText(e), 0);
		}
	}

	async loadSettings(): Promise<void> {
		const saved = (await this.loadData()) as Partial<OekakiPluginSettings> | null;
		this.settings = { ...DEFAULT_PLUGIN_SETTINGS, ...saved };
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private saveToolsLater = debounce(() => void this.saveSettings(), 1000, true);

	saveToolSettings(tools: ToolSettings): void {
		this.settings.tools = tools;
		this.saveToolsLater();
	}
}
