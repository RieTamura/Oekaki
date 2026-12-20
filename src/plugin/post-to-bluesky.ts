import type { App, TFile } from "obsidian";

/** Post To Bluesky（同じ作者のプラグイン）の、Oekaki が使う部分だけ */
interface PostToBluesky {
	openPostModal(initialText?: string, sourceFile?: TFile | null, initialImages?: TFile[]): void;
}

const PLUGIN_ID = "post-to-bluesky";

/**
 * Post To Bluesky が入っていてオンなら、その投稿画面を開くための窓口を返す。なければ null。
 * プラグイン同士をつなぐ公式の仕組みはないため、app.plugins から探して、使う関数があるか確かめてから使う。
 */
export function findPostToBluesky(app: App): PostToBluesky | null {
	const plugins = (app as unknown as { plugins?: { getPlugin?: (id: string) => unknown } }).plugins;
	const found = plugins?.getPlugin?.(PLUGIN_ID);
	if (typeof found !== "object" || found === null) return null;
	const open = (found as { openPostModal?: unknown }).openPostModal;
	if (typeof open !== "function") return null;
	return {
		openPostModal: (text, source, images) => {
			(open as PostToBluesky["openPostModal"]).call(found, text, source, images);
		},
	};
}
