import type { IconName } from "./icons";

export type ToolId = "pen" | "pencil" | "water" | "air" | "marker" | "crayon" | "fude" | "blur" | "eraser" | "lasso" | "move" | "pick";

export interface ToolDef {
	/** キーボードで選ぶときのキー */
	key: string;
	icon: IconName;
	/** 筆の跡を置く間隔（太さに対する割合）。描かない道具にはない */
	spacing?: number;
	/** 一筆を下書き用のキャンバスにためてから、最後にまとめて描く */
	buffered?: boolean;
	/** 色を塗る筆。画面では1つのプルダウンにまとめる */
	brush?: boolean;
}

export const TOOLS: Record<ToolId, ToolDef> = {
	pen: { key: "1", icon: "pen", spacing: 0.12, buffered: true, brush: true },
	pencil: { key: "2", icon: "pencil", spacing: 0.25, buffered: true, brush: true },
	water: { key: "3", icon: "droplet", spacing: 0.2, buffered: true, brush: true },
	air: { key: "4", icon: "spray-can", spacing: 0.12, brush: true },
	// 5 は前から「ぼかし」なので、あとから足した筆は 6 から
	marker: { key: "6", icon: "highlighter", spacing: 0.08, buffered: true, brush: true },
	crayon: { key: "7", icon: "pencil-line", spacing: 0.2, buffered: true, brush: true },
	fude: { key: "8", icon: "paintbrush", spacing: 0.05, buffered: true, brush: true },
	blur: { key: "5", icon: "circle-dashed", spacing: 0.3 },
	eraser: { key: "e", icon: "eraser", spacing: 0.15 },
	lasso: { key: "l", icon: "lasso" },
	move: { key: "v", icon: "move" },
	pick: { key: "i", icon: "pipette" },
};

export const TOOL_ORDER = Object.keys(TOOLS) as ToolId[];

/** プルダウンにまとめる筆 */
export const BRUSHES = TOOL_ORDER.filter((id) => TOOLS[id].brush);

/** 並べる道具。知らない名前は無視し、全部かくれてしまうときは全部見せる */
export function visibleTools(hidden: unknown): ToolId[] {
	const list = TOOL_ORDER.filter((id) => !(Array.isArray(hidden) && hidden.includes(id)));
	return list.length ? list : [...TOOL_ORDER];
}

/** 描き手の好み。絵そのものではないので、編集用ファイルには入れない */
export interface ToolSettings {
	tool: ToolId;
	/** 最後に使った筆。消しゴムなどから戻るときに使う */
	brush: ToolId;
	color: string;
	/** ペンタブの筆圧を使う */
	pressure: boolean;
	size: Record<ToolId, number>;
	opacity: Record<ToolId, number>;
}

export const DEFAULT_SETTINGS: ToolSettings = {
	tool: "water",
	brush: "water",
	color: "#7fb2de",
	pressure: true,
	size: { pen: 6, pencil: 5, water: 60, air: 110, marker: 40, crayon: 26, fude: 40, blur: 50, eraser: 36, lasso: 1, move: 1, pick: 1 },
	opacity: { pen: 100, pencil: 85, water: 60, air: 45, marker: 50, crayon: 90, fude: 100, blur: 70, eraser: 100, lasso: 100, move: 100, pick: 100 },
};

export const SIZE_MIN = 1;
export const SIZE_MAX = 240;

/** 色見本。名前は i18n.ts の swatches にある（同じ並び） */
export const SWATCHES: string[] = [
	"#7fb2de", "#2e4f8f", "#ee8c5a", "#ecaab9", "#e9cd4f", "#c69a4b",
	"#93c35e", "#2f6b40", "#7a5434", "#7d92b4", "#8a8b90", "#262423",
];

/** 保存してあった設定を、今の道具の形に合わせて読み込む（足りない所は初期値） */
export function mergeSettings(saved?: Partial<ToolSettings> | null): ToolSettings {
	const d = DEFAULT_SETTINGS;
	const s = saved ?? {};
	const pickNum = (src: unknown, id: ToolId, def: number, min: number, max: number) => {
		const v = (src as Record<string, unknown> | undefined)?.[id];
		return typeof v === "number" && isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
	};
	const size = {} as Record<ToolId, number>;
	const opacity = {} as Record<ToolId, number>;
	for (const id of TOOL_ORDER) {
		size[id] = pickNum(s.size, id, d.size[id], SIZE_MIN, SIZE_MAX);
		opacity[id] = pickNum(s.opacity, id, d.opacity[id], 5, 100);
	}
	const tool = s.tool && s.tool in TOOLS ? s.tool : d.tool;
	const brush = [tool, s.brush].find((id) => id && BRUSHES.includes(id)) ?? d.brush;
	return {
		tool,
		brush,
		color: typeof s.color === "string" && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color.toLowerCase() : d.color,
		pressure: typeof s.pressure === "boolean" ? s.pressure : d.pressure,
		size,
		opacity,
	};
}
