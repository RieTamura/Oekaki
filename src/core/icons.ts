import { svgEl } from "./dom";

// アイコンの名前は Obsidian（Lucide）の名前にそろえる。
// プラグインでは setIcon に置き換え、Web アプリではこの中の形を使う。
export type IconName =
	| "pen"
	| "pencil"
	| "droplet"
	| "spray-can"
	| "highlighter"
	| "pencil-line"
	| "paintbrush"
	| "circle-dashed"
	| "eraser"
	| "lasso"
	| "move"
	| "pipette"
	| "undo-2"
	| "redo-2"
	| "eye"
	| "eye-off"
	| "plus"
	| "arrow-up"
	| "arrow-down"
	| "trash-2";

type Shape = [tag: "path" | "circle", attr: Record<string, string>];

const p = (d: string): Shape => ["path", { d }];
const c = (cx: number, cy: number, r: number, extra: Record<string, string> = {}): Shape =>
	["circle", { cx: String(cx), cy: String(cy), r: String(r), ...extra }];

const SHAPES: Record<IconName, Shape[]> = {
	pen: [p("M4 20l4-1L19 8l-3-3L5 16z"), p("M14 7l3 3")],
	pencil: [p("M5 19l1.5-5L16 4.5l3.5 3.5L10 17.5z"), p("M6.5 14l3.5 3.5"), p("M14 6.5l3.5 3.5")],
	droplet: [p("M12 3c3.2 4.2 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 2.8-6.8 6-11z"), p("M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5")],
	"spray-can": [
		c(12, 12, 2.2), c(6, 8, 0.6), c(17, 6.5, 0.6), c(18.5, 14, 0.6),
		c(7, 17, 0.6), c(12, 5, 0.6), c(12.5, 19, 0.6), c(4.5, 12.5, 0.6),
	],
	highlighter: [p("M9 11l-5 5v3h7l2-2"), p("M9 11l7-7 5 5-7 7z")],
	"pencil-line": [p("M5 17l1.5-5L15 3.5l3.5 3.5L10 15.5z"), p("M4 21h16")],
	paintbrush: [p("M10 12l8-8.5a1.8 1.8 0 0 1 2.5 2.5L12 14z"), p("M10 12c-3 0-4 2-4 4s-1 3-3 3.5c4 2 9 .5 9-5.5z")],
	"circle-dashed": [c(12, 12, 8, { "stroke-dasharray": "2 2.6" }), c(12, 12, 4)],
	eraser: [p("M8 20h12"), p("M4.5 14.5l8-8 6 6-6 6H8.5z"), p("M9 10l6 6")],
	lasso: [
		["path", { d: "M12 4c5 0 8.5 2.2 8.5 5.5S17 15 12 15s-8.5-2.2-8.5-5.5S7 4 12 4z", "stroke-dasharray": "3 2.6" }],
		p("M7.5 14.5c-1.5 1.5-1 3.5.5 3.5s2 2-.5 3"),
	],
	move: [p("M12 2v20M2 12h20"), p("M9 5l3-3 3 3"), p("M15 19l-3 3-3-3"), p("M5 9l-3 3 3 3"), p("M19 9l3 3-3 3")],
	pipette: [p("M14.5 4.5l5 5-2 2-5-5z"), p("M12.5 8.5L5 16v3h3l7.5-7.5")],
	"undo-2": [p("M9 14L4 9l5-5"), p("M4 9h10a6 6 0 0 1 0 12h-3")],
	"redo-2": [p("M15 14l5-5-5-5"), p("M20 9H10a6 6 0 0 0 0 12h3")],
	eye: [p("M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"), c(12, 12, 2.6)],
	"eye-off": [p("M3 12s3.5 4 9 4 9-4 9-4"), p("M6 15l-2 2M18 15l2 2M12 16v3")],
	plus: [p("M12 5v14M5 12h14")],
	"arrow-up": [p("M12 19V5M5 12l7-7 7 7")],
	"arrow-down": [p("M12 5v14M19 12l-7 7-7-7")],
	"trash-2": [p("M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6")],
};

/** 部品に入っているアイコンを el の中に描く（中身は入れ替える） */
export function builtinIcon(el: HTMLElement, name: IconName): void {
	const svg = svgEl("svg", { viewBox: "0 0 24 24", class: "oekaki-icon", "aria-hidden": "true" }, el);
	for (const [tag, attr] of SHAPES[name]) svgEl(tag, attr, svg);
	el.replaceChildren(svg);
}
