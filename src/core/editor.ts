// お絵描き部品。vault や Bluesky のことは知らない。
// 保存・投稿は、この部品を使う側（プラグインや Web アプリ）が受け持つ。
import { dom, h, setVar, svgEl, useDom, type DomFactory } from "./dom";
import { Brush, crop, ctx2d, drawPaper, mk, type Box, type Layer, type Pt, type Stroke } from "./engine";
import { MAX_LAYERS, OekakiFormatError, FORMAT_VERSION, type OekakiDocument } from "./format";
import { t as tr } from "./i18n";
import { builtinIcon, type IconName } from "./icons";
import { PAPER_SIZES, type PaperSize } from "./paper";
import { BRUSHES, mergeSettings, SIZE_MAX, SIZE_MIN, SWATCHES, TOOL_ORDER, TOOLS, visibleTools, type ToolId, type ToolSettings } from "./tools";

const MAX_UNDO = 40;
/** 取り消し用に残す画像の、合計の画素数の上限。1500×1000 の紙で、絵全体を動かして40回取り消せる広さ */
const MAX_UNDO_PIXELS = MAX_UNDO * 2 * 1500 * 1000;
/** レイヤーの小さな絵の、長いほうの辺 */
const THUMB_MAX = 92;

export interface EditorOptions {
	/** 要素の作り方（Obsidian では createEl などを渡す） */
	dom: DomFactory;
	/** 前回の道具の設定 */
	settings?: Partial<ToolSettings>;
	/** 並べない道具 */
	hiddenTools?: ToolId[];
	/** 絵が描き変わったとき（自動保存や「未保存」の印に使う） */
	onChange?: () => void;
	/** 道具・色・太さなどが変わったとき */
	onSettingsChange?: (settings: ToolSettings) => void;
	/** アイコンの描き方を差し替える（Obsidian では setIcon を渡す） */
	setIcon?: (el: HTMLElement, name: IconName) => void;
}

type Action =
	| { t: "px"; L: Layer; box: Box; before: HTMLCanvasElement; after: HTMLCanvasElement }
	| { t: "multi"; list: Action[] }
	| { t: "add" | "del"; L: Layer; i: number };

let editorCount = 0;

export class OekakiEditor {
	/** 部品のいちばん外側 */
	readonly el: HTMLElement;
	/** 使う側が「保存」などのボタンを置く場所（上の帯の右側） */
	readonly actionsEl: HTMLElement;

	private opts: EditorOptions;
	private S: ToolSettings;
	private W = PAPER_SIZES.landscape.width;
	private H = PAPER_SIZES.landscape.height;
	private paperTexture = false;
	private uidBase = `oekaki-${++editorCount}`;

	private layers: Layer[] = [];
	private active!: Layer;
	private uid = 0;
	private undos: Action[] = [];
	private redos: Action[] = [];

	private stage: HTMLElement;
	private paper: HTMLCanvasElement;
	private preview: HTMLCanvasElement;
	private before: HTMLCanvasElement;
	private brush: Brush;
	private cur: HTMLElement;
	private selA: SVGPathElement;
	private selB: SVGPathElement;
	private selSvg: SVGSVGElement;
	private selDel: HTMLButtonElement;
	private tipEl: HTMLElement;
	private toastEl: HTMLElement;
	private toolBtns = new Map<ToolId, HTMLButtonElement>();
	/**
	 * 筆のボタン。見た目は1つで、見えないプルダウンを上に重ねてある。
	 * ほかの道具を使っているときに押すと最後に使った筆に戻り、筆のときに押すと種類を選べる
	 */
	private brushBox: HTMLElement;
	private brushBtn: HTMLButtonElement;
	private brushSel: HTMLSelectElement;
	/** 並べている道具 */
	private shown: ToolId[] = TOOL_ORDER;
	private undoBtn: HTMLButtonElement;
	private redoBtn: HTMLButtonElement;
	private colorInput: HTMLInputElement;
	private hexEl: HTMLElement;
	private swatchBtns: HTMLButtonElement[] = [];
	private toolNameEl: HTMLElement;
	private sizeIn: HTMLInputElement;
	private sizeOut: HTMLOutputElement;
	private opIn: HTMLInputElement;
	private opOut: HTMLOutputElement;
	private opLabel: HTMLElement;
	private pressIn: HTMLInputElement;
	private texIn: HTMLInputElement;
	private layerList: HTMLOListElement;
	private lopIn: HTMLInputElement;
	private lopOut: HTMLOutputElement;
	private lAdd: HTMLButtonElement;
	private lUp: HTMLButtonElement;
	private lDown: HTMLButtonElement;
	private lDel: HTMLButtonElement;

	private stroke: (Stroke & { pid: number }) | null = null;
	private lasso: { pid: number; pts: Pt[] } | null = null;
	private sel: { pts: Pt[]; b: Box } | null = null;
	/** 移動中の絵。base は動かさない部分、float は動かす部分 */
	private moving: {
		pid: number; L: Layer; start: Pt; dx: number; dy: number;
		base: HTMLCanvasElement; float: HTMLCanvasElement; origin: Box; selPts: Pt[] | null;
	} | null = null;
	private rect: DOMRect | null = null;
	private toastTimer = 0;
	private destroyed = false;

	constructor(parent: HTMLElement, opts: EditorOptions) {
		this.opts = opts;
		this.S = mergeSettings(opts.settings);
		useDom(opts.dom);

		const root = (this.el = h("div", { cls: "oekaki-editor", attr: { tabindex: "-1" } }, parent));

		/* 上の帯 */
		const bar = h("div", { cls: "oekaki-bar" }, root);
		this.undoBtn = this.textButton(bar, "undo-2", tr().undo, tr().undoTitle);
		this.redoBtn = this.textButton(bar, "redo-2", tr().redo, tr().redoTitle);
		this.undoBtn.addEventListener("click", () => this.undo());
		this.redoBtn.addEventListener("click", () => this.redo());
		this.actionsEl = h("div", { cls: "oekaki-actions" }, bar);

		const body = h("div", { cls: "oekaki-body" }, root);

		/* 道具 */
		const tools = h("nav", { cls: "oekaki-tools", attr: { "aria-label": tr().toolsLabel } }, body);
		this.brushBox = h("div", { cls: "oekaki-brush" }, tools);
		this.brushSel = h("select", { cls: "oekaki-brush-select", attr: { "aria-label": tr().brushLabel } }, this.brushBox);
		this.brushBtn = h("button", { cls: "oekaki-tool", attr: { type: "button" } }, this.brushBox);
		this.brushBtn.addEventListener("click", (e) => {
			this.setTool(this.S.brush);
			// キーで押したとき（detail が 0）は、続けて種類を選べるようにプルダウンへ移る
			if (e.detail === 0) this.brushSel.focus();
		});
		// マウスや指で選んだあとは、道具のキーがすぐ効くようにフォーカスを部品に戻す。
		// 一覧が開いている間と、キーで選んでいる間は、文字キーを筆の名前を探すのに使わせる（Ctrl+Z などは通す）。
		// 押して開いたあと何も選ばずに閉じたときは、選び直しの知らせが来ないので、道具のキーをそのまま通す
		let byPointer = false;
		this.brushSel.addEventListener("pointerdown", () => (byPointer = true));
		this.brushSel.addEventListener("keydown", (e) => {
			if (/^(Arrow|Page|Home|End)/.test(e.key)) byPointer = false;
			if (!e.ctrlKey && !e.metaKey && !e.altKey && (!byPointer || isOpen(this.brushSel))) e.stopPropagation();
		});
		this.brushSel.addEventListener("blur", () => (byPointer = false));
		this.brushSel.addEventListener("change", () => {
			this.setTool(this.brushSel.value as ToolId);
			if (byPointer) this.focus();
		});
		for (const id of TOOL_ORDER) {
			if (BRUSHES.includes(id)) continue;
			const t = TOOLS[id], name = tr().tools[id].name;
			const b = h("button", { cls: "oekaki-tool", attr: { type: "button", title: tr().toolTitle(name, t.key.toUpperCase()) } }, tools);
			this.icon(h("span", { cls: "oekaki-tool-icon" }, b), t.icon);
			h("span", { text: name }, b);
			b.addEventListener("click", () => this.setTool(id));
			this.toolBtns.set(id, b);
		}

		/* キャンバス */
		const main = h("section", { cls: "oekaki-main" }, body);
		const box = h("div", { cls: "oekaki-stage-box" }, main);
		this.stage = h("div", { cls: "oekaki-stage" }, box);
		this.paper = mk(this.W, this.H);
		this.paper.className = "oekaki-paper";
		this.preview = mk(this.W, this.H);
		this.preview.className = "oekaki-layer oekaki-preview";
		this.before = mk(this.W, this.H);
		this.brush = new Brush(this.preview);
		this.stage.append(this.paper, this.preview);
		this.selSvg = svgEl("svg", { class: "oekaki-sel", preserveAspectRatio: "none", "aria-hidden": "true" }, this.stage);
		this.selA = svgEl("path", { class: "oekaki-sel-a" }, this.selSvg);
		this.selB = svgEl("path", { class: "oekaki-sel-b" }, this.selSvg);
		this.cur = h("div", { cls: "oekaki-cursor" }, this.stage);
		this.selDel = h("button", { cls: "oekaki-seldel", text: tr().deleteSelection, attr: { type: "button" } }, this.stage);
		this.selDel.hidden = true;
		this.stage.append(this.selSvg, this.cur, this.selDel);
		const hint = h("p", { cls: "oekaki-hint" }, main);
		this.tipEl = h("span", { cls: "oekaki-tip" }, hint);
		this.toastEl = h("span", { cls: "oekaki-toast", attr: { role: "status" } }, hint);

		/* 右の設定 */
		const panel = h("aside", { cls: "oekaki-panel" }, body);

		const colorSec = h("div", {}, panel);
		h("h2", { text: tr().color }, colorSec);
		const colorRow = h("div", { cls: "oekaki-colorrow" }, colorSec);
		this.colorInput = h("input", { cls: "oekaki-color", attr: { type: "color", "aria-label": tr().pickColor } }, colorRow);
		this.hexEl = h("span", { cls: "oekaki-hex" }, colorRow);
		const sw = h("div", { cls: "oekaki-swatches" }, colorSec);
		for (const [i, color] of SWATCHES.entries()) {
			const name = tr().swatches[i] ?? color;
			const b = h("button", { cls: "oekaki-swatch", attr: { type: "button", title: name, "aria-label": name, "data-color": color } }, sw);
			setVar(b, "--oekaki-swatch", color);
			b.addEventListener("click", () => this.setColor(color));
			this.swatchBtns.push(b);
		}
		this.colorInput.addEventListener("input", () => this.setColor(this.colorInput.value));

		const toolSec = h("div", {}, panel);
		this.toolNameEl = h("h2", { text: tr().brushSettings }, toolSec);
		[this.sizeIn, this.sizeOut] = this.slider(toolSec, "size", tr().size, SIZE_MIN, SIZE_MAX);
		let opLabel: HTMLElement;
		[this.opIn, this.opOut, opLabel] = this.slider(toolSec, "opacity", tr().opacity, 5, 100);
		this.opLabel = opLabel;
		this.pressIn = this.checkbox(toolSec, tr().usePressure);
		this.texIn = this.checkbox(toolSec, tr().showPaper);
		this.sizeIn.addEventListener("input", () => { this.S.size[this.S.tool] = +this.sizeIn.value; this.sizeOut.value = this.sizeIn.value; });
		this.opIn.addEventListener("input", () => { this.S.opacity[this.S.tool] = +this.opIn.value; this.opOut.value = this.opIn.value + "%"; });
		this.sizeIn.addEventListener("change", () => this.settingsChanged());
		this.opIn.addEventListener("change", () => this.settingsChanged());
		this.pressIn.addEventListener("change", () => { this.S.pressure = this.pressIn.checked; this.settingsChanged(); });
		this.texIn.addEventListener("change", () => { this.paperTexture = this.texIn.checked; drawPaper(this.paper, this.paperTexture); this.changed(); });

		const layerSec = h("div", {}, panel);
		h("h2", { text: tr().layers }, layerSec);
		this.layerList = h("ol", { cls: "oekaki-layers" }, layerSec);
		[this.lopIn, this.lopOut] = this.slider(layerSec, "layer-opacity", tr().layerOpacity, 0, 100);
		this.lopIn.addEventListener("input", () => {
			this.active.opacity = +this.lopIn.value / 100;
			setVar(this.active.canvas, "--oekaki-layer-opacity", this.active.opacity);
			this.lopOut.value = this.lopIn.value + "%";
		});
		this.lopIn.addEventListener("change", () => this.changed());
		const lb = h("div", { cls: "oekaki-layer-buttons" }, layerSec);
		this.lAdd = this.iconButton(lb, "plus", tr().addLayer);
		this.lUp = this.iconButton(lb, "arrow-up", tr().layerUp);
		this.lDown = this.iconButton(lb, "arrow-down", tr().layerDown);
		this.lDel = this.iconButton(lb, "trash-2", tr().deleteLayer);
		this.lAdd.addEventListener("click", () => this.addLayer());
		this.lUp.addEventListener("click", () => this.shiftLayer(1));
		this.lDown.addEventListener("click", () => this.shiftLayer(-1));
		this.lDel.addEventListener("click", () => this.deleteLayer());
		const lclear = h("button", { cls: "oekaki-wide", text: tr().clearLayer, attr: { type: "button" } }, layerSec);
		const allclear = h("button", { cls: "oekaki-wide", text: tr().clearAll, attr: { type: "button" } }, layerSec);
		lclear.addEventListener("click", () => { this.clearLayers([this.active]); this.notify(tr().clearedLayer); });
		allclear.addEventListener("click", () => { this.clearLayers(this.layers); this.notify(tr().clearedAll); });

		this.bindPointer();
		this.selDel.addEventListener("click", () => this.deleteSel());
		for (const n of ["pointerdown", "pointermove"]) this.selDel.addEventListener(n, (e) => e.stopPropagation());
		this.selDel.addEventListener("pointerenter", () => this.cur.classList.remove("is-visible"));
		// キー操作は、お絵描き画面の中にいるときだけ効かせる
		root.addEventListener("keydown", (e) => this.onKey(e));

		this.setSize(this.W, this.H);
		this.pressIn.checked = this.S.pressure;
		this.setColor(this.S.color, false);
		this.showTools(opts.hiddenTools);
		this.syncTool();
		this.newDrawing();
	}

	/* ================= 使う側から呼ぶもの ================= */

	/** 白紙から描きはじめる */
	newDrawing({ width, height }: PaperSize = PAPER_SIZES.landscape): void {
		this.setSize(width, height);
		this.uid = 0;
		const L = this.newLayer();
		this.layers = [L];
		this.active = L;
		this.paperTexture = false;
		this.resetAfterLoad();
	}

	/** 編集用ファイルの中身から続きを描く。読めないときは今の絵を残したまま OekakiFormatError を投げる */
	async load(doc: OekakiDocument): Promise<void> {
		const images = await Promise.all(doc.layers.map((L, i) => loadImage(L.image, i + 1)));
		if (this.destroyed) return;
		this.setSize(doc.width, doc.height);
		this.uid = 0;
		this.layers = doc.layers.map((d, i) => {
			const L = this.newLayer(d.name);
			L.visible = d.visible;
			L.opacity = d.opacity;
			L.ctx.drawImage(images[i], 0, 0);
			return L;
		});
		this.active = this.layers[Math.min(this.layers.length - 1, Math.max(0, doc.activeLayer))];
		this.paperTexture = doc.paperTexture;
		this.resetAfterLoad();
	}

	/** 編集用ファイルにする中身（レイヤーを残す） */
	toDocument(): OekakiDocument {
		return {
			format: "oekaki",
			version: FORMAT_VERSION,
			width: this.W,
			height: this.H,
			paperTexture: this.paperTexture,
			activeLayer: this.layers.indexOf(this.active),
			layers: this.layers.map((L) => ({
				name: L.name,
				visible: L.visible,
				opacity: L.opacity,
				image: L.canvas.toDataURL("image/png"),
			})),
		};
	}

	/** 完成画像（見えているレイヤーを1枚にまとめた PNG） */
	toPNG(): Promise<Blob> {
		const c = this.composite();
		return new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(new Error(tr().pngFailed))), "image/png"));
	}

	getSettings(): ToolSettings {
		return structuredClone(this.S);
	}

	/** 並べない道具を変える。使っていた道具がかくれたら、残った先頭の道具に持ち替える */
	setHiddenTools(hidden: ToolId[]): void {
		const before = this.S.tool;
		this.showTools(hidden);
		if (this.S.tool !== before) this.setTool(this.S.tool);
	}

	/** 絵の下の帯に、短い知らせを出す */
	notify(message: string): void {
		this.toastEl.textContent = message;
		window.clearTimeout(this.toastTimer);
		this.toastTimer = window.setTimeout(() => (this.toastEl.textContent = ""), 3500);
	}

	focus(): void {
		this.el.focus({ preventScroll: true });
	}

	undo(): void {
		if (this.stroke || this.moving) return;
		const a = this.undos.pop();
		if (!a) return;
		this.apply(a, false);
		this.redos.push(a);
		this.syncUndo();
		this.changed();
	}

	redo(): void {
		if (this.stroke || this.moving) return;
		const a = this.redos.pop();
		if (!a) return;
		this.apply(a, true);
		this.undos.push(a);
		this.syncUndo();
		this.changed();
	}

	destroy(): void {
		this.destroyed = true;
		window.clearTimeout(this.toastTimer);
		this.el.remove();
		this.layers = [];
		this.undos = [];
		this.redos = [];
	}

	/* ================= 画面の部品 ================= */

	private icon(el: HTMLElement, name: IconName) {
		(this.opts.setIcon ?? builtinIcon)(el, name);
	}

	private textButton(parent: HTMLElement, icon: IconName, label: string, title: string): HTMLButtonElement {
		const b = h("button", { cls: "oekaki-textbtn", attr: { type: "button", title } }, parent);
		this.icon(h("span", { cls: "oekaki-btn-icon" }, b), icon);
		h("span", { text: label }, b);
		return b;
	}

	private iconButton(parent: HTMLElement, icon: IconName, label: string): HTMLButtonElement {
		const b = h("button", { cls: "oekaki-iconbtn", attr: { type: "button", title: label, "aria-label": label } }, parent);
		this.icon(b, icon);
		return b;
	}

	private slider(parent: HTMLElement, key: string, label: string, min: number, max: number): [HTMLInputElement, HTMLOutputElement, HTMLElement] {
		const id = `${this.uidBase}-${key}`;
		const row = h("div", { cls: "oekaki-slider" }, parent);
		const l = h("label", { text: label, attr: { for: id } }, row);
		const input = h("input", { attr: { type: "range", id, min: String(min), max: String(max) } }, row);
		const out = h("output", { attr: { for: id } }, row);
		return [input, out, l];
	}

	private checkbox(parent: HTMLElement, label: string): HTMLInputElement {
		const l = h("label", { cls: "oekaki-check" }, parent);
		const input = h("input", { attr: { type: "checkbox" } }, l);
		l.append(label);
		return input;
	}

	private setSize(w: number, h: number) {
		this.W = w;
		this.H = h;
		for (const c of [this.paper, this.preview, this.before]) { c.width = w; c.height = h; }
		this.selSvg.setAttribute("viewBox", `0 0 ${w} ${h}`);
		setVar(this.el, "--oekaki-aspect", w / h);
	}

	private resetAfterLoad() {
		this.texIn.checked = this.paperTexture;
		drawPaper(this.paper, this.paperTexture);
		this.undos = [];
		this.redos = [];
		this.stroke = null;
		this.lasso = null;
		this.clearSel();
		this.mount();
		this.syncUndo();
	}

	private changed() {
		this.opts.onChange?.();
	}

	private settingsChanged() {
		this.opts.onSettingsChange?.(this.getSettings());
	}

	/* ================= 色と道具 ================= */

	private setColor(c: string, notify = true) {
		c = c.toLowerCase();
		this.S.color = c;
		this.colorInput.value = c;
		this.hexEl.textContent = c;
		for (const b of this.swatchBtns) b.setAttribute("aria-pressed", String(b.dataset.color === c));
		if (notify) this.settingsChanged();
	}

	private showTools(hidden?: ToolId[]) {
		this.shown = visibleTools(hidden);
		for (const [id, b] of this.toolBtns) b.hidden = !this.shown.includes(id);
		if (!this.shown.includes(this.S.tool)) this.S.tool = this.shown[0];
		const brushes = this.shown.filter((id) => BRUSHES.includes(id));
		this.brushBox.hidden = !brushes.length;
		this.brushSel.replaceChildren();
		for (const id of brushes) h("option", { text: tr().tools[id].name, attr: { value: id } }, this.brushSel);
		if (brushes.length && !brushes.includes(this.S.brush)) this.S.brush = brushes[0];
		if (BRUSHES.includes(this.S.tool)) this.S.brush = this.S.tool;
		this.syncBrush();
	}

	/** 筆のボタンとプルダウンを、今の筆に合わせる */
	private syncBrush() {
		const id = this.S.brush, T = TOOLS[id], name = tr().tools[id].name, on = this.S.tool === id;
		this.brushSel.value = id;
		this.brushSel.title = this.brushBtn.title = tr().toolTitle(name, T.key.toUpperCase());
		this.brushBox.classList.toggle("is-active", on);
		this.brushSel.tabIndex = on ? 0 : -1;
		this.brushBtn.tabIndex = on ? -1 : 0;
		this.brushBtn.setAttribute("aria-pressed", String(on));
		this.brushBtn.replaceChildren();
		this.icon(h("span", { cls: "oekaki-tool-icon" }, this.brushBtn), T.icon);
		h("span", { text: name }, this.brushBtn);
	}

	private setTool(t: ToolId) {
		this.S.tool = t;
		if (BRUSHES.includes(t)) this.S.brush = t;
		this.syncTool();
		this.settingsChanged();
	}

	private syncTool() {
		const t = this.S.tool, T = tr().tools[t];
		for (const [id, b] of this.toolBtns) b.setAttribute("aria-pressed", String(id === t));
		this.syncBrush();
		this.toolNameEl.textContent = tr().toolSettings(T.name);
		this.tipEl.textContent = T.tip;
		if (t !== "lasso" && t !== "move") this.clearSel();
		this.stage.classList.toggle("is-move", t === "move");
		const off = t === "pick" || t === "lasso" || t === "move";
		this.sizeIn.disabled = this.opIn.disabled = off;
		this.sizeIn.value = String(this.S.size[t]);
		this.sizeOut.value = String(this.S.size[t]);
		this.opIn.value = String(this.S.opacity[t]);
		this.opOut.value = this.S.opacity[t] + "%";
		this.opLabel.textContent = t === "eraser" || t === "blur" ? tr().strength : tr().opacity;
	}

	/* ================= レイヤー ================= */

	private newLayer(name?: string): Layer {
		const id = ++this.uid;
		const canvas = mk(this.W, this.H);
		canvas.className = "oekaki-layer";
		return { id, name: name || tr().layerName(id), canvas, ctx: ctx2d(canvas), visible: true, opacity: 1 };
	}

	/** キャンバスとレイヤーの一覧を、今の状態に合わせて作り直す */
	private mount() {
		this.placeCanvases();
		this.renderLayers();
	}

	/** レイヤーのキャンバスを、重なり順どおりに並べ直す */
	private placeCanvases() {
		const frag = dom().fragment();
		frag.append(this.paper);
		for (const L of this.layers) {
			setVar(L.canvas, "--oekaki-layer-opacity", L.opacity);
			L.canvas.classList.toggle("is-hidden", !L.visible);
			frag.append(L.canvas);
			if (L === this.active) frag.append(this.preview);
		}
		frag.append(this.selSvg, this.cur, this.selDel);
		this.stage.replaceChildren(frag);
	}

	private renderLayers() {
		// 作り直す前に、どのボタンにフォーカスがあったかを覚えておく（キー操作が効かなくならないように）
		const focused = this.el.ownerDocument.activeElement;
		const keep = focused && this.layerList.contains(focused)
			? { id: focused.closest("li")?.getAttribute("data-layer"), cls: focused.classList.contains("oekaki-eye") ? "oekaki-eye" : "oekaki-layer-name" }
			: null;
		const items = [...this.layers].reverse().map((L) => {
			const li = h("li", { cls: "oekaki-layer-row", attr: { "data-layer": String(L.id) } }, this.layerList);
			li.classList.toggle("is-active", L === this.active);
			li.classList.toggle("is-hidden", !L.visible);
			const label = L.visible ? tr().hide : tr().show;
			const eyeLabel = L.visible ? tr().hideLayer(L.name) : tr().showLayer(L.name);
			const eye = h("button", { cls: "oekaki-eye", attr: { type: "button", title: label, "aria-label": eyeLabel } }, li);
			this.icon(eye, L.visible ? "eye" : "eye-off");
			eye.addEventListener("click", () => { L.visible = !L.visible; this.mount(); this.changed(); });
			const nm = h("button", {
				cls: "oekaki-layer-name",
				text: L.name,
				attr: { type: "button", "aria-pressed": String(L === this.active), title: tr().renameHint },
			}, li);
			nm.addEventListener("click", () => this.selectLayer(L));
			nm.addEventListener("dblclick", () => this.startRename(L, nm));
			nm.addEventListener("keydown", (e) => {
				if (e.key === "F2") { e.preventDefault(); e.stopPropagation(); this.startRename(L, nm); }
			});
			const k = THUMB_MAX / Math.max(this.W, this.H);
			const th = mk(Math.max(1, Math.round(this.W * k)), Math.max(1, Math.round(this.H * k)));
			th.className = "oekaki-thumb";
			li.append(th);
			L.thumb = th;
			this.thumb(L);
			return li;
		});
		this.layerList.replaceChildren(...items);
		if (keep) {
			const again = this.layerList.querySelector<HTMLElement>(`li[data-layer="${keep.id}"] .${keep.cls}`);
			(again ?? this.el).focus({ preventScroll: true });
		}
		this.syncLayerUI();
	}

	/** 選ぶレイヤーを変える。一覧は作り直さない（ダブルクリックを受け取れるように） */
	private selectLayer(L: Layer) {
		if (this.active === L) return;
		this.active = L;
		this.placeCanvases();
		for (const li of Array.from(this.layerList.children) as HTMLElement[]) {
			const on = li.dataset.layer === String(L.id);
			li.classList.toggle("is-active", on);
			li.querySelector(".oekaki-layer-name")?.setAttribute("aria-pressed", String(on));
		}
		this.syncLayerUI();
	}

	/** 名前のボタンを入力欄に変えて、その場で名前を変える */
	private startRename(L: Layer, nm: HTMLButtonElement) {
		const input = h("input", { cls: "oekaki-layer-input", attr: { type: "text", maxlength: "40", "aria-label": tr().layerNameLabel } }, nm.parentElement ?? this.layerList);
		input.value = L.name;
		let done = false;
		const finish = (commit: boolean) => {
			if (done) return;
			done = true;
			const v = input.value.trim();
			if (commit && v && v !== L.name) {
				L.name = v;
				this.changed();
			}
			this.renderLayers();
			this.layerList.querySelector<HTMLElement>(`li[data-layer="${L.id}"] .oekaki-layer-name`)?.focus({ preventScroll: true });
		};
		input.addEventListener("keydown", (e) => {
			e.stopPropagation();
			if (e.key === "Enter") { e.preventDefault(); finish(true); }
			else if (e.key === "Escape") { e.preventDefault(); finish(false); }
		});
		input.addEventListener("blur", () => finish(true));
		nm.replaceWith(input);
		input.focus();
		input.select();
	}

	private thumb(L: Layer) {
		if (!L.thumb) return;
		const x = ctx2d(L.thumb);
		x.clearRect(0, 0, L.thumb.width, L.thumb.height);
		x.drawImage(L.canvas, 0, 0, L.thumb.width, L.thumb.height);
	}

	private syncLayerUI() {
		const v = Math.round(this.active.opacity * 100);
		this.lopIn.value = String(v);
		this.lopOut.value = v + "%";
		const i = this.layers.indexOf(this.active);
		this.lUp.disabled = i === this.layers.length - 1;
		this.lDown.disabled = i === 0;
		this.lDel.disabled = this.layers.length < 2;
		this.lAdd.disabled = this.layers.length >= MAX_LAYERS;
		// 押したボタンが使えなくなったら、フォーカスを部品に戻す
		const f = this.el.ownerDocument.activeElement;
		if (f && this.el.contains(f) && f.matches("button:disabled")) this.focus();
	}

	private addLayer() {
		if (this.layers.length >= MAX_LAYERS) return;
		const L = this.newLayer(), i = this.layers.indexOf(this.active) + 1;
		this.layers.splice(i, 0, L);
		this.active = L;
		this.push({ t: "add", L, i });
		this.mount();
		this.changed();
	}

	private deleteLayer() {
		if (this.layers.length < 2) return;
		const L = this.active, i = this.layers.indexOf(L);
		this.layers.splice(i, 1);
		this.active = this.layers[Math.max(0, i - 1)];
		this.push({ t: "del", L, i });
		this.mount();
		this.changed();
		this.notify(tr().layerDeleted(L.name));
	}

	private shiftLayer(d: number) {
		const i = this.layers.indexOf(this.active), j = i + d;
		if (j < 0 || j >= this.layers.length) return;
		[this.layers[i], this.layers[j]] = [this.layers[j], this.layers[i]];
		this.mount();
		this.changed();
	}

	private clearLayers(list: Layer[]) {
		const full: Box = { x: 0, y: 0, w: this.W, h: this.H };
		const items: Action[] = list.map((L) => ({ t: "px", L, box: full, before: crop(L.canvas, full), after: mk(this.W, this.H) }));
		for (const L of list) { L.ctx.clearRect(0, 0, this.W, this.H); this.thumb(L); }
		this.push({ t: "multi", list: items });
		this.changed();
	}

	private composite(): HTMLCanvasElement {
		const c = mk(this.W, this.H), x = ctx2d(c);
		x.drawImage(this.paper, 0, 0);
		for (const L of this.layers) if (L.visible) { x.globalAlpha = L.opacity; x.drawImage(L.canvas, 0, 0); }
		x.globalAlpha = 1;
		return c;
	}

	/* ================= 取り消し ================= */

	private push(a: Action) {
		this.undos.push(a);
		// 大きな紙でメモリを使い切らないよう、画素数でも古いものから捨てる。直前の1回は必ず残す
		let pixels = this.undos.reduce((sum, u) => sum + undoPixels(u), 0);
		while (this.undos.length > 1 && (this.undos.length > MAX_UNDO || pixels > MAX_UNDO_PIXELS)) {
			pixels -= undoPixels(this.undos.shift()!);
		}
		this.redos = [];
		this.syncUndo();
	}

	private apply(a: Action, forward: boolean) {
		if (a.t === "px") {
			const b = a.box;
			a.L.ctx.clearRect(b.x, b.y, b.w, b.h);
			a.L.ctx.drawImage(forward ? a.after : a.before, b.x, b.y);
			this.thumb(a.L);
		} else if (a.t === "multi") {
			for (const e of a.list) this.apply(e, forward);
		} else {
			const add = (a.t === "add") === forward;
			if (add) {
				this.layers.splice(a.i, 0, a.L);
				this.active = a.L;
			} else {
				this.layers.splice(this.layers.indexOf(a.L), 1);
				if (this.active === a.L) this.active = this.layers[Math.max(0, a.i - 1)];
			}
			this.mount();
		}
	}

	private syncUndo() {
		this.undoBtn.disabled = !this.undos.length;
		this.redoBtn.disabled = !this.redos.length;
	}

	/* ================= ペン・マウスの操作 ================= */

	private pt(e: PointerEvent): Pt {
		const r = (this.rect ??= this.stage.getBoundingClientRect());
		const pen = e.pointerType === "pen";
		return {
			x: ((e.clientX - r.left) * this.W) / r.width,
			y: ((e.clientY - r.top) * this.H) / r.height,
			p: pen ? (e.pressure > 0 ? e.pressure : 0.5) : 1,
			t: e.timeStamp,
		};
	}

	private bindPointer() {
		const stage = this.stage;
		stage.addEventListener("pointerdown", (e) => {
			if (this.stroke || this.lasso || this.moving || (e.pointerType === "mouse" && e.button !== 0) || !e.isPrimary) return;
			e.preventDefault();
			this.focus();
			this.rect = stage.getBoundingClientRect();
			const p = this.pt(e);
			if (this.S.tool === "pick" || e.altKey) { this.pick(p); return; }
			if (this.S.tool === "lasso") {
				stage.setPointerCapture(e.pointerId);
				this.clearSel();
				this.lasso = { pid: e.pointerId, pts: [p] };
				return;
			}
			if (this.S.tool === "move") {
				if (!this.active.visible) { this.notify(tr().cannotMoveHidden); return; }
				stage.setPointerCapture(e.pointerId);
				this.beginMove(e.pointerId, p);
				return;
			}
			if (!this.active.visible) { this.notify(tr().cannotDrawHidden); return; }
			stage.setPointerCapture(e.pointerId);
			const bx = ctx2d(this.before);
			bx.clearRect(0, 0, this.W, this.H);
			bx.drawImage(this.active.canvas, 0, 0);
			const t = this.S.tool;
			const s = this.brush.begin(this.active, t, { color: this.S.color, size: this.S.size[t], op: this.S.opacity[t] / 100, scale: this.W / this.rect.width }, p, e.pointerType === "pen" && this.S.pressure);
			setVar(this.preview, "--oekaki-layer-opacity", s.previewOpacity);
			this.stroke = { ...s, pid: e.pointerId };
		});
		stage.addEventListener("pointermove", (e) => {
			this.showCur(e);
			const evs = (e.getCoalescedEvents?.() ?? []).length ? e.getCoalescedEvents() : [e];
			if (this.lasso && e.pointerId === this.lasso.pid) {
				for (const x of evs) this.lasso.pts.push(this.pt(x));
				this.drawSel(this.lasso.pts, false);
				return;
			}
			if (this.moving && e.pointerId === this.moving.pid) { this.dragMove(this.pt(e)); return; }
			if (!this.stroke || e.pointerId !== this.stroke.pid) return;
			for (const x of evs) this.brush.move(this.stroke, this.pt(x));
		});
		const end = (e: PointerEvent) => {
			if (this.lasso && e.pointerId === this.lasso.pid) {
				const pts = this.lasso.pts;
				this.lasso = null;
				if (e.type === "pointercancel") this.clearSel(); else this.setSel(pts);
				return;
			}
			if (this.moving && e.pointerId === this.moving.pid) { this.endMove(e.type === "pointercancel"); return; }
			if (!this.stroke || e.pointerId !== this.stroke.pid) return;
			const s = this.stroke;
			this.stroke = null;
			const b = this.brush.finish(s, e.type === "pointercancel" ? null : e.timeStamp);
			setVar(this.preview, "--oekaki-layer-opacity", 1);
			this.thumb(s.L);
			this.push({ t: "px", L: s.L, box: b, before: crop(this.before, b), after: crop(s.L.canvas, b) });
			this.changed();
		};
		stage.addEventListener("pointerup", end);
		stage.addEventListener("pointercancel", end);
		stage.addEventListener("pointerleave", () => this.cur.classList.remove("is-visible"));
		stage.addEventListener("contextmenu", (e) => e.preventDefault());
		// スマホで指を動かしたとき、画面のスクロールや、まわりの画面の操作（Obsidian の横のメニューを
		// 開くスワイプなど）にならないよう、キャンバスの上の指の動きは外に伝えない
		const keepTouch = (e: TouchEvent) => {
			e.stopPropagation();
			if (e.cancelable && e.type === "touchmove") e.preventDefault();
		};
		for (const n of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
			stage.addEventListener(n, keepTouch, { passive: false });
		}
	}

	private showCur(e: PointerEvent) {
		if (e.pointerType === "touch" || this.S.tool === "move") { this.cur.classList.remove("is-visible"); return; }
		const r = this.stage.getBoundingClientRect();
		if (!this.stroke) this.rect = r;
		const dot = this.S.tool === "pick" || this.S.tool === "lasso";
		const d = dot ? 6 : Math.max(4, (this.S.size[this.S.tool] * r.width) / this.W);
		this.cur.classList.add("is-visible");
		this.cur.classList.toggle("is-dot", dot);
		setVar(this.cur, "--oekaki-cur-size", d + "px");
		setVar(this.cur, "--oekaki-cur-x", e.clientX - r.left + "px");
		setVar(this.cur, "--oekaki-cur-y", e.clientY - r.top + "px");
	}

	private pick(p: Pt) {
		const x = Math.max(0, Math.min(this.W - 1, p.x | 0)), y = Math.max(0, Math.min(this.H - 1, p.y | 0));
		const c = mk(1, 1), t = ctx2d(c);
		t.drawImage(this.paper, x, y, 1, 1, 0, 0, 1, 1);
		for (const L of this.layers) if (L.visible) { t.globalAlpha = L.opacity; t.drawImage(L.canvas, x, y, 1, 1, 0, 0, 1, 1); }
		const d = t.getImageData(0, 0, 1, 1).data;
		this.setColor("#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""));
	}

	/* ================= 投げ縄（囲んで消す） ================= */

	private drawSel(pts: Pt[], close: boolean) {
		const d = pts.length > 1 ? "M" + pts.map((q) => q.x.toFixed(1) + " " + q.y.toFixed(1)).join("L") + (close ? "Z" : "") : "";
		this.selA.setAttribute("d", d);
		this.selB.setAttribute("d", d);
	}

	private clearSel() {
		this.sel = null;
		this.drawSel([], false);
		this.selDel.hidden = true;
	}

	private setSel(pts: Pt[]) {
		const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
		const x = Math.max(0, Math.floor(Math.min(...xs))), y = Math.max(0, Math.floor(Math.min(...ys)));
		const x2 = Math.min(this.W, Math.ceil(Math.max(...xs))), y2 = Math.min(this.H, Math.ceil(Math.max(...ys)));
		if (pts.length < 3 || x2 - x < 4 || y2 - y < 4) { this.clearSel(); return; }
		this.sel = { pts, b: { x, y, w: x2 - x, h: y2 - y } };
		this.drawSel(pts, true);
		this.selDel.hidden = false;
	}

	private deleteSel() {
		if (!this.sel || this.lasso) return;
		const L = this.active, b = this.sel.b;
		if (!L.visible) { this.notify(tr().cannotEraseHidden); return; }
		const path = selPath(this.sel.pts);
		const old = crop(L.canvas, b), m = crop(L.canvas, b), mx = ctx2d(m);
		mx.globalCompositeOperation = "destination-in";
		mx.translate(-b.x, -b.y);
		mx.fill(path);
		const d = mx.getImageData(0, 0, b.w, b.h).data;
		let any = false;
		for (let i = 3; i < d.length; i += 4) if (d[i]) { any = true; break; }
		if (!any) { this.notify(tr().nothingHere(L.name)); return; }
		L.ctx.save();
		L.ctx.globalAlpha = 1;
		L.ctx.fillStyle = "#000";
		L.ctx.globalCompositeOperation = "destination-out";
		L.ctx.fill(path);
		L.ctx.restore();
		this.push({ t: "px", L, box: b, before: old, after: crop(L.canvas, b) });
		this.thumb(L);
		this.clearSel();
		this.changed();
		this.notify(tr().selectionErased(L.name));
	}

	/* ================= 移動 ================= */

	private beginMove(pid: number, p: Pt) {
		const L = this.active, W = this.W, H = this.H, full: Box = { x: 0, y: 0, w: W, h: H };
		const bx = ctx2d(this.before);
		bx.clearRect(0, 0, W, H);
		bx.drawImage(L.canvas, 0, 0);
		const base = crop(L.canvas, full), b = ctx2d(base);
		let float: HTMLCanvasElement, origin: Box;
		if (this.sel) {
			// 囲んだ所だけを切り抜いて動かす
			const path = selPath(this.sel.pts);
			origin = this.sel.b;
			float = crop(L.canvas, origin);
			const f = ctx2d(float);
			f.globalCompositeOperation = "destination-in";
			f.translate(-origin.x, -origin.y);
			f.fill(path);
			b.globalCompositeOperation = "destination-out";
			b.fill(path);
		} else {
			// レイヤー全体を動かす
			origin = full;
			float = crop(L.canvas, full);
			b.clearRect(0, 0, W, H);
		}
		this.moving = { pid, L, start: p, dx: 0, dy: 0, base, float, origin, selPts: this.sel?.pts ?? null };
		this.selDel.hidden = true;
	}

	private dragMove(p: Pt) {
		const m = this.moving!;
		m.dx = Math.round(p.x - m.start.x);
		m.dy = Math.round(p.y - m.start.y);
		const c = m.L.ctx;
		c.clearRect(0, 0, this.W, this.H);
		c.drawImage(m.base, 0, 0);
		c.drawImage(m.float, m.origin.x + m.dx, m.origin.y + m.dy);
		if (m.selPts) this.drawSel(m.selPts.map((q) => ({ ...q, x: q.x + m.dx, y: q.y + m.dy })), true);
	}

	private endMove(cancel: boolean) {
		const m = this.moving!;
		this.moving = null;
		const L = m.L;
		if (cancel || (m.dx === 0 && m.dy === 0)) {
			// 動かさなかったときは、元の絵にそのまま戻す
			L.ctx.clearRect(0, 0, this.W, this.H);
			L.ctx.drawImage(this.before, 0, 0);
			if (m.selPts) this.setSel(m.selPts);
			return;
		}
		// 元の場所と動かした先を合わせた範囲を、取り消し用に残す
		const o = m.origin;
		const x = Math.max(0, Math.min(o.x, o.x + m.dx)), y = Math.max(0, Math.min(o.y, o.y + m.dy));
		const x2 = Math.min(this.W, Math.max(o.x + o.w, o.x + o.w + m.dx)), y2 = Math.min(this.H, Math.max(o.y + o.h, o.y + o.h + m.dy));
		const box: Box = { x, y, w: Math.max(1, x2 - x), h: Math.max(1, y2 - y) };
		this.push({ t: "px", L, box, before: crop(this.before, box), after: crop(L.canvas, box) });
		this.thumb(L);
		if (m.selPts) this.setSel(m.selPts.map((q) => ({ ...q, x: q.x + m.dx, y: q.y + m.dy })));
		this.changed();
	}

	/* ================= キー操作 ================= */

	private onKey(e: KeyboardEvent) {
		const target = e.target as HTMLElement;
		if (target.matches("input[type=color],input[type=text],textarea")) return;
		const k = e.key.toLowerCase();
		const handled = () => { e.preventDefault(); e.stopPropagation(); };
		if ((e.ctrlKey || e.metaKey) && k === "z") { handled(); if (e.shiftKey) this.redo(); else this.undo(); return; }
		if ((e.ctrlKey || e.metaKey) && k === "y") { handled(); this.redo(); return; }
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (k === "delete" || k === "backspace") { if (this.sel) { handled(); this.deleteSel(); } return; }
		if (k === "escape") { if (this.sel && !this.lasso) { handled(); this.clearSel(); } return; }
		const t = this.shown.find((n) => TOOLS[n].key === k);
		if (t) { handled(); this.setTool(t); return; }
		if (k === "[" || k === "]") {
			handled();
			const up = k === "]", cur = this.S.size[this.S.tool];
			this.S.size[this.S.tool] = Math.max(SIZE_MIN, Math.min(SIZE_MAX, Math.round(cur * (up ? 1.2 : 1 / 1.2)) + (up ? 1 : 0)));
			this.syncTool();
			this.settingsChanged();
		}
	}
}

/** プルダウンの一覧が開いているか。分からない古いブラウザでは、閉じているとみなす */
function isOpen(sel: HTMLSelectElement): boolean {
	try {
		return sel.matches(":open");
	} catch {
		return false;
	}
}

/** 取り消し用に残している画像の画素数（描く前と描いた後の2枚分） */
function undoPixels(a: Action): number {
	if (a.t === "px") return a.box.w * a.box.h * 2;
	if (a.t === "multi") return a.list.reduce((sum, e) => sum + undoPixels(e), 0);
	return 0;
}

function selPath(pts: Pt[]): Path2D {
	const path = new Path2D();
	pts.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y)));
	path.closePath();
	return path;
}

function loadImage(src: string, n: number): Promise<HTMLImageElement> {
	return new Promise((ok, ng) => {
		const im = new Image();
		im.onload = () => ok(im);
		im.onerror = () => ng(new OekakiFormatError(tr().layerImageFailed(n)));
		im.src = src;
	});
}
