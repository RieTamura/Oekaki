import { App, PluginSettingTab, normalizePath, type SettingDefinitionItem } from "obsidian";
import { isPaperSide, PAPER_MAX, PAPER_MIN, PAPER_ORDER, PAPER_SIZES, t, TOOL_ORDER, TOOLS, visibleTools, type PaperChoice, type ToolId, type ToolSettings } from "../core";
import type OekakiPlugin from "./main";
import { paperOptions } from "./new-drawing-modal";

export interface OekakiPluginSettings extends PaperChoice {
	/** 新しい絵（.oekaki と PNG）を作るフォルダ。空なら vault のいちばん上 */
	folder: string;
	/** お絵描き画面に並べない道具。あとから増えた道具が見えるよう、かくすほうを残す */
	hiddenTools: ToolId[];
	/** 道具・色・太さの好み */
	tools?: Partial<ToolSettings>;
}

export const DEFAULT_PLUGIN_SETTINGS: OekakiPluginSettings = {
	folder: "Oekaki",
	paper: "landscape",
	customWidth: PAPER_SIZES.landscape.width,
	customHeight: PAPER_SIZES.landscape.height,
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
				name: t().paperSetting,
				desc: t().paperSettingDesc,
				aliases: ["size", "canvas", "大きさ", "キャンバス"],
				control: { type: "dropdown", key: "paper", options: paperOptions() },
			},
			this.sideSetting(t().paperWidth, "customWidth"),
			this.sideSetting(t().paperHeight, "customHeight"),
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

	/** 「数字で決める」を選んだときだけ出す、横・縦の欄 */
	private sideSetting(name: string, key: "customWidth" | "customHeight"): SettingDefinitionItem {
		return {
			name,
			desc: t().paperSideDesc(PAPER_MIN, PAPER_MAX),
			visible: () => this.plugin.settings.paper === "custom",
			control: {
				type: "number",
				key,
				min: PAPER_MIN,
				max: PAPER_MAX,
				step: 1,
				validate: (v) => (isPaperSide(v) ? undefined : t().paperSideError(PAPER_MIN, PAPER_MAX)),
			},
		};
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
		if (key === "paper") {
			const paper = PAPER_ORDER.find((p) => p === value);
			if (!paper) return;
			this.plugin.settings.paper = paper;
			await this.plugin.saveSettings();
			this.refreshDomState();
			return;
		}
		if (key === "customWidth" || key === "customHeight") {
			if (!isPaperSide(value)) return;
			this.plugin.settings[key] = value;
			await this.plugin.saveSettings();
			return;
		}
		if (key !== "folder") return;
		const v = typeof value === "string" ? value.trim() : "";
		this.plugin.settings.folder = v ? normalizePath(v) : "";
		await this.plugin.saveSettings();
	}
}
