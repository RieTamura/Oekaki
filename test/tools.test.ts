import { describe, expect, it } from "vitest";
import { TOOL_ORDER, visibleTools } from "../src/core/tools";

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
