// 作ったプラグインを vault にコピーする。使い方: npm run copy -- <vault のフォルダ>
import fs from "fs";
import path from "path";
import process from "process";

const vault = process.argv[2];
if (!vault || !fs.existsSync(path.join(vault, ".obsidian"))) {
	console.error("vault のフォルダを指定してください（例: npm run copy -- C:/Users/me/Obsidian/test）");
	process.exit(1);
}
const dir = path.join(vault, ".obsidian", "plugins", "oekaki");
fs.mkdirSync(dir, { recursive: true });
for (const f of ["main.js", "manifest.json", "styles.css"]) fs.copyFileSync(f, path.join(dir, f));
console.log(`コピーしました: ${dir}`);
