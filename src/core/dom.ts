// 画面の部品を作る小さな道具。innerHTML は使わない（文字が HTML として動かないように）。

interface ElOptions {
	cls?: string;
	text?: string;
	attr?: Record<string, string>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	opts: ElOptions,
	parent: Element,
): HTMLElementTagNameMap[K] {
	// 親と同じ window の document で作り、親に入れる（Obsidian で別ウィンドウに出したときも正しく動くように）
	const el = parent.ownerDocument.createElement(tag);
	if (opts.cls) el.className = opts.cls;
	if (opts.text !== undefined) el.textContent = opts.text;
	if (opts.attr) for (const [k, v] of Object.entries(opts.attr)) el.setAttribute(k, v);
	parent.appendChild(el);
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
