import { describe, expect, it } from "vitest";
import { MAX_LAYERS, OekakiFormatError, parseDocument, serializeDocument, type OekakiDocument } from "../src/core/format";
import { setLocale } from "../src/core/i18n";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

const doc = (over: Partial<OekakiDocument> = {}): OekakiDocument => ({
	format: "oekaki",
	version: 1,
	width: 1500,
	height: 1000,
	paperTexture: true,
	activeLayer: 0,
	layers: [{ name: "空", visible: true, opacity: 0.8, image: PNG }],
	...over,
});

describe("編集用ファイル", () => {
	it("保存したものを、そのまま読み戻せる", () => {
		const d = doc({ activeLayer: 1, layers: [doc().layers[0], { name: "線", visible: false, opacity: 1, image: PNG }] });
		expect(parseDocument(serializeDocument(d))).toEqual(d);
	});

	it("壊れたファイルは、分かる言葉で断る", () => {
		expect(() => parseDocument("{not json")).toThrow(OekakiFormatError);
		expect(() => parseDocument('{"format":"other"}')).toThrow("Oekaki の編集用ファイルではありません");
	});

	it("新しい版で作られたファイルは、更新を案内する", () => {
		expect(() => parseDocument(serializeDocument(doc({ version: 99 })))).toThrow("Oekaki を更新");
	});

	it("レイヤーが0枚や多すぎるファイルは読まない", () => {
		expect(() => parseDocument(serializeDocument(doc({ layers: [] })))).toThrow(OekakiFormatError);
		const many = Array.from({ length: MAX_LAYERS + 1 }, () => doc().layers[0]);
		expect(() => parseDocument(serializeDocument(doc({ layers: many })))).toThrow(OekakiFormatError);
	});

	it("PNG でない画像は読まない", () => {
		const bad = doc({ layers: [{ name: "x", visible: true, opacity: 1, image: "javascript:alert(1)" }] });
		expect(() => parseDocument(serializeDocument(bad))).toThrow("画像が読み取れません");
	});

	it("足りない値や範囲外の値は、安全な値にそろえる", () => {
		const raw = { ...doc(), activeLayer: 9, paperTexture: "yes", layers: [{ image: PNG, opacity: 3 }] };
		const d = parseDocument(JSON.stringify(raw));
		expect(d.activeLayer).toBe(0);
		expect(d.paperTexture).toBe(false);
		expect(d.layers[0]).toEqual({ name: "レイヤー1", visible: true, opacity: 1, image: PNG });
	});
});

describe("言葉", () => {
	it("日本語以外の Obsidian では、英語で断る", () => {
		setLocale("en");
		try {
			expect(() => parseDocument('{"format":"other"}')).toThrow("This is not an Oekaki drawing file");
		} finally {
			setLocale("ja");
		}
	});

	it("日本語の Obsidian では、日本語で断る", () => {
		setLocale("ja");
		expect(() => parseDocument('{"format":"other"}')).toThrow("Oekaki の編集用ファイルではありません");
	});
});
