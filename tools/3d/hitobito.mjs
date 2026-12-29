// 1億2千万人の群れの、一人ずつちがう人を、一枚の絵に焼く（hitobito.py で作った形 → docs/3d/hitobito.webp）
//   使い方：node hitobito.mjs <hitobito.py の書き出し先> <ara3d-data の assets> [何人だけ試すか]
//   描くのは docs/js/crowd.js。絵の並び：上から、面の向き（r g）と奥行き（b）／形／明るさ
import { build } from "esbuild";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
const [, , DIR, A, N] = process.argv, COLS = 8;
const { chromium } = createRequire(import.meta.url)(fs.existsSync("/opt/node22/lib/node_modules/playwright") ? "/opt/node22/lib/node_modules/playwright" : "playwright");
const js = (await build({ entryPoints: ["hitobito.page.js"], bundle: true, format: "iife", write: false })).outputFiles[0].text;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/") return r.end("<!doctype html><body><script src='/p.js'></script>");
  if (u === "/p.js") return r.end(js);
  const f = u.startsWith("/assets/") ? A + u.slice(7) : DIR + u;
  fs.existsSync(f) ? r.end(fs.readFileSync(f)) : (console.log("ない", f), r.writeHead(404).end());
}).listen(0);
const list = JSON.parse(fs.readFileSync(DIR + "/list.json")).slice(0, N ? +N : undefined);
const tex = n => { const t = n && ["_solid", ""].flatMap(s => [".png", ".jpg"].map(e => n.replace(/^hat_/, "outfit_") + s + e)).find(f => fs.existsSync(`${A}/textures/${f}`)); return t; };
const LOGO = /male_casualsuit0[24]$/; // 絵に印が入っている服は、無地のほうを使う
const plain = n => (LOGO.test(n) ? ["_solid.jpg"] : [".png", ".jpg"]).map(e => n + e).find(f => fs.existsSync(`${A}/textures/${f}`));
const b = await chromium.launch(), p = await b.newPage();
p.on("pageerror", e => console.log("エラー", e.message));
p.on("console", m => m.type() === "error" && console.log(m.text().slice(0, 300)));
await p.goto(`http://localhost:${srv.address().port}/`);
await p.waitForFunction(() => window.READY);
await p.evaluate(() => (window.L = []));
for (const [i, o] of list.entries()) await p.evaluate(async ([i, o]) => { L.push(await bake(i, o, `/${String(i).padStart(2, "0")}.glb`)); }, [i, { ...o, suitTex: plain(o.suit), hairTex: plain(o.hair), hatTex: o.hat && tex(o.hat) }]);
const png = Buffer.from((await p.evaluate(c => sheet(L, c), COLS)).split(",")[1], "base64");
fs.writeFileSync(DIR + "/sheet.png", png);
await b.close();
srv.close();
execFileSync("python3", ["-c", `from PIL import Image; i=Image.open("${DIR}/sheet.png").convert("RGB"); i.save("${N ? DIR : "../../docs/3d"}/hitobito.webp", quality=82, method=6); print(i.size)`], { stdio: "inherit" });
// crowd.js の BOX（その人がいる所）。焼き直したら、写しかえる
execFileSync("python3", ["-c", `from PIL import Image; import numpy as np
m=np.asarray(Image.open("${DIR}/sheet.png").convert("L")); H=m.shape[0]//3; m=m[H:2*H]; B=[]
for r in range(m.shape[0]//320):
  for c in range(8):
    a=m[r*320:(r+1)*320,c*208:(c+1)*208]>8
    if not a.any(): continue
    x=np.where(a.any(0))[0]; B+=[round(float(v),2) for v in (max(0,x[0]/208-.03),min(1,(x[-1]+1)/208+.03),min(1,1-np.argmax(a.any(1))/320+.01))]
print("BOX =",str(B).replace(" ",""))`], { stdio: "inherit" });
console.log(list.length + "人", (fs.statSync(`${N ? DIR : "../../docs/3d"}/hitobito.webp`).size / 1024 | 0) + "KB");
