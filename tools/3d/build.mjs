// 三部の写しの 3D を書き出す：stage.src.js（three.js ごと）→ docs/3d/stage.js
//   使い方：tools/3d で npm install（はじめの一回）→ node build.mjs
import { build } from "esbuild";
await build({
  entryPoints: ["stage.src.js"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["safari16", "chrome110"],
  outfile: "../../docs/3d/stage.js",
  legalComments: "eof",
});
console.log("docs/3d/stage.js を書き出しました");
