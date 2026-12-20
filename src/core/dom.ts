// 画面の部品を作る小さな道具。innerHTML は使わない（文字が HTML として動かないように）。

/**
 * 要素の作り方。部品は自分では要素を作らず、使う側から受け取る。
 * Obsidian では createEl・createFragment を、ブラウザでは document の関数を渡す。
 */
export interface DomFactory {
	/** parent の中に、新しい要素を作って入れる */
	el<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement): HTMLElementTagNameMap[K];
	/** どこにも入れないキャンバスを作る */
	canvas(): HTMLCanvasElement;
	fragment(): DocumentFragment;
}

let factory: DomFactory | null = null;

export function useDom(f: DomFactory): void {
	factory = f;
}

export function dom(): DomFactory {
	if (!factory) throw new Error("部品に要素の作り方（dom）が渡されていません");
	return factory;
}

interface ElOptions {
	cls?: string;
	text?: string;
	attr?: Record<string, string>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	opts: ElOptions,
	parent: HTMLElement,
): HTMLElementTagNameMap[K] {
	const el = dom().el(tag, parent);
	if (opts.cls) el.className = opts.cls;
	if (opts.text !== undefined) el.textContent = opts.text;
	if (opts.attr) for (const [k, v] of Object.entries(opts.attr)) el.setAttribute(k, v);
	return el;
}

const SVG_NS = "http://www.w3.org/2000/svg";

export function svgEl<K extends keyof SVGElementTagNameMap>(
	tag: K,
	attr: Record<string, string>,
	parent: Element,
): SVGElementTagNameMap[K] {
	// 親と同じ window の document で作る（Obsidian で別ウィンドウに出したときも正しく動くように）
	const el = parent.ownerDocument.createElementNS(SVG_NS, tag);
	for (const [k, v] of Object.entries(attr)) el.setAttribute(k, v);
	parent.appendChild(el);
	return el;
}

/** 見た目は CSS に任せ、JavaScript からは CSS 変数の値だけを渡す */
export function setVar(el: HTMLElement, name: string, value: string | number): void {
	el.style.setProperty(name, String(value));
}
