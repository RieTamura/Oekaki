import { App, PluginSettingTab, normalizePath, type SettingDefinitionItem } from "obsidian";
import type { ToolSettings } from "../core";
import type OekakiPlugin from "./main";

export interface OekakiPluginSettings {
	/** 新しい絵（.oekaki と PNG）を作るフォルダ。空なら vault のいちばん上 */
	folder: string;
	/** 道具・色・太さの好み */
	tools?: Partial<ToolSettings>;
}

export const DEFAULT_PLUGIN_SETTINGS: OekakiPluginSettings = {
	folder: "Oekaki",
};

export class OekakiSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: OekakiPlugin) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: "絵を保存するフォルダ",
				desc: "新しい絵の編集用ファイル（.oekaki）を作る場所です。「画像で保存」した PNG も、同じフォルダにできます。空にすると vault のいちばん上に作ります。",
				aliases: ["folder", "保存先"],
				control: { type: "folder", key: "folder", placeholder: "Oekaki" },
			},
		];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key !== "folder") return;
		const v = typeof value === "string" ? value.trim() : "";
		this.plugin.settings.folder = v ? normalizePath(v) : "";
		await this.plugin.saveSettings();
	}
}
