// お絵描き部品の入口。プラグインと Web アプリは、ここから読み込む。
export { OekakiEditor, type EditorOptions } from "./editor";
export {
	parseDocument,
	serializeDocument,
	OekakiFormatError,
	FILE_EXTENSION,
	FORMAT_VERSION,
	MAX_LAYERS,
	type OekakiDocument,
	type OekakiLayerData,
} from "./format";
export {
	isPaperSide,
	paperSize,
	PAPER_MAX,
	PAPER_MIN,
	PAPER_ORDER,
	PAPER_SIZES,
	type PaperChoice,
	type PaperId,
	type PaperSize,
} from "./paper";
export { mergeSettings, visibleTools, BRUSHES, DEFAULT_SETTINGS, TOOL_ORDER, TOOLS, type ToolSettings, type ToolId } from "./tools";
export type { IconName } from "./icons";
export type { DomFactory } from "./dom";
export { setLocale, t, type Locale, type Messages } from "./i18n";
