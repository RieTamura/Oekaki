// 部品を使う側の見本（ブラウザで部品だけを動かす試しページ）。保存先はこのブラウザとダウンロード。
// Obsidian プラグインでは、ここが vault への保存に置き換わる。
import {
	FILE_EXTENSION,
	OekakiEditor,
	OekakiFormatError,
	mergeSettings,
	parseDocument,
	serializeDocument,
	type ToolSettings,
} from "../src/core";

const doc = window.document;
const app = doc.getElementById("app") as HTMLElement;
const warn = doc.getElementById("warn") as HTMLElement;

/* ---------- このブラウザに残す（IndexedDB） ---------- */
function db<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((ok, ng) => {
		const o = indexedDB.open("oekaki-demo", 1);
		o.onupgradeneeded = () => o.result.createObjectStore("kv");
		o.onerror = () => ng(o.error ?? new Error("IndexedDB を開けませんでした"));
		o.onsuccess = () => {
			const d = o.result;
			try {
				const t = d.transaction("kv", mode), r = f(t.objectStore("kv"));
				t.oncomplete = () => { d.close(); ok(r.result); };
				t.onerror = t.onabort = () => { d.close(); ng(t.error ?? new Error("保存できませんでした")); };
			} catch (e) {
				d.close();
				ng(e instanceof Error ? e : new Error(String(e)));
			}
		};
	});
}
const load = (key: string) => db<unknown>("readonly", (s) => s.get(key) as IDBRequest<unknown>);
const store = (key: string, value: unknown) => db<IDBValidKey>("readwrite", (s) => s.put(value, key));

async function start() {
	let settings: ToolSettings | undefined;
	try {
		const saved = await load("settings");
		if (saved && typeof saved === "object") settings = mergeSettings(saved);
	} catch {
		settings = undefined;
	}

	let timer = 0;
	const editor = new OekakiEditor(app, {
		settings,
		onChange: () => {
			window.clearTimeout(timer);
			timer = window.setTimeout(() => void autosave(), 1200);
		},
		onSettingsChange: (s) => {
			store("settings", s).catch(() => { /* 設定が残らなくても絵は困らない */ });
		},
	});

	async function autosave() {
		try {
			await store("drawing", serializeDocument(editor.toDocument()));
			warn.hidden = true;
		} catch {
			warn.hidden = false;
		}
	}

	/* ---------- 上の帯のボタン ---------- */
	const button = (label: string, onClick: () => void | Promise<void>) => {
		const b = editor.actionsEl.appendChild(doc.createElement("button"));
		b.type = "button";
		b.textContent = label;
		b.addEventListener("click", () => void onClick());
		return b;
	};

	const fileInput = app.appendChild(doc.createElement("input"));
	fileInput.type = "file";
	fileInput.accept = "." + FILE_EXTENSION;
	fileInput.hidden = true;

	// 白紙にする前に、もう一度押してもらって確かめる
	let armed = 0;
	const newBtn = button("新しく描く", async () => {
		if (!armed) {
			newBtn.textContent = "もう一度押すと白紙に";
			armed = window.setTimeout(() => { armed = 0; newBtn.textContent = "新しく描く"; }, 3000);
			return;
		}
		window.clearTimeout(armed);
		armed = 0;
		newBtn.textContent = "新しく描く";
		editor.newDrawing();
		await autosave();
	});
	button("開く", () => fileInput.click());
	button("編集用ファイルで保存", () => {
		const text = serializeDocument(editor.toDocument());
		download(new Blob([text], { type: "application/json" }), `${baseName()}.${FILE_EXTENSION}`);
	});
	button("画像で保存", async () => {
		try {
			download(await editor.toPNG(), `${baseName()}.png`);
		} catch (e) {
			editor.notify("画像を作れませんでした：" + String(e));
		}
	});

	fileInput.addEventListener("change", () => void openFile());
	async function openFile() {
		const file = fileInput.files?.[0];
		fileInput.value = "";
		if (!file) return;
		try {
			await editor.load(parseDocument(await file.text()));
			editor.notify(`「${file.name}」を開きました`);
			await autosave();
		} catch (e) {
			editor.notify(e instanceof OekakiFormatError ? e.message : "ファイルを開けませんでした");
		}
	}

	function download(blob: Blob, name: string) {
		const url = URL.createObjectURL(blob);
		const a = app.appendChild(doc.createElement("a"));
		a.href = url;
		a.download = name;
		a.hidden = true;
		a.click();
		a.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
		editor.notify(`「${name}」を保存しました`);
	}

	try {
		const text = await load("drawing");
		if (typeof text === "string" && text) await editor.load(parseDocument(text));
	} catch {
		editor.notify("前回の絵を読めなかったので、白紙から始めます");
	}
	editor.focus();
}

function baseName() {
	const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
	return `oekaki-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

void start();
