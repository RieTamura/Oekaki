import { describe, expect, it } from "vitest";
import { fudeWidth } from "../src/core/engine";
import { mergeSettings, TOOL_ORDER, TOOLS, visibleTools } from "../src/core/tools";

describe("並べる道具", () => {
	it("何もかくしていなければ、全部並べる", () => {
		expect(visibleTools([])).toEqual(TOOL_ORDER);
		expect(visibleTools(undefined)).toEqual(TOOL_ORDER);
	});

	it("かくした道具だけを、並びを変えずに外す", () => {
		expect(visibleTools(["water", "pen"])).toEqual(TOOL_ORDER.filter((id) => id !== "water" && id !== "pen"));
	});

	it("知らない名前は無視し、全部かくれるときは全部見せる", () => {
		expect(visibleTools(["unknown"])).toEqual(TOOL_ORDER);
		expect(visibleTools([...TOOL_ORDER])).toEqual(TOOL_ORDER);
	});
});

describe("筆", () => {
	it("キーが重ならない", () => {
		const keys = TOOL_ORDER.map((id) => TOOLS[id].key);
		expect(new Set(keys).size).toBe(keys.length);
	});

	it("前の版の設定には「最後に使った筆」がないので、使っていた道具か初期値から決める", () => {
		expect(mergeSettings({ tool: "pencil" }).brush).toBe("pencil");
		expect(mergeSettings({ tool: "eraser" }).brush).toBe("water");
		expect(mergeSettings({ tool: "eraser", brush: "fude" }).brush).toBe("fude");
		expect(mergeSettings({ tool: "eraser", brush: "blur" }).brush).toBe("water");
	});

	it("毛筆は、速いほど細い", () => {
		const w = [0, 0.3, 1, 3, 10].map(fudeWidth);
		expect(w[0]).toBe(1);
		for (let i = 1; i < w.length; i++) expect(w[i]).toBeLessThan(w[i - 1]);
		expect(w[4]).toBeGreaterThan(0.2);
	});
});
