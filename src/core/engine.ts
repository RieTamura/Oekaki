// 筆の動きと紙。試作ページの描き心地をそのまま移したもの。画面の部品には触らない。
import { dom } from "./dom";
import { t } from "./i18n";
import { TOOLS, type ToolId } from "./tools";

export interface Layer {
	id: number;
	name: string;
	canvas: HTMLCanvasElement;
	ctx: CanvasRenderingContext2D;
	visible: boolean;
	/** 0〜1 */
	opacity: number;
	thumb?: HTMLCanvasElement;
}

export interface Pt { x: number; y: number; /** 筆圧 0〜1 */ p: number; /** 時刻（ミリ秒）。毛筆の速さに使う */ t?: number }
export interface Box { x: number; y: number; w: number; h: number }

export function mk(w: number, h: number): HTMLCanvasElement {
	const c = dom().canvas();
	c.width = w;
	c.height = h;
	return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
	const x = c.getContext("2d");
	if (!x) throw new Error(t().noCanvas);
	return x;
}

export function crop(src: HTMLCanvasElement, b: Box): HTMLCanvasElement {
	const c = mk(b.w, b.h);
	ctx2d(c).drawImage(src, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
	return c;
}

const rgba = (hex: string, a: number) => {
	const n = parseInt(hex.slice(1), 16);
	return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/* ---------- ぼかし（ctx.filter が使えないブラウザでは縮小して代わりにする） ---------- */
let filterOk: boolean | null = null;
function canFilter(): boolean {
	if (filterOk === null) {
		filterOk = false;
		try {
			const x = ctx2d(mk(9, 9));
			if ("filter" in CanvasRenderingContext2D.prototype) {
				x.filter = "blur(2px)";
				x.fillRect(4, 4, 1, 1);
				filterOk = x.getImageData(1, 4, 1, 1).data[3] > 0;
			}
		} catch {
			filterOk = false;
		}
	}
	return filterOk;
}

export function blurred(src: HTMLCanvasElement, r: number): HTMLCanvasElement {
	const out = mk(src.width, src.height), o = ctx2d(out);
	if (r < 0.5) { o.drawImage(src, 0, 0); return out; }
	if (canFilter()) { o.filter = `blur(${r}px)`; o.drawImage(src, 0, 0); o.filter = "none"; return out; }
	let c = src, s = 1;
	while (s * 2 <= r * 1.5 && c.width > 2 && c.height > 2) {
		const n = mk(Math.ceil(c.width / 2), Math.ceil(c.height / 2)), x = ctx2d(n);
		x.imageSmoothingQuality = "high";
		x.drawImage(c, 0, 0, n.width, n.height);
		c = n;
		s *= 2;
	}
	o.imageSmoothingQuality = "high";
	o.drawImage(c, 0, 0, out.width, out.height);
	return out;
}

/* ---------- 紙の目 ---------- */
const NS = 512;
let noiseCache: Float32Array | null = null;
function noise(): Float32Array {
	if (noiseCache) return noiseCache;
	const sm = mk(128, 128), sx = ctx2d(sm), id = sx.createImageData(128, 128);
	for (let i = 0; i < 128 * 128; i++) id.data[i * 4 + 3] = Math.random() * 255;
	sx.putImageData(id, 0, 0);
	const t3 = mk(384, 384), tx = ctx2d(t3);
	for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) tx.drawImage(sm, a * 128, b * 128);
	const big = mk(NS, NS), bx = ctx2d(big);
	bx.imageSmoothingQuality = "high";
	bx.drawImage(t3, 128, 128, 128, 128, 0, 0, NS, NS);
	const v = bx.getImageData(0, 0, NS, NS).data, n = new Float32Array(NS * NS);
	for (let i = 0; i < NS * NS; i++) n[i] = (v[i * 4 + 3] / 255) * 0.6 + Math.random() * 0.4;
	return (noiseCache = n);
}
function grain(f: (n: number) => number): HTMLCanvasElement {
	const n = noise(), c = mk(NS, NS), x = ctx2d(c), id = x.createImageData(NS, NS);
	for (let i = 0; i < NS * NS; i++) id.data[i * 4 + 3] = Math.max(0, Math.min(255, f(n[i]) * 255));
	x.putImageData(id, 0, 0);
	return c;
}
let grains: { pencil: HTMLCanvasElement; crayon: HTMLCanvasElement; water: HTMLCanvasElement; paper: HTMLCanvasElement } | null = null;
function getGrains() {
	return (grains ??= {
		pencil: grain((n) => (n - 0.28) * 1.9),
		crayon: grain((n) => (n - 0.36) * 3),
		water: grain((n) => 0.7 + 0.3 * n),
		paper: grain((n) => Math.max(0, n - 0.55) * 2),
	});
}
const tints = new Map<string, CanvasPattern>();
/** 色をつけた、紙の目の模様 */
function grainPat(ctx: CanvasRenderingContext2D, kind: "pencil" | "crayon", col: string): CanvasPattern {
	const key = kind + col;
	let pat = tints.get(key);
	if (!pat) {
		const c = mk(NS, NS), x = ctx2d(c);
		x.fillStyle = col;
		x.fillRect(0, 0, NS, NS);
		x.globalCompositeOperation = "destination-in";
		x.drawImage(getGrains()[kind], 0, 0);
		pat = ctx.createPattern(c, "repeat") ?? undefined;
		if (!pat) throw new Error(t().pencilFailed);
		tints.set(key, pat);
	}
	return pat;
}

export const PAPER_COLOR = "#ffffff";

export function drawPaper(canvas: HTMLCanvasElement, texture: boolean): void {
	const x = ctx2d(canvas), W = canvas.width, H = canvas.height;
	x.globalAlpha = 1;
	x.fillStyle = PAPER_COLOR;
	x.fillRect(0, 0, W, H);
	if (texture) {
		const c = mk(NS, NS), cx = ctx2d(c);
		cx.fillStyle = "#8a7f70";
		cx.fillRect(0, 0, NS, NS);
		cx.globalCompositeOperation = "destination-in";
		cx.drawImage(getGrains().paper, 0, 0);
		const pat = x.createPattern(c, "repeat");
		if (pat) {
			x.globalAlpha = 0.16;
			x.fillStyle = pat;
			x.fillRect(0, 0, W, H);
			x.globalAlpha = 1;
		}
	}
}

/* ---------- 筆 ---------- */
/** 毛筆の速さと太さ。速さは画面のピクセル毎ミリ秒 */
interface Fude {
	/** ならした速さ。向きは見ないので、往復しても打ち消し合わない */
	speed: number;
	/** まだ速さに入れていない、進んだ長さ */
	dist: number;
	/** 直前に動いた向き。「はらい」をのばす向きに使う */
	dirX: number;
	dirY: number;
	/** 最後に速さを測った時刻 */
	t: number;
	/** 最後に動いた時刻 */
	moved: number;
	/** 今の太さ 0〜1 */
	w: number;
}

/** 毛筆の太さ（0〜1）。ゆっくりなら太く、速いほど細い */
export function fudeWidth(speed: number): number {
	return 0.22 + 0.78 / (1 + Math.pow(speed / 0.9, 1.6));
}

/** これより長く止まってから離したら「とめ」にする（ミリ秒） */
const FUDE_STOP = 60;

export interface Stroke {
	L: Layer;
	tool: ToolId;
	color: string;
	size: number;
	/** 0〜1 */
	op: number;
	/** 筆圧を使う（ペンタブで、設定もオン） */
	pressure: boolean;
	last: Pt;
	rest: number;
	box: [number, number, number, number];
	/** 画面の1ピクセルが、紙の何ピクセルか */
	scale: number;
	/** 毛筆の今の状態 */
	fude: Fude;
	/** 一筆のあいだ、下書き用キャンバスに付ける透明度 */
	previewOpacity: number;
}

function blob(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
	c.beginPath();
	const n = 14, o = Math.random() * 6.283;
	for (let i = 0; i <= n; i++) {
		const a = o + (i / n) * 6.283, q = r * (0.8 + Math.random() * 0.32), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
		if (i) c.lineTo(px, py); else c.moveTo(px, py);
	}
	c.closePath();
	c.fill();
}

function blurStamp(L: Layer, x: number, y: number, r: number, k: number) {
	const br = Math.max(1, r * 0.35), pad = Math.ceil(br * 2.5), d = Math.max(2, Math.ceil(r * 2));
	const sx = Math.round(x - r), sy = Math.round(y - r), D = d + 2 * pad;
	const A = mk(d, d), a = ctx2d(A);
	a.drawImage(L.canvas, sx, sy, d, d, 0, 0, d, d);
	const P = mk(D, D);
	ctx2d(P).drawImage(L.canvas, sx - pad, sy - pad, D, D, 0, 0, D, D);
	const B = mk(d, d), b = ctx2d(B);
	b.drawImage(blurred(P, br), pad, pad, d, d, 0, 0, d, d);
	const M = mk(d, d), m = ctx2d(M), g = m.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2);
	g.addColorStop(0, `rgba(0,0,0,${k})`);
	g.addColorStop(0.45, `rgba(0,0,0,${k})`);
	g.addColorStop(1, "rgba(0,0,0,0)");
	m.fillStyle = g;
	m.fillRect(0, 0, d, d);
	b.globalCompositeOperation = "destination-in";
	b.drawImage(M, 0, 0);
	a.globalCompositeOperation = "destination-out";
	a.drawImage(M, 0, 0);
	a.globalCompositeOperation = "lighter";
	a.drawImage(B, 0, 0);
	L.ctx.clearRect(sx, sy, d, d);
	L.ctx.drawImage(A, sx, sy);
}

/** 一筆ずつ描く。preview は一筆をためておく下書き用キャンバス */
export class Brush {
	private pctx: CanvasRenderingContext2D;

	constructor(private preview: HTMLCanvasElement) {
		this.pctx = ctx2d(preview);
	}

	begin(L: Layer, tool: ToolId, o: { color: string; size: number; op: number; scale: number }, p: Pt, pressure: boolean): Stroke {
		const T = TOOLS[tool];
		const s: Stroke = {
			L, tool, color: o.color, size: o.size, op: o.op, pressure,
			last: p, rest: 0, box: [p.x, p.y, p.x, p.y],
			scale: o.scale,
			fude: { speed: 0, dist: 0, dirX: 0, dirY: 0, t: p.t ?? 0, moved: p.t ?? 0, w: 0.55 },
			previewOpacity: T.buffered ? (tool === "water" ? 0.6 : 1) * o.op * L.opacity : 1,
		};
		this.pctx.clearRect(0, 0, this.preview.width, this.preview.height);
		this.stamp(s, p.x, p.y, p.p);
		return s;
	}

	move(s: Stroke, p: Pt): void {
		const l = s.last, dx = p.x - l.x, dy = p.y - l.y, d = Math.hypot(dx, dy);
		const sp = Math.max(0.6, (s.size / 2) * (TOOLS[s.tool].spacing ?? 0.2));
		if (s.tool === "fude") this.trackFude(s, p, dx, dy);
		let acc = s.rest, pos = 0;
		while (pos + (sp - acc) <= d) {
			pos += sp - acc;
			acc = 0;
			const k = pos / d;
			if (s.tool === "fude") this.easeFude(s, sp);
			this.stamp(s, l.x + dx * k, l.y + dy * k, l.p + (p.p - l.p) * k);
		}
		s.rest = acc + (d - pos);
		s.last = p;
	}

	/** 毛筆の速さを測る。細かい動きはまとめてから測り、急に変わらないようにならす */
	private trackFude(s: Stroke, p: Pt, dx: number, dy: number) {
		const f = s.fude, now = p.t ?? f.t;
		const d = Math.hypot(dx, dy) / s.scale;
		if (d) {
			// 直前の数ピクセルの向きだけを残す（手ぶれはならし、折り返しにはすぐ追いつく）
			const keep = Math.exp(-d / 6);
			f.dirX = f.dirX * keep + dx / s.scale;
			f.dirY = f.dirY * keep + dy / s.scale;
			f.dist += d;
			f.moved = now;
		}
		const dt = now - f.t;
		if (dt < 8) return;
		f.speed += (f.dist / dt - f.speed) * (1 - Math.exp(-dt / 30));
		f.dist = 0;
		f.t = now;
	}

	/** 毛筆の太さを、進んだ分だけ今の速さに合う太さへ近づける */
	private easeFude(s: Stroke, step: number) {
		const f = s.fude;
		f.w += (fudeWidth(f.speed) - f.w) * (1 - Math.exp(-step / (s.size * 0.5)));
	}

	/** 毛筆を動かしながら離したとき、先を細くのばす（はらい）。筆圧があるときは、筆圧で細くなるので足さない */
	private flickFude(s: Stroke, t: number) {
		const f = s.fude, v = f.speed, dir = Math.hypot(f.dirX, f.dirY);
		if (s.pressure || !dir || v < 0.5 || t - f.moved > FUDE_STOP) return;
		const len = s.size * Math.min(2.4, 0.6 + v), step = Math.max(0.6, s.size * 0.02), w = f.w, { x, y, p } = s.last;
		for (let d = step; d < len; d += step) {
			f.w = w * (1 - Math.pow(d / len, 1.4));
			this.stamp(s, x + (f.dirX / dir) * d, y + (f.dirY / dir) * d, p);
		}
	}

	/** 一筆を終えてレイヤーに描き込み、描き変わった範囲を返す。t は離した時刻（途中で打ち切られたときは null） */
	finish(s: Stroke, t: number | null): Box {
		if (s.tool === "fude" && t !== null) this.flickFude(s, t);
		const T = s.tool, c = s.L.ctx, preview = this.preview;
		let bx: Box;
		if (T === "water") {
			const bl = Math.max(3, s.size * 0.12);
			bx = this.box(s, Math.ceil(bl * 3 + 8));
			const C = crop(preview, bx);
			c.globalAlpha = s.op * 0.3;
			c.drawImage(blurred(C, bl), bx.x, bx.y);
			const body = blurred(C, 1.2), q = ctx2d(body);
			q.globalCompositeOperation = "destination-in";
			q.translate(-bx.x, -bx.y);
			const pat = q.createPattern(getGrains().water, "repeat");
			if (pat) { q.fillStyle = pat; q.fillRect(bx.x, bx.y, bx.w, bx.h); }
			c.globalAlpha = s.op * 0.55;
			c.drawImage(body, bx.x, bx.y);
			const R = crop(preview, bx), rx = ctx2d(R);
			rx.globalCompositeOperation = "destination-out";
			rx.drawImage(blurred(C, Math.max(2, s.size * 0.07)), 0, 0);
			c.globalAlpha = s.op * 0.75;
			c.drawImage(R, bx.x, bx.y);
			c.globalAlpha = 1;
		} else if (TOOLS[T].buffered) {
			bx = this.box(s, 2);
			c.globalAlpha = s.op;
			c.drawImage(preview, bx.x, bx.y, bx.w, bx.h, bx.x, bx.y, bx.w, bx.h);
			c.globalAlpha = 1;
		} else {
			bx = this.box(s, 2);
		}
		this.pctx.clearRect(0, 0, preview.width, preview.height);
		return bx;
	}

	private stamp(s: Stroke, x: number, y: number, p: number) {
		const T = s.tool, pr = s.pressure ? p : 1, c = s.L.ctx, pctx = this.pctx;
		let r = 1;
		if (T === "pen") {
			r = Math.max(0.5, (s.size / 2) * (0.15 + 0.85 * pr));
			pctx.globalAlpha = 1;
			pctx.fillStyle = s.color;
			pctx.beginPath(); pctx.arc(x, y, r, 0, 7); pctx.fill();
		} else if (T === "pencil") {
			r = Math.max(0.6, (s.size / 2) * (0.55 + 0.45 * pr));
			pctx.globalAlpha = 0.1 + 0.5 * pr;
			pctx.fillStyle = grainPat(pctx, "pencil", s.color);
			pctx.beginPath(); pctx.arc(x, y, r, 0, 7); pctx.fill();
		} else if (T === "water") {
			r = Math.max(2, (s.size / 2) * (0.45 + 0.55 * pr));
			pctx.globalAlpha = 0.22;
			pctx.fillStyle = s.color;
			blob(pctx, x, y, r);
		} else if (T === "air") {
			r = s.size / 2;
			const g = c.createRadialGradient(x, y, 0, x, y, r);
			g.addColorStop(0, rgba(s.color, 1)); g.addColorStop(0.4, rgba(s.color, 0.6)); g.addColorStop(1, rgba(s.color, 0));
			c.globalAlpha = s.op * 0.07 * (0.3 + 0.7 * pr);
			c.fillStyle = g;
			c.fillRect(x - r, y - r, 2 * r, 2 * r);
			c.globalAlpha = 1;
		} else if (T === "marker") {
			// 平たい筆先。横に引くと太く、縦に引くと細い
			r = Math.max(1, s.size / 2);
			const a = -1.2, hx = Math.cos(a) * r * 0.8, hy = Math.sin(a) * r * 0.8;
			pctx.globalAlpha = 1;
			pctx.strokeStyle = s.color;
			pctx.lineCap = "round";
			pctx.lineWidth = r * 0.4;
			pctx.beginPath(); pctx.moveTo(x - hx, y - hy); pctx.lineTo(x + hx, y + hy); pctx.stroke();
		} else if (T === "crayon") {
			r = Math.max(1, (s.size / 2) * (0.7 + 0.3 * pr));
			pctx.globalAlpha = 0.15 + 0.4 * pr;
			pctx.fillStyle = grainPat(pctx, "crayon", s.color);
			blob(pctx, x, y, r * 0.9);
		} else if (T === "fude") {
			r = Math.max(0.4, (s.size / 2) * s.fude.w * (0.1 + 0.9 * pr));
			pctx.globalAlpha = 1;
			pctx.fillStyle = s.color;
			pctx.beginPath(); pctx.ellipse(x, y, r, r * 0.78, 0.8, 0, 7); pctx.fill();
		} else if (T === "eraser") {
			r = Math.max(1, (s.size / 2) * (0.4 + 0.6 * pr));
			const g = c.createRadialGradient(x, y, 0, x, y, r);
			g.addColorStop(0, "#000"); g.addColorStop(0.75, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
			c.globalCompositeOperation = "destination-out";
			c.globalAlpha = s.op * 0.6 * (0.5 + 0.5 * pr);
			c.fillStyle = g;
			c.fillRect(x - r, y - r, 2 * r, 2 * r);
			c.globalAlpha = 1;
			c.globalCompositeOperation = "source-over";
		} else if (T === "blur") {
			r = s.size / 2;
			blurStamp(s.L, x, y, r, s.op * 0.55 * (0.4 + 0.6 * pr));
		}
		const b = s.box;
		b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r);
		b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r);
	}

	private box(s: Stroke, pad: number): Box {
		const W = this.preview.width, H = this.preview.height, b = s.box;
		const x = Math.max(0, Math.floor(b[0] - pad)), y = Math.max(0, Math.floor(b[1] - pad));
		const x2 = Math.min(W, Math.ceil(b[2] + pad)), y2 = Math.min(H, Math.ceil(b[3] + pad));
		return { x, y, w: Math.max(1, x2 - x), h: Math.max(1, y2 - y) };
	}
}
