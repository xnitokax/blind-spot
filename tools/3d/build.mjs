// 三部の写しの 3D を書き出す（three.js ごと）
//   slice.src.js → docs/3d/slice.js（今の試作。線で描く写し）　stage.src.js → docs/3d/stage.js（前の試作）
//   使い方：tools/3d で npm install（はじめの一回）→ node build.mjs
import { build } from "esbuild";
for (const name of ["slice", "stage"]) {
  await build({
    entryPoints: [`${name}.src.js`],
    bundle: true,
    minify: true,
    format: "iife",
    target: ["safari16", "chrome110"],
    outfile: `../../docs/3d/${name}.js`,
    legalComments: "eof",
  });
  console.log(`docs/3d/${name}.js を書き出しました`);
}
