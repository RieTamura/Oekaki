import { App, normalizePath } from "obsidian";

/** フォルダとファイル名をつなぐ（フォルダが空ならいちばん上） */
export function joinPath(folder: string, name: string): string {
	return normalizePath(folder && folder !== "/" ? `${folder}/${name}` : name);
}

/** 同じ名前があれば「 1」「 2」…を足して、まだない名前を返す */
export function availablePath(app: App, folder: string, base: string, ext: string): string {
	let path = joinPath(folder, `${base}.${ext}`);
	for (let n = 1; app.vault.getAbstractFileByPath(path); n++) {
		path = joinPath(folder, `${base} ${n}.${ext}`);
	}
	return path;
}

/** 新しい絵の名前（例：Oekaki 2026-12-20 1648） */
export function drawingName(d = new Date()): string {
	const p = (n: number) => String(n).padStart(2, "0");
	return `Oekaki ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}`;
}

export function errorText(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}
