import esbuild from "esbuild";
import fs from "fs";
import process from "process";
import { builtinModules as builtins } from "node:module";

// dev:        プラグインを作りながら見張る（main.js と styles.css）
// production: プラグインを一度だけ作る
// demo:       試しページを作りながら http://localhost:8000/demo/ で見せる
// demo-build: 試しページを一度だけ作る
const mode = process.argv[2] ?? "dev";

/** Obsidian が読む styles.css は、部品の見た目とプラグイン用の見た目をつなげて作る */
function writeStyles() {
	const css = ["src/core/styles.css", "src/plugin/plugin.css"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
	fs.writeFileSync("styles.css", css);
}
const stylesPlugin = {
	name: "styles",
	setup(build) {
		build.onEnd(() => writeStyles());
	},
};

if (mode === "demo" || mode === "demo-build") {
	const context = await esbuild.context({
		entryPoints: ["demo/main.ts"],
		bundle: true,
		format: "iife",
		target: "es2020",
		logLevel: "info",
		sourcemap: "inline",
		outfile: "demo/dist/main.js",
	});
	if (mode === "demo") {
		await context.watch();
		const { port } = await context.serve({ servedir: ".", port: 8000 });
		console.log(`試しページ: http://localhost:${port}/demo/`);
	} else {
		await context.rebuild();
		process.exit(0);
	}
} else {
	const prod = mode === "production";
	const context = await esbuild.context({
		entryPoints: ["src/plugin/main.ts"],
		bundle: true,
		external: ["obsidian", "electron", ...builtins],
		format: "cjs",
		target: "es2020",
		logLevel: "info",
		sourcemap: prod ? false : "inline",
		treeShaking: true,
		minify: prod,
		outfile: "main.js",
		plugins: [stylesPlugin],
	});
	if (prod) {
		await context.rebuild();
		process.exit(0);
	} else {
		await context.watch();
	}
}
