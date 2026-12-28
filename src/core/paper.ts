// 新しい絵の紙の大きさ。画面には触らないので、テストからもそのまま使える。

export interface PaperSize {
	width: number;
	height: number;
}

export type PaperPreset = "landscape" | "portrait" | "square";
/** "custom" は、数字で決めた大きさ */
export type PaperId = PaperPreset | "custom";

export const PAPER_SIZES: Record<PaperPreset, PaperSize> = {
	landscape: { width: 1500, height: 1000 },
	portrait: { width: 1000, height: 1500 },
	square: { width: 1200, height: 1200 },
};

export const PAPER_ORDER: PaperId[] = ["landscape", "portrait", "square", "custom"];

/** 数字で決めるときの、1辺の大きさの範囲。iPhone のキャンバスは約1677万画素までなので、4000×4000 を上限にする */
export const PAPER_MIN = 100;
export const PAPER_MAX = 4000;

/** 新しい絵の大きさの好み */
export interface PaperChoice {
	paper: PaperId;
	/** paper が "custom" のときの大きさ */
	customWidth: number;
	customHeight: number;
}

export function isPaperSide(v: unknown): v is number {
	return typeof v === "number" && Number.isInteger(v) && v >= PAPER_MIN && v <= PAPER_MAX;
}

/** 選んだ紙の大きさ。設定ファイルの値がおかしいときは、横長にする */
export function paperSize(c: PaperChoice): PaperSize {
	if (c.paper === "custom") {
		if (isPaperSide(c.customWidth) && isPaperSide(c.customHeight)) return { width: c.customWidth, height: c.customHeight };
	} else if (Object.hasOwn(PAPER_SIZES, c.paper)) {
		return { ...PAPER_SIZES[c.paper] };
	}
	return { ...PAPER_SIZES.landscape };
}
