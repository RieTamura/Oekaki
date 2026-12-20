// 編集用ファイル（.oekaki）の形。レイヤーを1枚ずつ PNG で残す。
// 画面やキャンバスには触らないので、テストからもそのまま使える。

export const FILE_EXTENSION = "oekaki";
export const FORMAT_VERSION = 1;
export const MAX_LAYERS = 8;
export const MAX_SIDE = 8192;

export interface OekakiLayerData {
	name: string;
	visible: boolean;
	/** 0〜1 */
	opacity: number;
	/** data:image/png;base64,... */
	image: string;
}

export interface OekakiDocument {
	format: "oekaki";
	version: number;
	width: number;
	height: number;
	/** 紙の目を見せる */
	paperTexture: boolean;
	/** 選んでいたレイヤー（layers の何番目か） */
	activeLayer: number;
	/** 奥から手前の順 */
	layers: OekakiLayerData[];
}

/** 編集用ファイルが読めないとき。message はそのまま画面に出せる文 */
export class OekakiFormatError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OekakiFormatError";
	}
}

export function serializeDocument(doc: OekakiDocument): string {
	return JSON.stringify(doc);
}

const PNG_PREFIX = "data:image/png;base64,";

export function parseDocument(text: string): OekakiDocument {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		throw new OekakiFormatError("編集用ファイルを読めませんでした。ファイルが壊れているかもしれません。");
	}
	if (!isObject(raw) || raw.format !== "oekaki") {
		throw new OekakiFormatError("Oekaki の編集用ファイルではありません。");
	}
	if (typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) {
		throw new OekakiFormatError("編集用ファイルの版が読み取れません。");
	}
	if (raw.version > FORMAT_VERSION) {
		throw new OekakiFormatError("新しい版の Oekaki で作られたファイルです。Oekaki を更新してから開いてください。");
	}
	const width = raw.width, height = raw.height;
	if (!isSide(width) || !isSide(height)) {
		throw new OekakiFormatError("絵の大きさが読み取れません。");
	}
	const layers = raw.layers;
	if (!Array.isArray(layers) || layers.length < 1 || layers.length > MAX_LAYERS) {
		throw new OekakiFormatError(`レイヤーの数が正しくありません（1〜${MAX_LAYERS}枚）。`);
	}
	const parsed: OekakiLayerData[] = layers.map((L, i) => {
		const n = i + 1;
		if (!isObject(L)) throw new OekakiFormatError(`${n}枚目のレイヤーが読み取れません。`);
		if (typeof L.image !== "string" || !L.image.startsWith(PNG_PREFIX)) {
			throw new OekakiFormatError(`${n}枚目のレイヤーの画像が読み取れません。`);
		}
		const opacity = typeof L.opacity === "number" && isFinite(L.opacity) ? Math.min(1, Math.max(0, L.opacity)) : 1;
		return {
			name: typeof L.name === "string" && L.name.trim() ? L.name : `レイヤー${n}`,
			visible: typeof L.visible === "boolean" ? L.visible : true,
			opacity,
			image: L.image,
		};
	});
	const a = raw.activeLayer;
	const activeLayer = typeof a === "number" && Number.isInteger(a) ? Math.min(parsed.length - 1, Math.max(0, a)) : parsed.length - 1;
	return {
		format: "oekaki",
		version: FORMAT_VERSION,
		width,
		height,
		paperTexture: typeof raw.paperTexture === "boolean" ? raw.paperTexture : false,
		activeLayer,
		layers: parsed,
	};
}

function isObject(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isSide(v: unknown): v is number {
	return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_SIDE;
}
