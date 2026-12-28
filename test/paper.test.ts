import { describe, expect, it } from "vitest";
import { isPaperSide, PAPER_MAX, PAPER_MIN, paperSize, type PaperId } from "../src/core/paper";

const choice = (paper: string, customWidth = 800, customHeight = 600) => ({ paper: paper as PaperId, customWidth, customHeight });

describe("紙の大きさ", () => {
	it("横長・縦長・正方形から選べる", () => {
		expect(paperSize(choice("landscape"))).toEqual({ width: 1500, height: 1000 });
		expect(paperSize(choice("portrait"))).toEqual({ width: 1000, height: 1500 });
		expect(paperSize(choice("square"))).toEqual({ width: 1200, height: 1200 });
	});

	it("数字で決めた大きさを使える", () => {
		expect(paperSize(choice("custom"))).toEqual({ width: 800, height: 600 });
	});

	it("おかしな設定のときは、横長にする", () => {
		const landscape = { width: 1500, height: 1000 };
		expect(paperSize(choice("custom", 0, 600))).toEqual(landscape);
		expect(paperSize(choice("custom", 800, NaN))).toEqual(landscape);
		expect(paperSize(choice("unknown"))).toEqual(landscape);
		expect(paperSize(choice("toString"))).toEqual(landscape);
	});

	it("1辺は、範囲の中の整数だけ", () => {
		expect(isPaperSide(PAPER_MIN)).toBe(true);
		expect(isPaperSide(PAPER_MAX)).toBe(true);
		for (const v of [PAPER_MIN - 1, PAPER_MAX + 1, 500.5, NaN, "500", undefined]) expect(isPaperSide(v)).toBe(false);
	});
});
