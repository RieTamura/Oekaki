import type { IconName } from "./icons";

export type ToolId = "pen" | "pencil" | "water" | "air" | "blur" | "eraser" | "lasso" | "move" | "pick";

export interface ToolDef {
	name: string;
	/** キーボードで選ぶときのキー */
	key: string;
	icon: IconName;
	tip: string;
	/** 筆の跡を置く間隔（太さに対する割合）。描かない道具にはない */
	spacing?: number;
	/** 一筆を下書き用のキャンバスにためてから、最後にまとめて描く */
	buffered?: boolean;
}

export const TOOLS: Record<ToolId, ToolDef> = {
	pen: { name: "ペン", key: "1", icon: "pen", spacing: 0.12, buffered: true, tip: "くっきりした線。筆圧で太さが変わります。" },
	pencil: { name: "鉛筆", key: "2", icon: "pencil", spacing: 0.25, buffered: true, tip: "紙の目に沿ってかすれる線。軽く描くと薄くなります。" },
	water: { name: "水彩", key: "3", icon: "droplet", spacing: 0.2, buffered: true, tip: "ペンを離すと、色がにじんでふちが少し濃くなります。重ねると深い色に。" },
	air: { name: "エアブラシ", key: "4", icon: "spray-can", spacing: 0.12, tip: "ふんわり吹きつけます。同じ所を何度もなぞると濃くなります。" },
	blur: { name: "ぼかし", key: "5", icon: "circle-dashed", spacing: 0.3, tip: "なぞったところの色がなじみます。境目をやわらかくするのに。" },
	eraser: { name: "消しゴム", key: "e", icon: "eraser", spacing: 0.15, tip: "選んでいるレイヤーだけを消します。濃さを下げると薄く消せます。" },
	lasso: { name: "投げ縄", key: "l", icon: "lasso", tip: "消したい所をぐるっと囲んで、Deleteキーか「囲んだ所を消す」で消せます。選んでいるレイヤーだけが消えます。「移動」で動かすこともできます。" },
	move: { name: "移動", key: "v", icon: "move", tip: "ドラッグすると、選んでいるレイヤーの絵が動きます。先に投げ縄で囲むと、囲んだ所だけが動きます。" },
	pick: { name: "スポイト", key: "i", icon: "pipette", tip: "絵の色をクリックすると、その色を使えます（Altを押しながらでも）。" },
};

export const TOOL_ORDER = Object.keys(TOOLS) as ToolId[];

/** 描き手の好み。絵そのものではないので、編集用ファイルには入れない */
export interface ToolSettings {
	tool: ToolId;
	color: string;
	/** ペンタブの筆圧を使う */
	pressure: boolean;
	size: Record<ToolId, number>;
	opacity: Record<ToolId, number>;
}

export const DEFAULT_SETTINGS: ToolSettings = {
	tool: "water",
	color: "#7fb2de",
	pressure: true,
	size: { pen: 6, pencil: 5, water: 60, air: 110, blur: 50, eraser: 36, lasso: 1, move: 1, pick: 1 },
	opacity: { pen: 100, pencil: 85, water: 60, air: 45, blur: 70, eraser: 100, lasso: 100, move: 100, pick: 100 },
};

export const SIZE_MIN = 1;
export const SIZE_MAX = 240;

export const SWATCHES: [name: string, color: string][] = [
	["空", "#7fb2de"], ["群青", "#2e4f8f"], ["夕焼け", "#ee8c5a"], ["桜", "#ecaab9"], ["菜の花", "#e9cd4f"], ["黄土", "#c69a4b"],
	["若葉", "#93c35e"], ["深緑", "#2f6b40"], ["土", "#7a5434"], ["遠い山", "#7d92b4"], ["灰", "#8a8b90"], ["墨", "#262423"],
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
	return {
		tool: s.tool && s.tool in TOOLS ? s.tool : d.tool,
		color: typeof s.color === "string" && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color.toLowerCase() : d.color,
		pressure: typeof s.pressure === "boolean" ? s.pressure : d.pressure,
		size,
		opacity,
	};
}
