// 部品を使う側の見本。保存先はこのブラウザとダウンロード。
// Obsidian プラグインでは、ここが vault への保存に置き換わる。
import {
	FILE_EXTENSION,
	OekakiEditor,
	OekakiFormatError,
	parseDocument,
	serializeDocument,
	type ToolSettings,
} from "../src/core";

const SETTINGS_KEY = "oekaki-demo-settings";
const app = document.getElementById("app") as HTMLElement;
const warn = document.getElementById("warn") as HTMLElement;

let savedSettings: Partial<ToolSettings> | undefined;
try {
	savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null") ?? undefined;
} catch {
	savedSettings = undefined;
}

let timer = 0;
const editor = new OekakiEditor(app, {
	settings: savedSettings,
	onChange: () => {
		window.clearTimeout(timer);
		timer = window.setTimeout(autosave, 1200);
	},
	onSettingsChange: (s) => {
		try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* 設定が残らなくても絵は困らない */ }
	},
});

/* ---------- 上の帯のボタン ---------- */
const button = (label: string, onClick: () => void) => {
	const b = document.createElement("button");
	b.type = "button";
	b.textContent = label;
	b.addEventListener("click", onClick);
	editor.actionsEl.append(b);
	return b;
};

const fileInput = document.createElement("input");
fileInput.type = "file";
fileInput.accept = "." + FILE_EXTENSION;
fileInput.hidden = true;
document.body.append(fileInput);

button("新しく描く", () => {
	if (!confirm("今の絵を閉じて、白紙から描きますか？（今の絵は「編集用ファイルで保存」で残せます）")) return;
	editor.newDrawing();
	void autosave();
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

fileInput.addEventListener("change", async () => {
	const file = fileInput.files?.[0];
	fileInput.value = "";
	if (!file) return;
	try {
		await editor.load(parseDocument(await file.text()));
		editor.notify(`「${file.name}」を開きました`);
		void autosave();
	} catch (e) {
		editor.notify(e instanceof OekakiFormatError ? e.message : "ファイルを開けませんでした");
	}
});

function download(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = name;
	a.hidden = true;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	editor.notify(`「${name}」を保存しました`);
}

function baseName() {
	const d = new Date(), p = (n: number) => String(n).padStart(2, "0");
	return `oekaki-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/* ---------- このブラウザに自動で残す（IndexedDB） ---------- */
function db<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((ok, ng) => {
		const o = indexedDB.open("oekaki-demo", 1);
		o.onupgradeneeded = () => o.result.createObjectStore("kv");
		o.onerror = () => ng(o.error);
		o.onsuccess = () => {
			const d = o.result;
			try {
				const t = d.transaction("kv", mode), r = f(t.objectStore("kv"));
				t.oncomplete = () => { d.close(); ok(r.result); };
				t.onerror = t.onabort = () => { d.close(); ng(t.error); };
			} catch (e) {
				d.close();
				ng(e);
			}
		};
	});
}

async function autosave() {
	try {
		await db("readwrite", (s) => s.put(serializeDocument(editor.toDocument()), "drawing"));
		warn.hidden = true;
	} catch {
		warn.hidden = false;
	}
}

(async () => {
	try {
		const text = await db<string | undefined>("readonly", (s) => s.get("drawing"));
		if (text) await editor.load(parseDocument(text));
	} catch {
		editor.notify("前回の絵を読めなかったので、白紙から始めます");
	}
	editor.focus();
})();
