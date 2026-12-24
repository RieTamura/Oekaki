import { App, PluginSettingTab, normalizePath, type SettingDefinitionItem } from "obsidian";
import { t, TOOL_ORDER, TOOLS, visibleTools, type ToolId, type ToolSettings } from "../core";
import type OekakiPlugin from "./main";

export interface OekakiPluginSettings {
	/** 新しい絵（.oekaki と PNG）を作るフォルダ。空なら vault のいちばん上 */
	folder: string;
	/** お絵描き画面に並べない道具。あとから増えた道具が見えるよう、かくすほうを残す */
	hiddenTools: ToolId[];
	/** 道具・色・太さの好み */
	tools?: Partial<ToolSettings>;
}

export const DEFAULT_PLUGIN_SETTINGS: OekakiPluginSettings = {
	folder: "Oekaki",
	hiddenTools: [],
};

/** 道具のオン・オフの設定につける名前（"tool:pen" など） */
const TOOL_KEY = "tool:";

function toolOf(key: string): ToolId | undefined {
	return TOOL_ORDER.find((id) => TOOL_KEY + id === key);
}

export class OekakiSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: OekakiPlugin) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: t().folderSetting,
				desc: t().folderSettingDesc,
				aliases: ["folder", "保存先"],
				control: { type: "folder", key: "folder", placeholder: "Oekaki" },
			},
			{
				type: "group",
				heading: t().toolsSetting,
				items: TOOL_ORDER.map((id) => ({
					name: t().tools[id].name,
					desc: t().toolSettingDesc(TOOLS[id].key.toUpperCase()),
					control: {
						type: "toggle" as const,
						key: TOOL_KEY + id,
						// 最後の1つは、オフにできないようにする
						disabled: () => {
							const shown = this.shownTools();
							return shown.length === 1 && shown[0] === id;
						},
					},
				})),
			},
		];
	}

	private shownTools(): ToolId[] {
		return visibleTools(this.plugin.settings.hiddenTools);
	}

	getControlValue(key: string): unknown {
		const id = toolOf(key);
		return id ? this.shownTools().includes(id) : super.getControlValue(key);
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const id = toolOf(key);
		if (id) {
			const shown = this.shownTools();
			const next = TOOL_ORDER.filter((n) => (n === id ? value === true : shown.includes(n)));
			if (next.length) await this.plugin.setHiddenTools(TOOL_ORDER.filter((n) => !next.includes(n)));
			this.refreshDomState();
			return;
		}
		if (key !== "folder") return;
		const v = typeof value === "string" ? value.trim() : "";
		this.plugin.settings.folder = v ? normalizePath(v) : "";
		await this.plugin.saveSettings();
	}
}
